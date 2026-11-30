import type { ScenarioData } from './scenarioData';
import { calculateAgriculturalFoodBalance, type AgriculturalFoodBalance, type MonthlyFarmProduction } from './agriculturalEconomy';
import { calculateAgriculturalDemand, type AgriculturalDemandResult } from './agriculturalDemand';
import {
  advanceAgriculturalSoilFertility,
  calculateAgriculturalYield,
  type AgriculturalYieldResult
} from './agriculturalProduction';

export interface ParcelAgronomicConditions {
  /** Calendar month: January = 0, December = 11. */
  month: number;
  /** Calendar year, used to persist the harvest date. */
  year?: number;
  rainfallMm: number;
  sunshineHours: number;
  minimumTemperatureC: number;
  maximumTemperatureC: number;
  /** Optional live soil-fertility override; otherwise persisted parcel fertility is used. */
  soilFertility?: number;
}

export interface MonthlyAgriculturalSimulationInput {
  scenario: Pick<ScenarioData, 'agriculturalZones' | 'agriculturalMarketOrientations'> & Partial<Pick<ScenarioData, 'lockedZones' | 'agriculturalFoodStockTonnes'>>;
  population: number;
  foodNeedPerResidentTonnesPerMonth: number;
  conditionsByParcelId: Record<string, ParcelAgronomicConditions>;
  externalDemandTonnesByType: Record<string, number>;
  /** Opening reserve carried over from the previous simulated month. */
  openingFoodStockTonnes?: number;
  residentialDemand?: number;
  commercialDemand?: number;
}

export interface MonthlyAgriculturalSimulation {
  foodBalance: AgriculturalFoodBalance;
  parcelYields: Record<string, AgriculturalYieldResult>;
  /** Persist these values onto the matching parcel after the month is simulated. */
  soilFertilityByParcel: Record<string, number>;
  /** Sum of the relative parcel pollution points for this simulated month. */
  totalAgriculturalPollutionPoints: number;
  openingFoodStockTonnes: number;
  closingFoodStockTonnes: number;
  agriculturalDemand: AgriculturalDemandResult;
  productionTonnesByType: Record<'MAR' | 'ELE' | 'CER' | 'VIT', number>;
  harvestDate: string | null;
  harvestDateByParcelId: Record<string, string>;
}

/**
 * Joins persistent farm assignments, real monthly weather inputs, soil state,
 * the local/export policy and the city food balance. Physical production stays
 * in tonnes; pollution points are a separate relative gameplay indicator.
 */
