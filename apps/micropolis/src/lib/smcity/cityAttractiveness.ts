import type { MunicipalPolicy } from './scenarioData';

/**
 * SmCity monthly attractiveness layer for the four urban markets.
 *
 * Micropolis keeps its own R/C/I valves and agriculturalDemand computes the
 * food-gap pressure A. This module adds a transparent monthly modifier on top:
 * each market reacts to economic conditions and to the actual climate of the
 * month. Modifiers are deliberately bounded so they influence, but do not
 * erase, the native Micropolis signals.
 *
 * All suitability inputs use [0, 1]: 0 = very unfavourable, 1 = very favourable.
 * The weights below are policy assumptions, not hidden engine constants.
 */

export interface MonthlyCityClimate {
  minimumTemperatureC: number;
  maximumTemperatureC: number;
  rainfallMm: number;
  sunshineHours: number;
}

export interface CityAttractivenessInputs {
  climate: MonthlyCityClimate;
  policy?: MunicipalPolicy;
  urbanWellbeing: {
    /** City-wide climate index: positive values warm the city, negative values cool it. */
    climateIndex: number;
    /** Number of currently active severe weather events, weighted by event type. */
    severeClimateEvents: Array<'heat' | 'warm-night' | 'cold' | 'rain' | 'flood' | 'snow' | 'snow-traffic' | 'drought'>;
    /** 0 = heavily polluted, 1 = clean air and surroundings. */
    pollutionQuality: number;
    /** Share of urban space with trees, forest, parks and other green land, 0..1. */
    natureCoverage: number;
  };
  residential: {
    /** Actual public-service coverage and operating quality, normalized to 0..1. */
    publicServicesQuality: number;
    /** Availability and supply quality of shops and everyday services, including food. */
    commercialServicesQuality: number;
    /** Current local tax rate in percentage points (0..20). */
    taxRate: number;
    /** Share of the resident workforce for which the city has a job, 0..1. */
    employmentAvailability: number;
  };
  commercial: {
    populationDemand: number;
    accessibility: number;
    localSupply: number;
    importSupply: number;
  };
  industrial: {
    laborAvailability: number;
    marketAccess: number;
    localDemand: number;
  };
  agricultural: {
    affordableLandAvailability: number;
    foodNeedPressure: number;
    soilAndWaterQuality: number;
  };
}

export interface CityPressureModifiers {
  residential: number;
  commercial: number;
  industrial: number;
  agricultural: number;
}

export interface CityPressureValues extends CityPressureModifiers {
  residentialPressure: number;
  commercialPressure: number;
  industrialPressure: number;
  agriculturalPressure: number;
}

export const CITY_ATTRACTIVENESS_RULES = {
  /** A maximum +/-220 point correction on Micropolis' +/-1500 pressure scale. */
  maximumModifier: 220,
  /** Slow monthly response: 12% of the new signal, 88% retained from last month. */
  monthlyResponse: 0.12,
  /** Three equal pillars: money, service quality, and urban wellbeing. */
  residentialWeights: { money: 1 / 3, services: 1 / 3, urbanWellbeing: 1 / 3 },
  /** C: customers and access lead; local and imported goods both supply shops. */
  commercialWeights: { population: 0.30, access: 0.25, localGoods: 0.20, imports: 0.10, climate: 0.15 },
  /** I: available workers and market access are the strongest location signals. */
  industrialWeights: { labor: 0.35, market: 0.25, demand: 0.20, climate: 0.20 },
  /** A: food needs and available affordable land drive farm installation. */
  agriculturalWeights: { land: 0.25, foodNeed: 0.30, soilWater: 0.20, climate: 0.25 }
} as const;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function suitability(value: number, name: string): number {
  if (!Number.isFinite(value)) throw new RangeError(`${name} must be finite`);
  if (value < 0 || value > 1) throw new RangeError(`${name} must be between 0 and 1`);
  return value;
}

function weightedScore(parts: Array<[number, number]>): number {
  return parts.reduce((sum, [value, weight]) => sum + value * weight, 0);
}

/**
 * Converts weather into sector-specific comfort. Heat, cold and heavy rainfall
 * are not interchangeable: residents and transport dislike extremes, while
 * farms are additionally penalised by drought and waterlogging.
 */
