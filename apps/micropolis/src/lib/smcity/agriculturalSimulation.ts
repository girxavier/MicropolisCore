import type { ScenarioData } from './scenarioData';
import { calculateAgriculturalFoodBalance, type AgriculturalFoodBalance, type MonthlyFarmProduction } from './agriculturalEconomy';
import {
  advanceAgriculturalSoilFertility,
  calculateAgriculturalYield,
  type AgriculturalYieldResult
} from './agriculturalProduction';

export interface ParcelAgronomicConditions {
  /** Calendar month: January = 0, December = 11. */
  month: number;
  rainfallMm: number;
  sunshineHours: number;
  minimumTemperatureC: number;
  maximumTemperatureC: number;
  /** Optional live soil-fertility override; otherwise persisted parcel fertility is used. */
  soilFertility?: number;
}

export interface MonthlyAgriculturalSimulationInput {
  scenario: Pick<ScenarioData, 'agriculturalZones' | 'agriculturalMarketOrientations'>;
  population: number;
  foodNeedPerResidentTonnesPerMonth: number;
  conditionsByParcelId: Record<string, ParcelAgronomicConditions>;
  externalDemandTonnesByType: Record<string, number>;
}

export interface MonthlyAgriculturalSimulation {
  foodBalance: AgriculturalFoodBalance;
  parcelYields: Record<string, AgriculturalYieldResult>;
  /** Persist these values onto the matching parcel after the month is simulated. */
  soilFertilityByParcel: Record<string, number>;
  /** Sum of the relative parcel pollution points for this simulated month. */
  totalAgriculturalPollutionPoints: number;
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

  for (const [parcelId, parcel] of Object.entries(input.scenario.agriculturalZones ?? {})) {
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
      soilRecoveryActive: parcel.soilRecoveryActive ?? false
    });

    parcelYields[parcelId] = yieldResult;
    soilFertilityByParcel[parcelId] = advanceAgriculturalSoilFertility(
      soilFertility,
      yieldResult.monthlySoilBalance
    );
    totalAgriculturalPollutionPoints += yieldResult.pollutionPoints;
    farms.push({
      id: parcelId,
      farmType: parcel.specialization,
      developmentLevel: parcel.level as 0 | 1 | 2 | 3 | 4 | 5,
      productionTonnes: yieldResult.productionTonnes
    });
  }

  const foodBalance = calculateAgriculturalFoodBalance({
    population: input.population,
    foodNeedPerResidentTonnesPerMonth: input.foodNeedPerResidentTonnesPerMonth,
    farms,
    orientations: input.scenario.agriculturalMarketOrientations ?? {},
    externalDemandTonnesByType: input.externalDemandTonnesByType
  });

  return { foodBalance, parcelYields, soilFertilityByParcel, totalAgriculturalPollutionPoints };
}
