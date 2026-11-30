/**
 * First deterministic layer of the SmCity food economy.
 *
 * The engine supplies monthly physical yields (tonnes). This module does not
 * invent agronomic yields: it allocates those yields between local supply and
 * export according to the farm type + development-stage policy, then computes
 * the city's food deficit and required imports.
 */

export type AgriculturalDevelopmentLevel = 0 | 1 | 2 | 3 | 4 | 5;
export type MarketLocalShare = 0 | 25 | 50 | 75 | 100;

/** Local-market share; export share is always the complementary percentage. */
export type AgriculturalMarketOrientations = Record<
  string,
  Partial<Record<AgriculturalDevelopmentLevel, MarketLocalShare>>
>;

export interface MonthlyFarmProduction {
  id: string;
  farmType: string;
  developmentLevel: AgriculturalDevelopmentLevel;
  /** Physical harvest for this simulated month, before commercial allocation. */
  productionTonnes: number;
}

export interface AgriculturalSegmentBalance {
  productionTonnes: number;
  allocatedLocalTonnes: number;
  allocatedExportTonnes: number;
  externalDemandTonnes: number;
  exportsSoldTonnes: number;
  exportSurplusTonnes: number;
}

export interface AgriculturalFoodBalance {
  population: number;
  foodNeedPerResidentTonnesPerMonth: number;
  foodNeedTonnes: number;
  productionTonnes: number;
  localProductionTonnes: number;
  exportAllocationTonnes: number;
  exportsSoldTonnes: number;
  exportSurplusTonnes: number;
  localSupplyTonnes: number;
  importsRequiredTonnes: number;
  foodAvailableTonnes: number;
  foodDeliveredTonnes: number;
  unmetFoodNeedTonnes: number;
  segments: Record<string, AgriculturalSegmentBalance>;
}

function assertNonNegativeFinite(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a finite non-negative number`);
  }
}

/**
 * Calculates one month's food flows.
 *
 * Important accounting rules:
 * - Every harvested tonne is counted exactly once in total production.
 * - The type/stage key allocates production; export demand limits sales.
 * - Unsold export allocation is not silently redirected to the local market.
 * - Imports cover the local food deficit, not export demand or export surplus.
 * - Food need is independent of farm profitability and land competition.
 */
export function calculateAgriculturalFoodBalance(input: {
  population: number;
  foodNeedPerResidentTonnesPerMonth: number;
  farms: MonthlyFarmProduction[];
  orientations: AgriculturalMarketOrientations;
  externalDemandTonnesByType: Record<string, number>;
}): AgriculturalFoodBalance {
  assertNonNegativeFinite(input.population, 'population');
  assertNonNegativeFinite(
    input.foodNeedPerResidentTonnesPerMonth,
    'foodNeedPerResidentTonnesPerMonth'
  );

  const segments: Record<string, AgriculturalSegmentBalance> = {};

  for (const farm of input.farms) {
    if (!farm.id.trim() || !farm.farmType.trim()) {
      throw new Error('Every farm needs an id and a farm type');
    }
    if (!Number.isInteger(farm.developmentLevel) || farm.developmentLevel < 0 || farm.developmentLevel > 5) {
      throw new RangeError('Farm development level must be between D0 and D5');
    }
    assertNonNegativeFinite(farm.productionTonnes, `productionTonnes for ${farm.id}`);

    const localShare = input.orientations[farm.farmType]?.[farm.developmentLevel];
    if (localShare === undefined) {
      throw new Error(`Missing market orientation for ${farm.farmType}.D${farm.developmentLevel}`);
    }

    const segment = segments[farm.farmType] ??= {
      productionTonnes: 0,
      allocatedLocalTonnes: 0,
      allocatedExportTonnes: 0,
      externalDemandTonnes: 0,
      exportsSoldTonnes: 0,
      exportSurplusTonnes: 0
    };

    segment.productionTonnes += farm.productionTonnes;
    segment.allocatedLocalTonnes += farm.productionTonnes * localShare / 100;
    segment.allocatedExportTonnes += farm.productionTonnes * (100 - localShare) / 100;
  }

  for (const [farmType, segment] of Object.entries(segments)) {
    const demand = input.externalDemandTonnesByType[farmType] ?? 0;
    assertNonNegativeFinite(demand, `external demand for ${farmType}`);
    segment.externalDemandTonnes = demand;
    segment.exportsSoldTonnes = Math.min(segment.allocatedExportTonnes, demand);
    segment.exportSurplusTonnes = segment.allocatedExportTonnes - segment.exportsSoldTonnes;
  }

  const values = Object.values(segments);
  const sum = (pick: (segment: AgriculturalSegmentBalance) => number) =>
    values.reduce((total, segment) => total + pick(segment), 0);

  const population = input.population;
  const foodNeedTonnes = population * input.foodNeedPerResidentTonnesPerMonth;
  const productionTonnes = sum(segment => segment.productionTonnes);
  const localProductionTonnes = sum(segment => segment.allocatedLocalTonnes);
  const exportAllocationTonnes = sum(segment => segment.allocatedExportTonnes);
  const exportsSoldTonnes = sum(segment => segment.exportsSoldTonnes);
  const exportSurplusTonnes = sum(segment => segment.exportSurplusTonnes);

  // The first version assumes all locally allocated production can enter the
  // food-distribution system. Retail capacity and spoilage can be layered later.
  const localSupplyTonnes = localProductionTonnes;
  const importsRequiredTonnes = Math.max(0, foodNeedTonnes - localSupplyTonnes);
  const foodAvailableTonnes = localSupplyTonnes + importsRequiredTonnes;
  const foodDeliveredTonnes = Math.min(foodNeedTonnes, foodAvailableTonnes);
  const unmetFoodNeedTonnes = Math.max(0, foodNeedTonnes - foodDeliveredTonnes);

  return {
    population,
    foodNeedPerResidentTonnesPerMonth: input.foodNeedPerResidentTonnesPerMonth,
    foodNeedTonnes,
    productionTonnes,
    localProductionTonnes,
    exportAllocationTonnes,
    exportsSoldTonnes,
    exportSurplusTonnes,
    localSupplyTonnes,
    importsRequiredTonnes,
    foodAvailableTonnes,
    foodDeliveredTonnes,
    unmetFoodNeedTonnes,
    segments
  };
}
