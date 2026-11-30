import { describe, expect, it } from 'vitest';
import { calculateAgriculturalDemand } from './agriculturalDemand';

describe('Agricultural A pressure', () => {
  const base = {
    realPopulation: 10_000,
    residentialDemand: 0,
    commercialDemand: 0,
    foodNeedPerResidentTonnesPerMonth: 0.01,
    localFoodProductionTonnes: 50
  };

  it('uses the real population and reveals a local food deficit', () => {
    const result = calculateAgriculturalDemand(base);
    expect(result.actualPopulation).toBe(10_000);
    expect(result.foodDemandTonnes).toBe(100);
    expect(result.foodGapTonnes).toBe(50);
    expect(result.agriculturalPressure).toBeGreaterThan(0);
  });

  it('increases A pressure when housing and commercial demand grow', () => {
    const basePressure = calculateAgriculturalDemand(base).agriculturalPressure;
    const growthPressure = calculateAgriculturalDemand({
      ...base, residentialDemand: 500, commercialDemand: 500
    }).agriculturalPressure;
    expect(growthPressure).toBeGreaterThan(basePressure);
  });

  it('reduces A pressure when local harvest and stocks cover more needs', () => {
    const deficit = calculateAgriculturalDemand(base);
    const supplied = calculateAgriculturalDemand({
      ...base, localFoodProductionTonnes: 105, availableFoodStockTonnes: 10
    });
    expect(supplied.agriculturalPressure).toBeLessThan(deficit.agriculturalPressure);
    expect(supplied.agriculturalPressure).toBeLessThan(0);
  });

  it('does not count imports as local agricultural production', () => {
    const result = calculateAgriculturalDemand(base);
    expect(result.localProductionTonnes).toBe(50);
    expect(result.foodGapTonnes).toBe(50);
  });

  it('keeps pressure neutral when there is no food demand', () => {
    const result = calculateAgriculturalDemand({
      ...base, realPopulation: 0, foodNeedPerResidentTonnesPerMonth: 0
    });
    expect(result.agriculturalPressure).toBe(0);
  });
});
