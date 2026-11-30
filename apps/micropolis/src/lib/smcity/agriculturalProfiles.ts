import type { AgriculturalDevelopmentLevel, AgriculturalSpecializationId } from './scenarioData';

export type AgriculturalProductionMode = 'BIO' | 'CONV';
export type AgriculturalFarmType = 'MAR' | 'ELE' | 'CER' | 'VIT';

/**
 * Gameplay calibration, expressed per agricultural parcel (not per hectare).
 * These are explicit tunable game values, not official agronomic statistics.
 */
export interface AgriculturalCropProfile {
  id: AgriculturalSpecializationId;
  label: string;
  /** D0 potential harvest before seasonal/weather/soil modifiers, tonnes per month. */
  baseTonnesPerParcelMonth: number;
  /** Relative production by calendar month, January first; 0 means no harvest. */
  seasonalHarvest: readonly number[];
  rainfallMm: { min: number; optimum: number; max: number };
  sunshineHours: { min: number; optimum: number };
  temperatureC: { optimumMin: number; optimumMax: number; frostStressBelow: number; heatStressAbove: number; lethalHeat: number };
  /** Maximum monthly soil depletion before stage and age modifiers. */
  soilDepletionPerMonth: number;
  /** BIO is exactly 30% less productive than conventional at equal conditions. */
  bioYieldFactor: number;
  /** Conventional soil-depletion multiplier. */
  conventionalSoilFactor: number;
}

/** Linear development curve: each stage adds the same 25% capacity. */
export const AGRICULTURAL_STAGE_YIELD_INCREMENT = 0.25;
export const AGRICULTURAL_STAGE_YIELD_MULTIPLIERS: Record<AgriculturalDevelopmentLevel, number> = {
  0: 1,
  1: 1.25,
  2: 1.5,
  3: 1.75,
  4: 2,
  5: 2.25
};

/** Soil pressure also rises linearly with development intensity. */
export const AGRICULTURAL_STAGE_SOIL_INTENSITY: Record<AgriculturalDevelopmentLevel, number> = {
  0: 0.65,
  1: 0.9,
  2: 1.15,
  3: 1.4,
  4: 1.65,
  5: 1.9
};

/**
 * Pollution points per parcel per simulated month. This is a relative gameplay
 * index (not tonnes of pollutants). Conventional D1/D2 stay tiny, then pollution
 * rises sharply in D4/D5. Livestock is deliberately the major exception:
 * BIO livestock is already strongly polluting; conventional livestock is extreme.
 */
export const AGRICULTURAL_POLLUTION_POINTS: Record<
  AgriculturalSpecializationId,
  Record<AgriculturalProductionMode, Record<AgriculturalDevelopmentLevel, number>>
> = {
  MAR: {
    BIO:  { 0: 0, 1: 0.5, 2: 1, 3: 2, 4: 4, 5: 6 },
    CONV: { 0: 0, 1: 2, 2: 5, 3: 25, 4: 60, 5: 85 }
  },
  CER: {
    BIO:  { 0: 0, 1: 0.5, 2: 1, 3: 2, 4: 4, 5: 6 },
    CONV: { 0: 0, 1: 2, 2: 5, 3: 25, 4: 60, 5: 85 }
  },
  VIT: {
    BIO:  { 0: 0, 1: 0.5, 2: 1, 3: 2, 4: 4, 5: 6 },
    CONV: { 0: 0, 1: 2, 2: 5, 3: 25, 4: 60, 5: 85 }
  },
  ELE: {
    BIO:  { 0: 35, 1: 45, 2: 55, 3: 65, 4: 75, 5: 85 },
    CONV: { 0: 70, 1: 80, 2: 90, 3: 100, 4: 120, 5: 140 }
  }
};

/** Rules for ageing one uninterrupted farm assignment. */
export const AGRICULTURAL_LIFECYCLE_RULES = {
  soilDepletionStartsAfterYears: { BIO: 20, CONV: 10 },
  firstStageRegressionAfterYears: { BIO: 30, CONV: 20 },
  stageRegressionIntervalYears: 1,
  /** Tunable monthly soil loss after the threshold, before stage/mode multipliers. */
  soilDepletionPerMonthAfterThreshold: { BIO: 0.00035, CONV: 0.0008 },
  /** A change of farm activity triggers gradual soil recovery until fertility reaches 1. */
  soilRecoveryPerMonthAfterChange: 0.01,
  /** No automatic yield-age penalty: ageing is represented by soil depletion and stage regression. */
} as const;

/** Four agricultural production profiles; values are initial gameplay calibration. */
export const AGRICULTURAL_CROP_PROFILES: Record<AgriculturalFarmType, AgriculturalCropProfile> = {
  MAR: {
    id: 'MAR', label: 'Maraîchage', baseTonnesPerParcelMonth: 0.8,
    seasonalHarvest: [0.2, 0.2, 0.35, 0.7, 1, 1, 1, 1, 0.9, 0.65, 0.3, 0.2],
    rainfallMm: { min: 15, optimum: 65, max: 125 }, sunshineHours: { min: 35, optimum: 190 },
    temperatureC: { optimumMin: 12, optimumMax: 25, frostStressBelow: -2, heatStressAbove: 30, lethalHeat: 42 },
    soilDepletionPerMonth: 0.009, bioYieldFactor: 0.7, conventionalSoilFactor: 1.45
  },
  ELE: {
    id: 'ELE', label: 'Élevage', baseTonnesPerParcelMonth: 0.42,
    seasonalHarvest: [0.9, 0.9, 0.95, 1, 1, 1, 1, 1, 1, 0.95, 0.9, 0.9],
    rainfallMm: { min: 10, optimum: 75, max: 160 }, sunshineHours: { min: 20, optimum: 165 },
    temperatureC: { optimumMin: 5, optimumMax: 20, frostStressBelow: -12, heatStressAbove: 28, lethalHeat: 40 },
    soilDepletionPerMonth: 0.005, bioYieldFactor: 0.7, conventionalSoilFactor: 1.35
  },
  CER: {
    id: 'CER', label: 'Céréales', baseTonnesPerParcelMonth: 0.62,
    seasonalHarvest: [0, 0, 0, 0, 0, 0.05, 0.2, 1, 0.55, 0.05, 0, 0],
    rainfallMm: { min: 10, optimum: 55, max: 115 }, sunshineHours: { min: 45, optimum: 220 },
    temperatureC: { optimumMin: 10, optimumMax: 23, frostStressBelow: -8, heatStressAbove: 30, lethalHeat: 42 },
    soilDepletionPerMonth: 0.008, bioYieldFactor: 0.7, conventionalSoilFactor: 1.5
  },
  VIT: {
    id: 'VIT', label: 'Viticulture', baseTonnesPerParcelMonth: 0.3,
    seasonalHarvest: [0, 0, 0, 0, 0, 0, 0.05, 0.2, 1, 0.65, 0.05, 0],
    rainfallMm: { min: 10, optimum: 45, max: 105 }, sunshineHours: { min: 55, optimum: 230 },
    temperatureC: { optimumMin: 14, optimumMax: 27, frostStressBelow: -5, heatStressAbove: 34, lethalHeat: 45 },
    soilDepletionPerMonth: 0.006, bioYieldFactor: 0.7, conventionalSoilFactor: 1.4
  }
};

export const AGRICULTURAL_PRODUCTION_MODES: readonly AgriculturalProductionMode[] = ['BIO', 'CONV'];

export function getAgriculturalCropProfile(specialization: AgriculturalFarmType): AgriculturalCropProfile {
  return AGRICULTURAL_CROP_PROFILES[specialization];
}
