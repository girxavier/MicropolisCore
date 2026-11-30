import { describe, expect, it } from 'vitest';
import { advanceAgriculturalSoilFertility, calculateAgriculturalYield } from './agriculturalProduction';
import { AGRICULTURAL_STAGE_YIELD_MULTIPLIERS } from './agriculturalProfiles';

const ideal = {
  specialization: 'MAR' as const,
  developmentLevel: 2 as const,
  month: 6,
  rainfallMm: 65,
  sunshineHours: 190,
  minimumTemperatureC: 15,
  maximumTemperatureC: 25,
  soilFertility: 1
};

describe('Agricultural production profiles', () => {
  it('uses a linear development yield curve from D0 to D5', () => {
    expect(Object.values(AGRICULTURAL_STAGE_YIELD_MULTIPLIERS)).toEqual([1, 1.25, 1.5, 1.75, 2, 2.25]);
    for (let level = 1; level <= 5; level += 1) {
      expect(AGRICULTURAL_STAGE_YIELD_MULTIPLIERS[level as 1 | 2 | 3 | 4 | 5] -
        AGRICULTURAL_STAGE_YIELD_MULTIPLIERS[(level - 1) as 0 | 1 | 2 | 3 | 4]).toBeCloseTo(0.25);
    }
  });

  it('delivers cereal harvest only in June and vine harvest only in November', () => {
    const cerealJune = calculateAgriculturalYield({
      ...ideal, specialization: 'CER', productionMode: 'CONV', month: 5
    });
    const cerealJuly = calculateAgriculturalYield({
      ...ideal, specialization: 'CER', productionMode: 'CONV', month: 6
    });
    const vineNovember = calculateAgriculturalYield({
      ...ideal, specialization: 'VIT', productionMode: 'CONV', month: 10
    });
    const vineOctober = calculateAgriculturalYield({
      ...ideal, specialization: 'VIT', productionMode: 'CONV', month: 9
    });
    expect(cerealJune.productionTonnes).toBeGreaterThan(0);
    expect(cerealJuly.productionTonnes).toBe(0);
    expect(vineNovember.productionTonnes).toBeGreaterThan(0);
    expect(vineOctober.productionTonnes).toBe(0);
  });

  it('produces maraichage and livestock harvest in every month', () => {
    for (let month = 0; month < 12; month += 1) {
      for (const specialization of ['MAR', 'ELE'] as const) {
        const result = calculateAgriculturalYield({
          ...ideal, specialization, productionMode: 'CONV', month
        });
        expect(result.productionTonnes).toBeGreaterThan(0);
      }
    }
  });

  it('makes BIO production exactly 30% lower under identical conditions', () => {
    const conventional = calculateAgriculturalYield({ ...ideal, productionMode: 'CONV' });
    const bio = calculateAgriculturalYield({ ...ideal, productionMode: 'BIO' });
    expect(bio.productionTonnes).toBeCloseTo(conventional.productionTonnes * 0.7);
    expect(bio.productionModeFactor).toBe(0.7);
  });

  it('applies seasonal, rainfall, sunshine, temperature and soil effects to physical tonnes', () => {
    const result = calculateAgriculturalYield({
      ...ideal,
      productionMode: 'CONV',
      rainfallMm: 20,
      sunshineHours: 100,
      maximumTemperatureC: 38,
      soilFertility: 0.5
    });
    expect(result.productionTonnes).toBeLessThan(
      calculateAgriculturalYield({ ...ideal, productionMode: 'CONV' }).productionTonnes
    );
    expect(result.heatStressFactor).toBeLessThan(1);
    expect(result.soilFactor).toBe(0.675);
  });

  it('does not deplete conventional soil before ten years, then starts depletion', () => {
    const before = calculateAgriculturalYield({ ...ideal, productionMode: 'CONV', activityAgeMonths: 119 });
    const atThreshold = calculateAgriculturalYield({ ...ideal, productionMode: 'CONV', activityAgeMonths: 120 });
    expect(before.monthlySoilBalance).toBe(0);
    expect(atThreshold.monthlySoilBalance).toBeLessThan(0);
  });

  it('does not deplete BIO soil before twenty years, then starts depletion', () => {
    const before = calculateAgriculturalYield({ ...ideal, productionMode: 'BIO', activityAgeMonths: 239 });
    const atThreshold = calculateAgriculturalYield({ ...ideal, productionMode: 'BIO', activityAgeMonths: 240 });
    expect(before.monthlySoilBalance).toBe(0);
    expect(atThreshold.monthlySoilBalance).toBeLessThan(0);
  });


  it('delays soil depletion for blocked D1, D2 and D3 by the agreed additional years', () => {
    const delays = [{ level: 1 as const, years: 20 }, { level: 2 as const, years: 15 }, { level: 3 as const, years: 10 }];
    for (const item of delays) {
      const thresholdMonths = (10 + item.years) * 12;
      const before = calculateAgriculturalYield({
        ...ideal, developmentLevel: item.level, productionMode: 'CONV', developmentLocked: true,
        activityAgeMonths: thresholdMonths - 1
      });
      const at = calculateAgriculturalYield({
        ...ideal, developmentLevel: item.level, productionMode: 'CONV', developmentLocked: true,
        activityAgeMonths: thresholdMonths
      });
      expect(before.monthlySoilBalance).toBe(0);
      expect(at.monthlySoilBalance).toBeLessThan(0);
    }
  });

  it('does not grant a soil-delay bonus to blocked D4 or D5', () => {
    const d4 = calculateAgriculturalYield({ ...ideal, developmentLevel: 4, productionMode: 'CONV', developmentLocked: true, activityAgeMonths: 120 });
    const d5 = calculateAgriculturalYield({ ...ideal, developmentLevel: 5, productionMode: 'CONV', developmentLocked: true, activityAgeMonths: 120 });
    expect(d4.monthlySoilBalance).toBeLessThan(0);
    expect(d5.monthlySoilBalance).toBeLessThan(0);
  });

  it('recovers soil after a crop assignment change', () => {
    const result = calculateAgriculturalYield({
      ...ideal, productionMode: 'CONV', activityAgeMonths: 200, soilRecoveryActive: true
    });
    expect(result.monthlySoilBalance).toBeGreaterThan(0);
    expect(advanceAgriculturalSoilFertility(0.7, result.monthlySoilBalance)).toBeCloseTo(0.71);
    expect(advanceAgriculturalSoilFertility(0.995, result.monthlySoilBalance)).toBe(1);
  });

  it('keeps livestock pollution high in BIO and extreme in conventional farming', () => {
    const bio = calculateAgriculturalYield({ ...ideal, specialization: 'ELE', productionMode: 'BIO', developmentLevel: 2 });
    const conventional = calculateAgriculturalYield({ ...ideal, specialization: 'ELE', productionMode: 'CONV', developmentLevel: 2 });
    const marketGarden = calculateAgriculturalYield({ ...ideal, specialization: 'MAR', productionMode: 'BIO', developmentLevel: 2 });
    expect(bio.pollutionPoints).toBeGreaterThan(50);
    expect(conventional.pollutionPoints).toBeGreaterThan(90);
    expect(marketGarden.pollutionPoints).toBeLessThan(2);
  });

  it('keeps conventional D1/D2 pollution tiny and D4/D5 pollution strong', () => {
    const pollution = [1, 2, 3, 4, 5].map(level =>
      calculateAgriculturalYield({
        ...ideal, specialization: 'CER', productionMode: 'CONV',
        developmentLevel: level as 1 | 2 | 3 | 4 | 5
      }).pollutionPoints
    );
    expect(pollution[0]).toBeLessThan(5);
    expect(pollution[1]).toBeLessThan(10);
    expect(pollution[3]).toBeGreaterThan(50);
    expect(pollution[4]).toBeGreaterThan(80);
  });

  it('rejects invalid monthly inputs and clamps soil fertility', () => {
    expect(() => calculateAgriculturalYield({ ...ideal, productionMode: 'BIO', month: 12 })).toThrow(RangeError);
    expect(advanceAgriculturalSoilFertility(0.8, -0.1)).toBeCloseTo(0.7);
    expect(advanceAgriculturalSoilFertility(0.95, 0.1)).toBe(1);
    expect(advanceAgriculturalSoilFertility(0.05, -0.1)).toBe(0);
  });
});
