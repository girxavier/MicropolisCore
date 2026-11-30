import type { AgriculturalFoodBalance } from './agriculturalEconomy';

/**
 * Tunable conversion from R/C development pressure to additional prospective
 * food demand. These are gameplay calibration values, not demographic facts.
 */
export const AGRICULTURAL_DEMAND_RULES = {
  /** One point of positive residential pressure represents this many future residents. */
  futureResidentsPerResidentialPressurePoint: 0.08,
  /** One point of positive commercial pressure represents this many daily users/residents-equivalent. */
  futureResidentsPerCommercialPressurePoint: 0.025,
  /** Convert the food supply gap ratio into Micropolis-style A pressure. */
  pressureScale: 1500,
  /** Prevent tiny gaps and surpluses from causing unstable oscillations. */
  neutralBand: 0.03
} as const;

export interface AgriculturalDemandInputs {
  /** Actual estimated city population, not the R population counter. */
  realPopulation: number;
  /** Existing Micropolis residential development pressure (positive = demand). */
  residentialDemand: number;
  /** Existing Micropolis commercial development pressure (positive = demand). */
  commercialDemand: number;
  foodNeedPerResidentTonnesPerMonth: number;
  /** Harvest actually allocated to the local market, before imports. */
  localFoodProductionTonnes: number;
  /** Food already held in the local stock reserve. */
  availableFoodStockTonnes?: number;
}

export interface AgriculturalDemandResult {
  actualPopulation: number;
  prospectivePopulationEquivalent: number;
  foodDemandTonnes: number;
  localProductionTonnes: number;
  availableStockTonnes: number;
  localCoverageRatio: number;
  foodGapTonnes: number;
  /** Positive means incentives for more agricultural development; negative means surplus. */
  agriculturalPressure: number;
}

/**
 * A pressure responds to both present inhabitants and development prospects.
 * Production and stored harvest offset that demand; imported food is excluded
 * because the indicator is intended to reveal the local-production gap.
 */
export function calculateAgriculturalDemand(input: AgriculturalDemandInputs): AgriculturalDemandResult {
  const values = [
    input.realPopulation,
    input.residentialDemand,
    input.commercialDemand,
    input.foodNeedPerResidentTonnesPerMonth,
    input.localFoodProductionTonnes,
    input.availableFoodStockTonnes ?? 0
  ];
  if (values.some(value => !Number.isFinite(value))) {
    throw new RangeError('Agricultural demand inputs must be finite');
  }
  if (input.realPopulation < 0 || input.foodNeedPerResidentTonnesPerMonth < 0 ||
      input.localFoodProductionTonnes < 0 || (input.availableFoodStockTonnes ?? 0) < 0) {
    throw new RangeError('Population, food needs, production and stocks must be non-negative');
  }

  const prospectivePopulationEquivalent = input.realPopulation +
    Math.max(0, input.residentialDemand) * AGRICULTURAL_DEMAND_RULES.futureResidentsPerResidentialPressurePoint +
    Math.max(0, input.commercialDemand) * AGRICULTURAL_DEMAND_RULES.futureResidentsPerCommercialPressurePoint;
  const foodDemandTonnes = prospectivePopulationEquivalent * input.foodNeedPerResidentTonnesPerMonth;
  const localProductionTonnes = input.localFoodProductionTonnes;
  const availableStockTonnes = input.availableFoodStockTonnes ?? 0;
  const locallyAvailableTonnes = localProductionTonnes + availableStockTonnes;
  const foodGapTonnes = foodDemandTonnes - locallyAvailableTonnes;
  const localCoverageRatio = foodDemandTonnes > 0
    ? locallyAvailableTonnes / foodDemandTonnes
    : 1;
  const gapRatio = foodDemandTonnes > 0 ? foodGapTonnes / foodDemandTonnes : 0;
  const adjustedGap = Math.abs(gapRatio) <= AGRICULTURAL_DEMAND_RULES.neutralBand
    ? 0
    : gapRatio - Math.sign(gapRatio) * AGRICULTURAL_DEMAND_RULES.neutralBand;
  const agriculturalPressure = Math.max(-1500, Math.min(1500,
    adjustedGap * AGRICULTURAL_DEMAND_RULES.pressureScale));

  return {
    actualPopulation: input.realPopulation,
    prospectivePopulationEquivalent,
    foodDemandTonnes,
    localProductionTonnes,
    availableStockTonnes,
    localCoverageRatio,
    foodGapTonnes,
    agriculturalPressure
  };
}

/** Convenient adapter: calculate A pressure from the monthly food-economy result. */
export function calculateAgriculturalPressure(
  input: Omit<AgriculturalDemandInputs, 'localFoodProductionTonnes'> & {
    foodBalance: Pick<AgriculturalFoodBalance, 'localProductionTonnes'>;
  }
): AgriculturalDemandResult {
  return calculateAgriculturalDemand({
    ...input,
    localFoodProductionTonnes: input.foodBalance.localProductionTonnes
  });
}