export function calculateMonthlyClimateSuitability(climate: MonthlyCityClimate) {
  const values = [climate.minimumTemperatureC, climate.maximumTemperatureC, climate.rainfallMm, climate.sunshineHours];
  if (values.some(value => !Number.isFinite(value)) || climate.rainfallMm < 0 || climate.sunshineHours < 0) {
    throw new RangeError('Monthly climate values must be finite and non-negative where applicable');
  }

  const heat = clamp((climate.maximumTemperatureC - 25) / 18, 0, 1);
  const cold = clamp((8 - climate.minimumTemperatureC) / 22, 0, 1);
  const drought = clamp((25 - climate.rainfallMm) / 25, 0, 1);
  const heavyRain = clamp((climate.rainfallMm - 110) / 130, 0, 1);
  const sunshineDeficit = clamp((100 - climate.sunshineHours) / 100, 0, 1);

  return {
    residential: clamp(1 - 0.55 * heat - 0.20 * cold - 0.25 * heavyRain, 0, 1),
    commercial: clamp(1 - 0.35 * heat - 0.15 * cold - 0.50 * heavyRain, 0, 1),
    industrial: clamp(1 - 0.30 * heat - 0.20 * cold - 0.50 * heavyRain, 0, 1),
    agricultural: clamp(1 - 0.65 * heat - 0.35 * cold - 0.60 * drought - 0.75 * heavyRain - 0.10 * sunshineDeficit, 0, 1)
  };
}

function modifier(score: number, previous: number): number {
  // Scores are centred on 0.5: neutral conditions do not bias native demand.
  const target = (score - 0.5) * 2 * CITY_ATTRACTIVENESS_RULES.maximumModifier;
  const response = CITY_ATTRACTIVENESS_RULES.monthlyResponse;
  return clamp(previous + (target - previous) * response, -CITY_ATTRACTIVENESS_RULES.maximumModifier, CITY_ATTRACTIVENESS_RULES.maximumModifier);
}

