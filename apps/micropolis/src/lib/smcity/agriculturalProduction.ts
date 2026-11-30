import type { AgriculturalDevelopmentLevel, AgriculturalSpecializationId } from './scenarioData';
import {
  AGRICULTURAL_CROP_PROFILES,
  AGRICULTURAL_LIFECYCLE_RULES,
  AGRICULTURAL_POLLUTION_POINTS,
  AGRICULTURAL_STAGE_SOIL_INTENSITY,
  AGRICULTURAL_STAGE_YIELD_MULTIPLIERS,
  type AgriculturalProductionMode
} from './agriculturalProfiles';

export interface AgriculturalYieldInputs {
  specialization: AgriculturalSpecializationId;
  developmentLevel: AgriculturalDevelopmentLevel;
  productionMode: AgriculturalProductionMode;
  /** Calendar month: January = 0, December = 11. */
  month: number;
  /** Actual monthly rainfall, mm. */
  rainfallMm: number;
  /** Actual monthly sunshine duration, hours. */
  sunshineHours: number;
  /** Monthly mean of daily minimum temperature, °C. */
  minimumTemperatureC: number;
  /** Monthly mean of daily maximum temperature, °C. */
  maximumTemperatureC: number;
  /** Current parcel soil fertility, normalized to [0, 1]. */
  soilFertility: number;
}

export interface AgriculturalYieldResult extends AgriculturalYieldInputs {
  potentialYieldTonnes: number;
  seasonalFactor: number;
  rainfallFactor: number;
  sunshineFactor: number;
  temperatureFactor: number;
  heatStressFactor: number;
  frostStressFactor: number;
  soilFactor: number;
  productionModeFactor: number;
  productionTonnes: number;
  monthlySoilBalance: number;
}

function assertFinite(value: number, label: string): void {
  if (!Number.isFinite(value)) throw new RangeError(`${label} must be finite`);
}

function assertNonNegative(value: number, label: string): void {
  assertFinite(value, label);
  if (value < 0) throw new RangeError(`${label} must be non-negative`);
}

function assertSuitability(value: number, label: string): void {
  assertFinite(value, label);
  if (value < 0 || value > 1) throw new RangeError(`${label} must be between 0 and 1`);
}

function cappedRamp(value: number, minimum: number, optimum: number): number {
  if (value <= minimum) return 0;
  if (value >= optimum) return 1;
  return (value - minimum) / (optimum - minimum);
}

function rainfallSuitability(value: number, min: number, optimum: number, max: number): number {
  if (value <= min || value >= max) return 0;
  if (value <= optimum) return cappedRamp(value, min, optimum);
  return (max - value) / (max - optimum);
}

function temperatureSuitability(
  minimum: number,
  maximum: number,
  profile: (typeof AGRICULTURAL_CROP_PROFILES)[AgriculturalSpecializationId]
): { factor: number; heatStress: number; frostStress: number } {
  const mean = (minimum + maximum) / 2;
  const { temperatureC } = profile;
  const meanFactor = mean < temperatureC.optimumMin
    ? Math.max(0, 1 - (temperatureC.optimumMin - mean) / 24)
    : mean > temperatureC.optimumMax
      ? Math.max(0, 1 - (mean - temperatureC.optimumMax) / 22)
      : 1;

  // Heat waves and frost are separate visible penalties; they cannot be hidden
  // by a comfortable monthly mean temperature.
  const heatStress = maximum <= temperatureC.heatStressAbove
    ? 1
    : Math.max(0, (temperatureC.lethalHeat - maximum) /
      (temperatureC.lethalHeat - temperatureC.heatStressAbove));
  const frostStress = minimum >= temperatureC.frostStressBelow
    ? 1
    : Math.max(0, 1 - (temperatureC.frostStressBelow - minimum) / 18);

  return { factor: meanFactor * heatStress * frostStress, heatStress, frostStress };
}

/**
 * Calculates the physical harvest for one parcel and one calendar month.
 * All crop/mode/stage data is explicit and tunable in agriculturalProfiles.ts.
 * Yield values are provisional per-parcel gameplay units until parcel hectares
 * and local agronomic reference yields are modeled.
 */
export function calculateAgriculturalYield(input: AgriculturalYieldInputs): AgriculturalYieldResult {
  if (!Number.isInteger(input.month) || input.month < 0 || input.month > 11) {
    throw new RangeError('month must be an integer from 0 to 11');
  }
  assertNonNegative(input.rainfallMm, 'rainfallMm');
  assertNonNegative(input.sunshineHours, 'sunshineHours');
  assertFinite(input.minimumTemperatureC, 'minimumTemperatureC');
  assertFinite(input.maximumTemperatureC, 'maximumTemperatureC');
  if (input.minimumTemperatureC > input.maximumTemperatureC) {
    throw new RangeError('minimumTemperatureC cannot exceed maximumTemperatureC');
  }
  assertSuitability(input.soilFertility, 'soilFertility');
  if (!Number.isInteger(input.developmentLevel) || input.developmentLevel < 0 || input.developmentLevel > 5) {
    throw new RangeError('developmentLevel must be between D0 and D5');
  }

  const profile = AGRICULTURAL_CROP_PROFILES[input.specialization];
  const seasonalFactor = profile.seasonalHarvest[input.month];
  const rainfallFactor = rainfallSuitability(
    input.rainfallMm,
    profile.rainfallMm.min,
    profile.rainfallMm.optimum,
    profile.rainfallMm.max
  );
  const sunshineFactor = cappedRamp(
    input.sunshineHours,
    profile.sunshineHours.min,
    profile.sunshineHours.optimum
  );
  const temperature = temperatureSuitability(
    input.minimumTemperatureC,
    input.maximumTemperatureC,
    profile
  );
  const soilFactor = 0.35 + input.soilFertility * 0.65;
  const productionModeFactor = input.productionMode === 'BIO' ? profile.bioYieldFactor : 1;
  const potentialYieldTonnes = profile.baseTonnesPerParcelMonth *
    AGRICULTURAL_STAGE_YIELD_MULTIPLIERS[input.developmentLevel];
  const productionTonnes = potentialYieldTonnes *
    seasonalFactor * rainfallFactor * sunshineFactor * temperature.factor *
    soilFactor * productionModeFactor;

  const activeSeason = seasonalFactor > 0;
  const intensity = AGRICULTURAL_STAGE_SOIL_INTENSITY[input.developmentLevel];
  const monthlySoilBalance = activeSeason
    ? -profile.soilDepletionPerMonth * intensity *
      (input.productionMode === 'BIO' ? 0.75 : profile.conventionalSoilFactor)
    : input.productionMode === 'BIO' ? 0.0015 : 0.0002;

  return {
    ...input,
    potentialYieldTonnes,
    seasonalFactor,
    rainfallFactor,
    sunshineFactor,
    temperatureFactor: temperature.factor,
    heatStressFactor: temperature.heatStress,
    frostStressFactor: temperature.frostStress,
    soilFactor,
    productionModeFactor,
    productionTonnes,
    monthlySoilBalance
  };
}

/** Apply the month's soil balance and keep fertility between exhausted and fully fertile. */
export function advanceAgriculturalSoilFertility(currentFertility: number, monthlySoilBalance: number): number {
  assertSuitability(currentFertility, 'currentFertility');
  assertFinite(monthlySoilBalance, 'monthlySoilBalance');
  return Math.max(0, Math.min(1, currentFertility + monthlySoilBalance));
}
