import type { AgriculturalDevelopmentLevel, AgriculturalSpecializationId } from './scenarioData';

/**
 * Agronomic inputs are kept explicit so the game never silently invents
 * crop yields or climate coefficients. Weather/soil systems provide suitability
 * factors in [0, 1]; a calibrated crop profile provides the potential tonnes.
 */
export interface AgriculturalYieldInputs {
  specialization: AgriculturalSpecializationId;
  developmentLevel: AgriculturalDevelopmentLevel;
  productionMode: 'BIO' | 'CONV';
  /** Calibrated monthly potential harvest for this parcel at ideal conditions. */
  potentialYieldTonnesPerMonth: number;
  /** Available soil water divided by crop water requirement, capped to [0, 1]. */
  waterSuitability: number;
  /** Crop-specific suitability derived from actual sunshine hours. */
  sunshineSuitability: number;
  /** Crop-specific suitability derived from monthly temperature. */
  temperatureSuitability: number;
  /** Current soil fertility, normalized to [0, 1]. */
  soilFertility: number;
}

export interface AgriculturalYieldResult extends AgriculturalYieldInputs {
  waterFactor: number;
  sunshineFactor: number;
  temperatureFactor: number;
  soilFactor: number;
  productionTonnes: number;
}

function assertFiniteNonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be finite and non-negative`);
  }
}

function assertSuitability(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError(`${label} must be between 0 and 1`);
  }
}

/**
 * Monthly physical harvest in tonnes.
 *
 * The multiplicative model makes each limiting factor visible and prevents
 * one excellent condition (e.g. sunshine) from compensating for a severe
 * shortage elsewhere (e.g. water). This is a transparent first model, not
 * a claim that all crops share the same response curves.
 */
export function calculateAgriculturalYield(input: AgriculturalYieldInputs): AgriculturalYieldResult {
  assertFiniteNonNegative(input.potentialYieldTonnesPerMonth, 'potentialYieldTonnesPerMonth');
  assertSuitability(input.waterSuitability, 'waterSuitability');
  assertSuitability(input.sunshineSuitability, 'sunshineSuitability');
  assertSuitability(input.temperatureSuitability, 'temperatureSuitability');
  assertSuitability(input.soilFertility, 'soilFertility');

  const waterFactor = input.waterSuitability;
  const sunshineFactor = input.sunshineSuitability;
  const temperatureFactor = input.temperatureSuitability;
  const soilFactor = input.soilFertility;
  const productionTonnes = input.potentialYieldTonnesPerMonth *
    waterFactor * sunshineFactor * temperatureFactor * soilFactor;

  return {
    ...input,
    waterFactor,
    sunshineFactor,
    temperatureFactor,
    soilFactor,
    productionTonnes
  };
}

/**
 * Soil fertility is persistent parcel state. The net monthly balance is
 * supplied by a calibrated BIO/CONV × intensity rule; it is deliberately not
 * hard-coded here before agronomic coefficients have been agreed.
 */
export function advanceAgriculturalSoilFertility(currentFertility: number, monthlySoilBalance: number): number {
  assertSuitability(currentFertility, 'currentFertility');
  if (!Number.isFinite(monthlySoilBalance)) {
    throw new RangeError('monthlySoilBalance must be finite');
  }
  return Math.max(0, Math.min(1, currentFertility + monthlySoilBalance));
}
