import type { ScenarioData } from './scenarioData';
import { calculateAgriculturalFoodBalance, type AgriculturalFoodBalance, type MonthlyFarmProduction } from './agriculturalEconomy';
import { calculateAgriculturalYield, type AgriculturalYieldResult } from './agriculturalProduction';

export interface ParcelAgronomicConditions {
  /** Calibrated crop/stage potential for this parcel in tonnes per month. */
  potentialYieldTonnesPerMonth: number;
  waterSuitability: number;
  sunshineSuitability: number;
  temperatureSuitability: number;
  /** Optional live override; otherwise the parcel's persisted soil fertility is used. */
  soilFertility?: number;
}

export interface MonthlyAgriculturalSimulationInput {
  scenario: Pick<ScenarioData, 'agriculturalZones' | 'agriculturalMarketOrientations'>;
  population: number;
  foodNeedPerResidentTonnesPerMonth: number;
  /** Conditions are supplied by the weather, water and soil subsystems for this month. */
  conditionsByParcelId: Record<string, ParcelAgronomicConditions>;
  externalDemandTonnesByType: Record<string, number>;
}

export interface MonthlyAgriculturalSimulation {
  foodBalance: AgriculturalFoodBalance;
  parcelYields: Record<string, AgriculturalYieldResult>;
}

/**
 * Joins persistent agricultural parcels, this month's agronomic conditions,
 * the five-position market-allocation policy and the city food balance.
 *
 * Missing parcel conditions or market policies are errors: a farm must never
 * disappear silently from production statistics because a coefficient is absent.
 */
export function simulateAgriculturalMonth(
  input: MonthlyAgriculturalSimulationInput
): MonthlyAgriculturalSimulation {
  const farms: MonthlyFarmProduction[] = [];
  const parcelYields: Record<string, AgriculturalYieldResult> = {};

  for (const [parcelId, parcel] of Object.entries(input.scenario.agriculturalZones ?? {})) {
    const conditions = input.conditionsByParcelId[parcelId];
    if (!conditions) {
      throw new Error(`Missing monthly agronomic conditions for parcel ${parcelId}`);
    }

    if (!Number.isInteger(parcel.level) || parcel.level < 0 || parcel.level > 5) {
      throw new RangeError(`Invalid development level for parcel ${parcelId}`);
    }

    const yieldResult = calculateAgriculturalYield({
      specialization: parcel.specialization,
      developmentLevel: parcel.level as 0 | 1 | 2 | 3 | 4 | 5,
      productionMode: parcel.productionMode,
      potentialYieldTonnesPerMonth: conditions.potentialYieldTonnesPerMonth,
      waterSuitability: conditions.waterSuitability,
      sunshineSuitability: conditions.sunshineSuitability,
      temperatureSuitability: conditions.temperatureSuitability,
      soilFertility: conditions.soilFertility ?? parcel.soilFertility ?? 1
    });

    parcelYields[parcelId] = yieldResult;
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

  return { foodBalance, parcelYields };
}
