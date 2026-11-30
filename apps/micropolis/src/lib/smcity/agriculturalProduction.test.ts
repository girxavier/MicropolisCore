import { describe, expect, it } from 'vitest';
import { advanceAgriculturalSoilFertility, calculateAgriculturalYield } from './agriculturalProduction';

const ideal = {
  specialization: 'MAR' as const,
  developmentLevel: 2 as const,
  productionMode: 'BIO' as const,
  potentialYieldTonnesPerMonth: 100,
  waterSuitability: 1,
  sunshineSuitability: 1,
  temperatureSuitability: 1,
  soilFertility: 1
};

describe('Agricultural production', () => {
  it('returns the calibrated potential yield when all conditions are ideal', () => {
    expect(calculateAgriculturalYield(ideal).productionTonnes).toBe(100);
  });

  it('makes each limiting agronomic factor reduce the physical harvest', () => {
    const result = calculateAgriculturalYield({
      ...ideal,
      waterSuitability: 0.5,
      sunshineSuitability: 0.8,
      temperatureSuitability: 0.75,
      soilFertility: 0.9
    });
    expect(result.productionTonnes).toBeCloseTo(27);
    expect(result.waterFactor).toBe(0.5);
    expect(result.sunshineFactor).toBe(0.8);
    expect(result.temperatureFactor).toBe(0.75);
    expect(result.soilFactor).toBe(0.9);
  });

  it('returns zero production when a critical resource factor is zero', () => {
    expect(calculateAgriculturalYield({ ...ideal, waterSuitability: 0 }).productionTonnes).toBe(0);
  });

  it('rejects suitability values outside the normalized range', () => {
    expect(() => calculateAgriculturalYield({ ...ideal, waterSuitability: 1.1 })).toThrow(RangeError);
    expect(() => calculateAgriculturalYield({ ...ideal, soilFertility: -0.1 })).toThrow(RangeError);
  });

  it('clamps soil fertility to the valid range while applying the calibrated monthly balance', () => {
    expect(advanceAgriculturalSoilFertility(0.8, -0.1)).toBeCloseTo(0.7);
    expect(advanceAgriculturalSoilFertility(0.95, 0.1)).toBe(1);
    expect(advanceAgriculturalSoilFertility(0.05, -0.1)).toBe(0);
  });
});