export function calculateMonthlyCityPressureModifiers(
  input: CityAttractivenessInputs,
  previous: Partial<CityPressureModifiers> = {}
): CityPressureModifiers {
  const baseClimate = calculateMonthlyClimateSuitability(input.climate);
  const policy = input.policy ?? {
    housing: 'balanced', economy: 'balanced', climate: 'balanced',
    agriculture: 'balanced', mobility: 'balanced'
  };
  // Policies modify the incentives, not the physical weather or engine census.
  // They are intentionally modest so one annual vote cannot overwhelm market signals.
  const climateBonus = policy.climate === 'adaptation' ? 0.10 : policy.climate === 'growth' ? -0.05 : 0;
  const climate = {
    residential: clamp(baseClimate.residential + climateBonus, 0, 1),
    commercial: clamp(baseClimate.commercial + climateBonus, 0, 1),
    industrial: clamp(baseClimate.industrial + climateBonus, 0, 1),
    agricultural: clamp(baseClimate.agricultural + climateBonus, 0, 1)
  };
  const localEconomyBonus = policy.economy === 'local' ? 0.12 : 0;
  const exportEconomyBonus = policy.economy === 'export' ? 0.12 : 0;
  const mobilityBonus = policy.mobility === 'public' ? 0.12 : policy.mobility === 'road' ? 0.07 : 0;
  const soilPolicyBonus = policy.agriculture === 'agroecology' ? 0.12 : policy.agriculture === 'intensive' ? -0.08 : 0;
  const r = CITY_ATTRACTIVENESS_RULES.residentialWeights;
  const c = CITY_ATTRACTIVENESS_RULES.commercialWeights;
  const i = CITY_ATTRACTIVENESS_RULES.industrialWeights;
  const a = CITY_ATTRACTIVENESS_RULES.agriculturalWeights;

  // The money pillar measures taxation alone. Five percent is the neutral
  // reference point; above it, the burden grows progressively rather than
  // linearly. Service quality is assessed separately in its own equal pillar.
  if (!Number.isFinite(input.residential.taxRate) || input.residential.taxRate < 0 || input.residential.taxRate > 20) {
    throw new RangeError('taxRate must be between 0 and 20');
  }
  // Urban wellbeing is a distinct third pillar: the long-term city climate
  // index, recent severe events, air quality and green-space coverage.
  if (!Number.isFinite(input.urbanWellbeing.climateIndex)) throw new RangeError('climateIndex must be finite');
  const climateIndex = input.urbanWellbeing.climateIndex;
  // A moderate positive city index is already a warming signal; both strong
  // warming and strong cooling reduce comfort, with greater sensitivity to heat.
  const climateStress = clamp(
    Math.max(0, climateIndex - 5) / 55 + Math.max(0, -climateIndex - 25) / 100,
    0, 1
  );
  const eventPenalty: Record<(typeof input.urbanWellbeing.severeClimateEvents)[number], number> = {
    heat: 0.12, 'warm-night': 0.07, cold: 0.07, rain: 0.025,
    flood: 0.18, snow: 0.035, 'snow-traffic': 0.08, drought: 0.10
  };
  const eventStress = clamp(input.urbanWellbeing.severeClimateEvents.reduce(
    (total, kind) => total + eventPenalty[kind], 0
  ), 0, 0.65);
  // Monthly weather and the long-term urban climate both belong to wellbeing.
  // Adaptation policy improves the resident-facing climate score as well as
  // the sector climate scores above; it must not silently bypass residential R.
  // Long-term climate stress is independent from this month's policy-adjusted
  // weather score. Keeping climateBonus only in monthlyWeatherComfort avoids
  // counting the same adaptation decision twice in the wellbeing pillar.
  const climateComfort = clamp(1 - climateStress, 0, 1);
  const monthlyWeatherComfort = climate.residential;
  const pollutionQuality = suitability(input.urbanWellbeing.pollutionQuality, 'pollutionQuality');
  const natureCoverage = suitability(input.urbanWellbeing.natureCoverage, 'natureCoverage');
  const urbanWellbeingScore = clamp(
    climateComfort * 0.40 + monthlyWeatherComfort * 0.20 +
    pollutionQuality * 0.22 + natureCoverage * 0.18 - eventStress,
    0, 1
  );

  const publicServicesQuality = suitability(input.residential.publicServicesQuality, 'publicServicesQuality');
  const commercialServicesQuality = suitability(input.residential.commercialServicesQuality, 'commercialServicesQuality');
  const excessTax = clamp((input.residential.taxRate - 5) / 15, 0, 1);
  const progressiveTaxBurden = Math.pow(excessTax, 1.5);
  const employmentAvailability = suitability(input.residential.employmentAvailability, 'employmentAvailability');

  // Convert the three equal residential pillars into signed contributions
  // around a neutral midpoint. This makes improvements and deterioration
  // measurable independently instead of scaling the whole neutral baseline.
  const moneyScore = 1 - progressiveTaxBurden;
  const servicesScore = clamp(
    publicServicesQuality * 0.55 + commercialServicesQuality * 0.45,
    0, 1
  );
  const residentialBalance = weightedScore([
    [(moneyScore - 0.5) * 2, r.money],
    [(servicesScore - 0.5) * 2, r.services],
    [(urbanWellbeingScore - 0.5) * 2, r.urbanWellbeing]
  ]);
  // Employment is a constraint after the three equal pillars, not a fourth
  // pillar. Scarce jobs limit the city's ability to attract newcomers. They
  // must not, however, soften a negative balance and thereby hide departures.
  const employmentGate = 0.35 + 0.65 * employmentAvailability;
  const unemploymentPenalty = (1 - employmentAvailability) * 0.20;
  const employmentAdjustedBalance = residentialBalance >= 0
    ? residentialBalance * employmentGate
    : residentialBalance;
  const residentialScore = clamp(
    0.5 + employmentAdjustedBalance * 0.5 - unemploymentPenalty,
    0, 1
  );
  const scores = {
    residential: residentialScore,
    commercial: weightedScore([
      [suitability(input.commercial.populationDemand, 'populationDemand'), c.population],
      [suitability(clamp(input.commercial.accessibility + mobilityBonus, 0, 1), 'commercial accessibility'), c.access],
      [suitability(clamp(input.commercial.localSupply + localEconomyBonus, 0, 1), 'localSupply'), c.localGoods],
      [suitability(input.commercial.importSupply, 'importSupply'), c.imports],
      [climate.commercial, c.climate]
    ]),
    industrial: weightedScore([
      [suitability(clamp(input.industrial.laborAvailability + exportEconomyBonus * 0.25, 0, 1), 'laborAvailability'), i.labor],
      [suitability(clamp(input.industrial.marketAccess + exportEconomyBonus + mobilityBonus, 0, 1), 'industrial marketAccess'), i.market],
      [suitability(input.industrial.localDemand, 'industrial localDemand'), i.demand],
      [climate.industrial, i.climate]
    ]),
    agricultural: weightedScore([
      [suitability(input.agricultural.affordableLandAvailability, 'affordableLandAvailability'), a.land],
      [suitability(input.agricultural.foodNeedPressure, 'foodNeedPressure'), a.foodNeed],
      [suitability(clamp(input.agricultural.soilAndWaterQuality + soilPolicyBonus, 0, 1), 'soilAndWaterQuality'), a.soilWater],
      [climate.agricultural, a.climate]
    ])
  };

  return {
    residential: modifier(scores.residential, previous.residential ?? 0),
    commercial: modifier(scores.commercial, previous.commercial ?? 0),
    industrial: modifier(scores.industrial, previous.industrial ?? 0),
    agricultural: modifier(scores.agricultural, previous.agricultural ?? 0)
  };
}

/** Combine native Micropolis / food-market pressure with the bounded SmCity layer. */
export function applyMonthlyCityPressureModifiers(
  base: CityPressureModifiers,
  modifiers: CityPressureModifiers
): CityPressureValues {
  const pressure = (value: number, adjustment: number) => clamp(Math.round(value + adjustment), -1500, 1500);
  return {
    ...modifiers,
    residentialPressure: pressure(base.residential, modifiers.residential),
    commercialPressure: pressure(base.commercial, modifiers.commercial),
    industrialPressure: pressure(base.industrial, modifiers.industrial),
    agriculturalPressure: pressure(base.agricultural, modifiers.agricultural)
  };
}
