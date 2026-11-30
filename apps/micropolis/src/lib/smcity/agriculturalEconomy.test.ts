import { describe, expect, it } from 'vitest';
import {
  calculateAgriculturalFoodBalance,
  type AgriculturalMarketOrientations
} from './agriculturalEconomy';

const orientations: AgriculturalMarketOrientations = {
  MAR: { 0: 100, 1: 75, 2: 50, 3: 25, 4: 0, 5: 50 },
  CEREAL: { 0: 100, 1: 75, 2: 50, 3: 25, 4: 0, 5: 50 }
};

describe('SmCity agricultural food balance', () => {
  it('supports the five local/export allocation positions', () => {
    const expected = [
      [100, 0],
      [75, 25],
      [50, 50],
      [25, 75],
      [0, 100]
    ];

    expected.forEach(([local, exported], developmentLevel) => {
      const result = calculateAgriculturalFoodBalance({
        population: 0,
        foodNeedPerResidentTonnesPerMonth: 0,
        farms: [{
          id: 'farm-1',
          farmType: 'MAR',
          developmentLevel: developmentLevel as 0 | 1 | 2 | 3 | 4,
          productionTonnes: 100
        }],
        orientations: { MAR: { 0: 100, 1: 75, 2: 50, 3: 25, 4: 0 } },
        externalDemandTonnesByType: { MAR: 100 }
      });

      expect(result.localProductionTonnes).toBe(local);
      expect(result.exportAllocationTonnes).toBe(exported);
    });
  });

  it('calculates resident food need and imports only the local deficit', () => {
    const result = calculateAgriculturalFoodBalance({
      population: 10_000,
      foodNeedPerResidentTonnesPerMonth: 0.01,
      farms: [{
        id: 'farm-1',
        farmType: 'MAR',
        developmentLevel: 0,
        productionTonnes: 65
      }],
      orientations,
      externalDemandTonnesByType: { MAR: 100 }
    });

    expect(result.foodNeedTonnes).toBe(100);
    expect(result.productionTonnes).toBe(65);
    expect(result.localProductionTonnes).toBe(65);
    expect(result.importsRequiredTonnes).toBe(35);
    expect(result.foodDeliveredTonnes).toBe(100);
    expect(result.unmetFoodNeedTonnes).toBe(0);
  });

  it('limits export sales to external demand and keeps unsold export allocation separate', () => {
    const result = calculateAgriculturalFoodBalance({
      population: 0,
      foodNeedPerResidentTonnesPerMonth: 0.01,
      farms: [{
        id: 'farm-1',
        farmType: 'MAR',
        developmentLevel: 4,
        productionTonnes: 100
      }],
      orientations,
      externalDemandTonnesByType: { MAR: 30 }
    });

    expect(result.exportAllocationTonnes).toBe(100);
    expect(result.exportsSoldTonnes).toBe(30);
    expect(result.exportSurplusTonnes).toBe(70);
    expect(result.localProductionTonnes).toBe(0);
    expect(result.importsRequiredTonnes).toBe(0);
  });

  it('aggregates farms by market segment without double-counting production', () => {
    const result = calculateAgriculturalFoodBalance({
      population: 0,
      foodNeedPerResidentTonnesPerMonth: 0,
      farms: [
        { id: 'mar-1', farmType: 'MAR', developmentLevel: 1, productionTonnes: 40 },
        { id: 'mar-2', farmType: 'MAR', developmentLevel: 2, productionTonnes: 60 },
        { id: 'cereal-1', farmType: 'CEREAL', developmentLevel: 4, productionTonnes: 20 }
      ],
      orientations,
      externalDemandTonnesByType: { MAR: 100, CEREAL: 10 }
    });

    expect(result.productionTonnes).toBe(120);
    expect(result.localProductionTonnes).toBe(60);
    expect(result.exportAllocationTonnes).toBe(60);
    expect(result.exportsSoldTonnes).toBe(50);
    expect(result.segments.MAR.productionTonnes).toBe(100);
    expect(result.segments.CEREAL.exportSurplusTonnes).toBe(10);
  });

  it('requires an explicit orientation for each farm type and development stage', () => {
    expect(() => calculateAgriculturalFoodBalance({
      population: 100,
      foodNeedPerResidentTonnesPerMonth: 0.01,
      farms: [{ id: 'farm-1', farmType: 'MAR', developmentLevel: 5, productionTonnes: 10 }],
      orientations: { MAR: { 0: 100 } },
      externalDemandTonnesByType: {}
    })).toThrow('Missing market orientation for MAR.D5');
  });

  it('rejects negative production and population inputs', () => {
    const common = {
      population: 100,
      foodNeedPerResidentTonnesPerMonth: 0.01,
      farms: [{ id: 'farm-1', farmType: 'MAR', developmentLevel: 0 as const, productionTonnes: -1 }],
      orientations,
      externalDemandTonnesByType: {}
    };
    expect(() => calculateAgriculturalFoodBalance(common)).toThrow(RangeError);
    expect(() => calculateAgriculturalFoodBalance({ ...common, population: -1 })).toThrow(RangeError);
  });
});
