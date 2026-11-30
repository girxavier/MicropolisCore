import type { AgriculturalDevelopmentLevel, AgriculturalSpecializationId } from './scenarioData';

export type AgriculturalProductionMode = 'BIO' | 'CONV';

/**
 * Provisional gameplay calibration, expressed per agricultural parcel
 * (not per hectare). These are explicit tunable values, not official French
 * agronomic yield statistics. Replace them when parcel area is modeled.
 */
export interface AgriculturalCropProfile {
  id: AgriculturalSpecializationId;
  label: string;
  /** D0 potential harvest before seasonal/weather/soil modifiers, tonnes per month. */
  baseTonnesPerParcelMonth: number;
  /** Relative production by calendar month, January first; 0 means no harvest. */
  seasonalHarvest: readonly number[];
  /** Monthly rainfall response: zero below min, best near optimum, reduced above max. */
  rainfallMm: { min: number; optimum: number; max: number };
  /** Monthly sunshine-hours response. */
  sunshineHours: { min: number; optimum: number };
  /** Average monthly temperature response and extreme-weather limits. */
  temperatureC: { optimumMin: number; optimumMax: number; frostStressBelow: number; heatStressAbove: number; lethalHeat: number };
  /** Soil depletion coefficient before stage and production-mode multipliers. */
  soilDepletionPerMonth: number;
  /** Yield multiplier for BIO relative to conventional reference. */
  bioYieldFactor: number;
  /** Soil impact multiplier for conventional production. BIO has its own recovery rule. */
  conventionalSoilFactor: number;
}

export const AGRICULTURAL_STAGE_YIELD_MULTIPLIERS: Record<AgriculturalDevelopmentLevel, number> = {
  0: 1,
  1: 1.15,
  2: 1.35,
  3: 1.6,
  4: 1.9,
  5: 2.25
};

export const AGRICULTURAL_STAGE_SOIL_INTENSITY: Record<AgriculturalDevelopmentLevel, number> = {
  0: 0.65,
  1: 0.8,
  2: 1,
  3: 1.25,
  4: 1.55,
  5: 1.9
};

/** Crop calendar and response parameters for the four supported French farm types. */
export const AGRICULTURAL_CROP_PROFILES: Record<AgriculturalSpecializationId, AgriculturalCropProfile> = {
  MAR: {
    id: 'MAR',
    label: 'Maraîchage',
    baseTonnesPerParcelMonth: 0.8,
    seasonalHarvest: [0.2, 0.2, 0.35, 0.7, 1, 1, 1, 1, 0.9, 0.65, 0.3, 0.2],
    rainfallMm: { min: 15, optimum: 65, max: 125 },
    sunshineHours: { min: 35, optimum: 190 },
    temperatureC: { optimumMin: 12, optimumMax: 25, frostStressBelow: -2, heatStressAbove: 30, lethalHeat: 42 },
    soilDepletionPerMonth: 0.009,
    bioYieldFactor: 0.9,
    conventionalSoilFactor: 1.45
  },
  ELE: {
    id: 'ELE',
    label: 'Élevage',
    baseTonnesPerParcelMonth: 0.42,
    seasonalHarvest: [0.9, 0.9, 0.95, 1, 1, 1, 1, 1, 1, 0.95, 0.9, 0.9],
    rainfallMm: { min: 10, optimum: 75, max: 160 },
    sunshineHours: { min: 20, optimum: 165 },
    temperatureC: { optimumMin: 5, optimumMax: 20, frostStressBelow: -12, heatStressAbove: 28, lethalHeat: 40 },
    soilDepletionPerMonth: 0.005,
    bioYieldFactor: 0.92,
    conventionalSoilFactor: 1.35
  },
  CER: {
    id: 'CER',
    label: 'Céréales',
    baseTonnesPerParcelMonth: 0.62,
    seasonalHarvest: [0, 0, 0, 0, 0, 0.05, 0.2, 1, 0.55, 0.05, 0, 0],
    rainfallMm: { min: 10, optimum: 55, max: 115 },
    sunshineHours: { min: 45, optimum: 220 },
    temperatureC: { optimumMin: 10, optimumMax: 23, frostStressBelow: -8, heatStressAbove: 30, lethalHeat: 42 },
    soilDepletionPerMonth: 0.008,
    bioYieldFactor: 0.88,
    conventionalSoilFactor: 1.5
  },
  VIT: {
    id: 'VIT',
    label: 'Viticulture',
    baseTonnesPerParcelMonth: 0.3,
    seasonalHarvest: [0, 0, 0, 0, 0, 0, 0.05, 0.2, 1, 0.65, 0.05, 0],
    rainfallMm: { min: 10, optimum: 45, max: 105 },
    sunshineHours: { min: 55, optimum: 230 },
    temperatureC: { optimumMin: 14, optimumMax: 27, frostStressBelow: -5, heatStressAbove: 34, lethalHeat: 45 },
    soilDepletionPerMonth: 0.006,
    bioYieldFactor: 0.9,
    conventionalSoilFactor: 1.4
  }
};

export const AGRICULTURAL_PRODUCTION_MODES: readonly AgriculturalProductionMode[] = ['BIO', 'CONV'];

export function getAgriculturalCropProfile(specialization: AgriculturalSpecializationId): AgriculturalCropProfile {
  return AGRICULTURAL_CROP_PROFILES[specialization];
}
