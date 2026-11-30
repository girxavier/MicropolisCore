import { describe, expect, it } from 'vitest';
import { createEmptyScenarioData, upsertAgriculturalZone, updateAgriculturalMarketOrientation } from './scenarioData';
import { persistAgriculturalMonthResult, simulateAgriculturalMonth } from './agriculturalSimulation';

const idealJuly = {
  month: 6,
  rainfallMm: 65,
  sunshineHours: 190,
  minimumTemperatureC: 15,
  maximumTemperatureC: 25
};

describe('Monthly agricultural simulation', () => {
  it('connects real weather, parcel soil, BIO yield, market allocation and city food needs', () => {
    let scenario = createEmptyScenarioData('orleans');
    scenario = upsertAgriculturalZone(scenario, {
      id: '20,30', x: 20, y: 30, level: 2, monthsInStage: 0,
      specialization: 'MAR', productionMode: 'BIO', soilFertility: 0.8
    });
    scenario = updateAgriculturalMarketOrientation(scenario, 'MAR', 2, 75);

    const result = simulateAgriculturalMonth({
      scenario,
      population: 1_000,
      foodNeedPerResidentTonnesPerMonth: 0.001,
      conditionsByParcelId: { '20,30': { ...idealJuly, year: 2026 } },
      externalDemandTonnesByType: { MAR: 10 }
    });

    expect(result.parcelYields['20,30'].productionTonnes).toBeCloseTo(0.7308);
    expect(result.productionTonnesByType.MAR).toBeCloseTo(0.7308);
    expect(result.harvestDate).toBe('2026-07');
    const persisted = persistAgriculturalMonthResult(scenario, result);
    expect(persisted.agriculturalZones['20,30'].lastMonthlyProductionTonnes).toBeCloseTo(0.7308);
    expect(persisted.agriculturalZones['20,30'].cumulativeProductionTonnes).toBeCloseTo(0.7308);
    expect(persisted.agriculturalZones['20,30'].lastProductionDate).toBe('2026-07');
    expect(result.foodBalance.productionTonnes).toBeCloseTo(0.7308);
    expect(result.foodBalance.localProductionTonnes).toBeCloseTo(0.5481);
    expect(result.foodBalance.exportAllocationTonnes).toBeCloseTo(0.1827);
    expect(result.foodBalance.foodNeedTonnes).toBe(1);
    expect(result.foodBalance.importsRequiredTonnes).toBeCloseTo(0.4519);
    expect(result.soilFertilityByParcel['20,30']).toBeCloseTo(0.8);
    expect(result.totalAgriculturalPollutionPoints).toBe(1);
  });


  it('carries seasonal local harvest into later months and persists the reserve', () => {
    let scenario = createEmptyScenarioData('orleans');
    scenario = upsertAgriculturalZone(scenario, {
      id: '20,30', x: 20, y: 30, level: 1, monthsInStage: 0,
      specialization: 'CER', productionMode: 'CONV'
    });
    scenario = updateAgriculturalMarketOrientation(scenario, 'CER', 1, 100);
    const harvest = simulateAgriculturalMonth({
      scenario, population: 0, foodNeedPerResidentTonnesPerMonth: 0,
      conditionsByParcelId: { '20,30': { ...idealJuly, month: 5 } },
      externalDemandTonnesByType: {}
    });
    expect(harvest.closingFoodStockTonnes).toBeGreaterThan(0);
    const saved = persistAgriculturalMonthResult(scenario, harvest);
    expect(saved.agriculturalFoodStockTonnes).toBeCloseTo(harvest.closingFoodStockTonnes);
    const nextMonth = simulateAgriculturalMonth({
      scenario: saved, population: 100, foodNeedPerResidentTonnesPerMonth: 0.001,
      conditionsByParcelId: { '20,30': { ...idealJuly, month: 6 } },
      externalDemandTonnesByType: {}
    });
    expect(nextMonth.openingFoodStockTonnes).toBeCloseTo(harvest.closingFoodStockTonnes);
    expect(nextMonth.foodBalance.localSupplyTonnes).toBeCloseTo(harvest.closingFoodStockTonnes);
  });

  it('does not simulate production for an anonymous Zone A parcel', () => {
    let scenario = createEmptyScenarioData('orleans');
    scenario = upsertAgriculturalZone(scenario, {
      id: '20,30', x: 20, y: 30, level: 0, monthsInStage: 0,
      specialization: null, productionMode: null
    });
    const result = simulateAgriculturalMonth({
      scenario, population: 100, foodNeedPerResidentTonnesPerMonth: 0.01,
      conditionsByParcelId: {}, externalDemandTonnesByType: {}
    });
    expect(result.parcelYields).toEqual({});
    expect(result.productionTonnesByType).toEqual({ MAR: 0, ELE: 0, CER: 0, VIT: 0 });
  });

  it('does not silently omit a parcel with missing weather inputs', () => {
    let scenario = createEmptyScenarioData('orleans');
    scenario = upsertAgriculturalZone(scenario, {
      id: '20,30', x: 20, y: 30, level: 0, monthsInStage: 0,
      specialization: 'MAR', productionMode: 'CONV'
    });
    scenario = updateAgriculturalMarketOrientation(scenario, 'MAR', 0, 100);

    expect(() => simulateAgriculturalMonth({
      scenario,
      population: 100,
      foodNeedPerResidentTonnesPerMonth: 0.01,
      conditionsByParcelId: {},
      externalDemandTonnesByType: {}
    })).toThrow('Missing monthly agronomic conditions for parcel 20,30');
  });

  it('requires an explicit market policy for each crop and stage', () => {
    let scenario = createEmptyScenarioData('orleans');
    scenario = upsertAgriculturalZone(scenario, {
      id: '20,30', x: 20, y: 30, level: 5, monthsInStage: 0,
      specialization: 'MAR', productionMode: 'BIO'
    });

    expect(() => simulateAgriculturalMonth({
      scenario,
      population: 100,
      foodNeedPerResidentTonnesPerMonth: 0.01,
      conditionsByParcelId: { '20,30': idealJuly },
      externalDemandTonnesByType: {}
    })).toThrow('Missing market orientation for MAR.D5');
  });

  it('returns pollution and soil changes separately from food tonnes', () => {
    let scenario = createEmptyScenarioData('orleans');
    scenario = upsertAgriculturalZone(scenario, {
      id: '20,30', x: 20, y: 30, level: 4, monthsInStage: 0,
      specialization: 'ELE', productionMode: 'CONV',
      soilFertility: 0.8, activityAgeMonths: 120
    });
    scenario = updateAgriculturalMarketOrientation(scenario, 'ELE', 4, 100);
    const result = simulateAgriculturalMonth({
      scenario, population: 0, foodNeedPerResidentTonnesPerMonth: 0,
      conditionsByParcelId: { '20,30': idealJuly }, externalDemandTonnesByType: {}
    });
    expect(result.totalAgriculturalPollutionPoints).toBe(120);
    expect(result.parcelYields['20,30'].monthlySoilBalance).toBeLessThan(0);
    expect(result.soilFertilityByParcel['20,30']).toBeLessThan(0.8);
  });
});