export function simulateAgriculturalMonth(
  input: MonthlyAgriculturalSimulationInput
): MonthlyAgriculturalSimulation {
  const farms: MonthlyFarmProduction[] = [];
  const parcelYields: Record<string, AgriculturalYieldResult> = {};
  const soilFertilityByParcel: Record<string, number> = {};
  let totalAgriculturalPollutionPoints = 0;
  const productionTonnesByType: Record<'MAR' | 'ELE' | 'CER' | 'VIT', number> = { MAR: 0, ELE: 0, CER: 0, VIT: 0 };
  const harvestDateByParcelId: Record<string, string> = {};

  for (const [parcelId, parcel] of Object.entries(input.scenario.agriculturalZones ?? {})) {
    // Zone A / D0 is only a land reservation. It has no crop or production
    // mode yet, so it must not produce food or consume soil before its first
    // market-driven specialization is drawn.
    if (parcel.specialization === null || parcel.productionMode === null) {
      if (parcel.level === 0) continue;
      throw new RangeError(`Developed agricultural parcel ${parcelId} has no specialization or production mode`);
    }
    const conditions = input.conditionsByParcelId[parcelId];
    if (!conditions) throw new Error(`Missing monthly agronomic conditions for parcel ${parcelId}`);
    if (!Number.isInteger(parcel.level) || parcel.level < 0 || parcel.level > 5) {
      throw new RangeError(`Invalid development level for parcel ${parcelId}`);
    }

    const soilFertility = conditions.soilFertility ?? parcel.soilFertility ?? 1;
    const yieldResult = calculateAgriculturalYield({
      specialization: parcel.specialization as 'MAR' | 'ELE' | 'CER' | 'VIT',
      developmentLevel: parcel.level as 0 | 1 | 2 | 3 | 4 | 5,
      productionMode: parcel.productionMode,
      month: conditions.month,
      rainfallMm: conditions.rainfallMm,
      sunshineHours: conditions.sunshineHours,
      minimumTemperatureC: conditions.minimumTemperatureC,
      maximumTemperatureC: conditions.maximumTemperatureC,
      soilFertility,
      activityAgeMonths: parcel.activityAgeMonths ?? 0,
      soilRecoveryActive: parcel.soilRecoveryActive ?? false,
      developmentLocked: input.scenario.lockedZones?.[parcelId] === true
    });

    parcelYields[parcelId] = yieldResult;
    soilFertilityByParcel[parcelId] = advanceAgriculturalSoilFertility(
      soilFertility,
      yieldResult.monthlySoilBalance
    );
    totalAgriculturalPollutionPoints += yieldResult.pollutionPoints;
    const crop = parcel.specialization as 'MAR' | 'ELE' | 'CER' | 'VIT';
    productionTonnesByType[crop] += yieldResult.productionTonnes;
    if (yieldResult.productionTonnes > 0 && conditions.year !== undefined) {
      harvestDateByParcelId[parcelId] = `${conditions.year}-${String(conditions.month + 1).padStart(2, '0')}`;
    }
    farms.push({
      id: parcelId,
      farmType: parcel.specialization,
      developmentLevel: parcel.level as 0 | 1 | 2 | 3 | 4 | 5,
      productionTonnes: yieldResult.productionTonnes
    });
  }

  const monthlyBalance = calculateAgriculturalFoodBalance({
    population: input.population,
    foodNeedPerResidentTonnesPerMonth: input.foodNeedPerResidentTonnesPerMonth,
    farms,
    orientations: input.scenario.agriculturalMarketOrientations ?? {},
    externalDemandTonnesByType: input.externalDemandTonnesByType
  });

  // Seasonal crops arrive as a concentrated harvest. Local-market harvest is
  // stored, then released to residents across later months instead of vanishing.
  const openingFoodStockTonnes = input.openingFoodStockTonnes ?? input.scenario.agriculturalFoodStockTonnes ?? 0;
  if (!Number.isFinite(openingFoodStockTonnes) || openingFoodStockTonnes < 0) {
    throw new RangeError('openingFoodStockTonnes must be finite and non-negative');
  }
  const localFoodAvailableTonnes = openingFoodStockTonnes + monthlyBalance.localProductionTonnes;
  const importsRequiredTonnes = Math.max(0, monthlyBalance.foodNeedTonnes - localFoodAvailableTonnes);
  const localFoodUsedTonnes = Math.min(monthlyBalance.foodNeedTonnes, localFoodAvailableTonnes);
  const closingFoodStockTonnes = Math.max(0, localFoodAvailableTonnes - localFoodUsedTonnes);
  const foodBalance: AgriculturalFoodBalance = {
    ...monthlyBalance,
    localSupplyTonnes: localFoodAvailableTonnes,
    importsRequiredTonnes,
    foodAvailableTonnes: localFoodAvailableTonnes + importsRequiredTonnes,
    foodDeliveredTonnes: Math.min(monthlyBalance.foodNeedTonnes, localFoodAvailableTonnes + importsRequiredTonnes),
    unmetFoodNeedTonnes: 0
  };
  const agriculturalDemand = calculateAgriculturalDemand({
    realPopulation: input.population,
    residentialDemand: input.residentialDemand ?? 0,
    commercialDemand: input.commercialDemand ?? 0,
    foodNeedPerResidentTonnesPerMonth: input.foodNeedPerResidentTonnesPerMonth,
    localFoodProductionTonnes: monthlyBalance.localProductionTonnes,
    availableFoodStockTonnes: openingFoodStockTonnes
  });

  return {
    foodBalance, parcelYields, soilFertilityByParcel, totalAgriculturalPollutionPoints,
    openingFoodStockTonnes, closingFoodStockTonnes, agriculturalDemand,
    productionTonnesByType,
    harvestDate: [...Object.values(input.scenario.agriculturalZones ?? {}).map(parcel => parcel.lastProductionDate ?? ''), ...Object.values(harvestDateByParcelId)].filter(Boolean).sort().at(-1) ?? null,
    harvestDateByParcelId
  };
}

/**
 * Applies the monthly agronomic outputs to scenario data so soil condition and
 * stored local harvest survive save/load. Call once after the month simulation.
 */
export function persistAgriculturalMonthResult(
  scenario: ScenarioData,
  result: MonthlyAgriculturalSimulation
): ScenarioData {
  const agriculturalZones = { ...scenario.agriculturalZones };
  for (const [parcelId, fertility] of Object.entries(result.soilFertilityByParcel)) {
    const parcel = agriculturalZones[parcelId];
    if (!parcel) continue;
    agriculturalZones[parcelId] = {
      ...parcel,
      soilFertility: fertility,
      soilRecoveryActive: Boolean(parcel.soilRecoveryActive && fertility < 1),
      lastMonthlyProductionTonnes: result.parcelYields[parcelId]?.productionTonnes ?? 0,
      cumulativeProductionTonnes: (parcel.cumulativeProductionTonnes ?? 0) + (result.parcelYields[parcelId]?.productionTonnes ?? 0),
      lastProductionDate: result.harvestDateByParcelId[parcelId] ?? parcel.lastProductionDate
    };
  }
  return {
    ...scenario,
    updatedAt: new Date().toISOString(),
    agriculturalZones,
    agriculturalFoodStockTonnes: result.closingFoodStockTonnes
  };
}