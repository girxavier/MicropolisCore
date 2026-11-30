import { describe, expect, it } from 'vitest';
import { createEmptyScenarioData, upsertAgriculturalZone, updateAgriculturalMarketOrientation } from './scenarioData';
import { simulateAgriculturalMonth } from './agriculturalSimulation';

describe('Monthly agricultural simulation', () => {
  it('connects parcel yields, market orientation and city food needs', () => {
    let scenario = createEmptyScenarioData('orleans');
    scenario = upsertAgriculturalZone(scenario, {
      id: '20,30', x: 20, y: 30, level: 2, monthsInStage: 0,
      specialization: 'MAR', productionMode: 'BIO', soilFertility: 0.8
    });
    scenario = updateAgriculturalMarketOrientation(scenario, 'MAR', 2, 75);

    const result = simulateAgriculturalMonth({
      scenario,
      population: 10_000,
      foodNeedPerResidentTonnesPerMonth: 0.01,
      conditionsByParcelId: {
        '20,30': {
          potentialYieldTonnesPerMonth: 100,
          waterSuitability: 1,
          sunshineSuitability: 1,
          temperatureSuitability: 1
        }
      },
      externalDemandTonnesByType: { MAR: 100 }
    });

    expect(result.parcelYields['20,30'].productionTonnes).toBe(80);
    expect(result.foodBalance.productionTonnes).toBe(80);
    expect(result.foodBalance.localProductionTonnes).toBe(60);
    expect(result.foodBalance.exportAllocationTonnes).toBe(20);
    expect(result.foodBalance.foodNeedTonnes).toBe(100);
    expect(result.foodBalance.importsRequiredTonnes).toBe(40);
  });

  it('does not silently omit a parcel with missing weather or soil inputs', () => {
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
      conditionsByParcelId: {
        '20,30': {
          potentialYieldTonnesPerMonth: 10,
          waterSuitability: 1,
          sunshineSuitability: 1,
          temperatureSuitability: 1
        }
      },
      externalDemandTonnesByType: {}
    })).toThrow('Missing market orientation for MAR.D5');
  });
});
