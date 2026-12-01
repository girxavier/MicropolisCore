import { describe, expect, it } from 'vitest';
import {
  createEmptyScenarioData,
  createRandomAgriculturalZone,
  createUndeterminedAgriculturalZone,
  advanceAgriculturalDevelopment,
  changeAgriculturalAssignment,
  upsertAgriculturalZone,
  getScenarioTypeProperties,
  normalizeScenarioId,
  getAnnualClimateIndices,
  recordMonthlyClimateIndex,
  updateScenarioZoneLock,
  resetScenarioTypeProperties,
  getScenarioZoneLock,
  parseScenarioSave,
  serializeScenarioSave,
  updateScenarioTypeProperty,
  getAgriculturalMarketLocalShare,
  updateAgriculturalMarketOrientation,
  updateMunicipalBudgetPolicy,
  updateMunicipalPolicy,
  scheduleAnnualBudget,
  isBudgetPreparationMonth,
  upsertCivicFacility,
  removeCivicFacility
} from './scenarioData';

describe('SmCity scenario data', () => {
  it('draws crop and production mode independently and uniformly', () => {
    const first = createRandomAgriculturalZone(20, 30, () => 0);
    expect(first).toMatchObject({ level: 1, specialization: 'MAR', productionMode: 'BIO' });
    const last = createRandomAgriculturalZone(21, 30, () => 0.999999);
    expect(last).toMatchObject({ level: 1, specialization: 'VIT', productionMode: 'CONV' });
    const independentRolls = [0.26, 0.1];
    const mixed = createRandomAgriculturalZone(22, 30, () => independentRolls.shift() ?? 0);
    expect(mixed).toMatchObject({ specialization: 'ELE', productionMode: 'BIO' });
    expect(() => createRandomAgriculturalZone(20, 30, () => 1)).toThrow(RangeError);
  });

  it('keeps a new Zone A anonymous until market pressure unlocks its first development', () => {
    let data = createEmptyScenarioData('orleans');
    const zone = createUndeterminedAgriculturalZone(20, 30);
    expect(zone).toMatchObject({ level: 0, specialization: null, productionMode: null });
    data = upsertAgriculturalZone(data, zone);
    for (let month = 0; month < 11; month += 1) data = advanceAgriculturalDevelopment(data, 0);
    expect(data.agriculturalZones['20,30']).toMatchObject({
      level: 0, specialization: null, productionMode: null, monthsInStage: 11
    });
    data = advanceAgriculturalDevelopment(data, 250, () => 0);
    expect(data.agriculturalZones['20,30']).toMatchObject({
      level: 1, specialization: 'MAR', productionMode: 'BIO', monthsInStage: 0
    });
  });

  it('starts the farm lifecycle when an old anonymous Zone A is first specialized', () => {
    let data = createEmptyScenarioData('orleans');
    data = upsertAgriculturalZone(data, createUndeterminedAgriculturalZone(23, 30));
    for (let month = 0; month < 240; month += 1) data = advanceAgriculturalDevelopment(data, 0);
    data = advanceAgriculturalDevelopment(data, 250, () => 0);
    expect(data.agriculturalZones['23,30']).toMatchObject({
      level: 1, activityAgeMonths: 0, lastStageRegressionAgeYears: 0,
      specialization: 'MAR', productionMode: 'BIO'
    });
    data = advanceAgriculturalDevelopment(data, 250);
    expect(data.agriculturalZones['23,30'].level).toBe(1);
    expect(data.agriculturalZones['23,30'].activityAgeMonths).toBe(1);
  });

  it('draws the crop and production mode independently and uniformly at first development', () => {
    let data = createEmptyScenarioData('orleans');
    data = upsertAgriculturalZone(data, createUndeterminedAgriculturalZone(21, 30));
    for (let month = 0; month < 12; month += 1) data = advanceAgriculturalDevelopment(data, 250, () => 0.999999);
    expect(data.agriculturalZones['21,30']).toMatchObject({
      level: 1, specialization: 'VIT', productionMode: 'CONV'
    });
  });

  it('stores the annual education, culture and leisure allocations in the scenario save data', () => {
    const initial = createEmptyScenarioData('orleans');
    const changed = updateMunicipalBudgetPolicy(initial, { education: 60, culture: 25, leisure: 40 });
    expect(changed.municipalBudgetPolicy).toEqual({ education: 60, culture: 25, leisure: 40 });
    expect(() => updateMunicipalBudgetPolicy(initial, { education: 120, culture: 25, leisure: 40 })).toThrow(RangeError);
  });

  it('persists valid annual policy questionnaire choices with the scenario', () => {
    const initial = createEmptyScenarioData('orleans');
    const changed = updateMunicipalPolicy(initial, {
      housing: 'affordable', economy: 'local', climate: 'adaptation',
      agriculture: 'agroecology', mobility: 'public'
    });
    expect(changed.municipalPolicy).toEqual({
      housing: 'affordable', economy: 'local', climate: 'adaptation',
      agriculture: 'agroecology', mobility: 'public'
    });
    expect(() => updateMunicipalPolicy(initial, {
      housing: 'invalid' as never, economy: 'local', climate: 'adaptation',
      agriculture: 'agroecology', mobility: 'public'
    })).toThrow(RangeError);
  });

  it('allows budget preparation only in November and December', () => {
    expect(isBudgetPreparationMonth(9)).toBe(false);  // October
    expect(isBudgetPreparationMonth(10)).toBe(true);  // November
    expect(isBudgetPreparationMonth(11)).toBe(true);  // December
    expect(isBudgetPreparationMonth(0)).toBe(false);  // January
    expect(() => isBudgetPreparationMonth(12)).toThrow(RangeError);
  });

  it('stages the December budget vote without changing active policies before January', () => {
    const initial = createEmptyScenarioData('orleans');
    const pending = scheduleAnnualBudget(initial, {
      effectiveYear: 2027, tax: 9, roads: 80, fire: 75, police: 90,
      education: 40, culture: 30, leisure: 25,
      municipalPolicy: {
        housing: 'affordable', economy: 'local', climate: 'adaptation',
        agriculture: 'agroecology', mobility: 'public'
      }
    });
    expect(pending.pendingAnnualBudget?.effectiveYear).toBe(2027);
    expect(pending.pendingAnnualBudget?.tax).toBe(9);
    expect(pending.municipalPolicy).toEqual(initial.municipalPolicy);
    expect(pending.municipalBudgetPolicy).toEqual(initial.municipalBudgetPolicy);
    expect(() => scheduleAnnualBudget(initial, {
      effectiveYear: 2027, tax: 25, roads: 80, fire: 75, police: 90,
      education: 40, culture: 30, leisure: 25,
      municipalPolicy: initial.municipalPolicy!
    })).toThrow(RangeError);
  });

  it('persists civic facility placements independently from tile artwork', () => {
    const initial = createEmptyScenarioData('orleans');
    const withSchool = upsertCivicFacility(initial, {
      id: 'temporary', typeId: 'CIV.SCHOOL', x: 20, y: 30
    });
    expect(withSchool.civicFacilities?.['20,30']).toEqual({
      id: '20,30', typeId: 'CIV.SCHOOL', x: 20, y: 30
    });
    expect(removeCivicFacility(withSchool, 20, 30).civicFacilities?.['20,30']).toBeUndefined();
    expect(() => upsertCivicFacility(initial, {
      id: 'bad', typeId: 'CIV.SCHOOL', x: 120, y: 30
    })).toThrow(RangeError);
  });

  it('normalizes scenario IDs from city file names', () => {
    expect(normalizeScenarioId('/cities/Orleans.cty')).toBe('orleans');
  });

  it('stores shared properties by construction type, not by placed occurrence', () => {
    const initial = createEmptyScenarioData('orleans');
    const changed = updateScenarioTypeProperty(initial, 'R.D2', 'climateIndex', 42);
    expect(getScenarioTypeProperties(changed, 'R.D2')).toEqual({ climateIndex: 42 });
    expect(changed.constructionTypes['R.D2']).toBeDefined();
    expect(Object.keys(changed.constructionTypes)).toEqual(['R.D2']);
  });

  it('rejects climate values outside the signed index range', () => {
    expect(() => updateScenarioTypeProperty(createEmptyScenarioData('x'), 'R.D1', 'climateIndex', 101)).toThrow(RangeError);
  });

  it('records monthly indices and only returns complete annual records', () => {
    let data = createEmptyScenarioData('orleans');
    data = recordMonthlyClimateIndex(data, 2026, 0, -10);
    expect(getAnnualClimateIndices(data, 2026)).toBeNull();
    for (let month = 1; month < 12; month += 1) data = recordMonthlyClimateIndex(data, 2026, month, month);
    expect(getAnnualClimateIndices(data, 2026)).toEqual([-10, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('stores agricultural parcels and advances one development level every twelve simulated months', () => {
    let data = createEmptyScenarioData('orleans');
    data = upsertAgriculturalZone(data, {
      id: '20,30', x: 20, y: 30, level: 0, monthsInStage: 0,
      specialization: 'MAR', productionMode: 'BIO'
    });
    for (let month = 0; month < 11; month++) data = advanceAgriculturalDevelopment(data);
    expect(data.agriculturalZones['20,30'].level).toBe(0);
    data = advanceAgriculturalDevelopment(data);
    expect(data.agriculturalZones['20,30'].level).toBe(1);
    expect(data.agriculturalZones['20,30'].monthsInStage).toBe(0);
    for (let month = 0; month < 48; month++) data = advanceAgriculturalDevelopment(data);
    expect(data.agriculturalZones['20,30'].level).toBe(5);
  });

  it('only expands agricultural parcels when monthly food-market pressure is positive', () => {
    let data = createEmptyScenarioData('orleans');
    data = upsertAgriculturalZone(data, {
      id: '20,30', x: 20, y: 30, level: 1, monthsInStage: 0,
      specialization: 'MAR', productionMode: 'BIO'
    });
    for (let month = 0; month < 12; month += 1) data = advanceAgriculturalDevelopment(data, 0);
    expect(data.agriculturalZones['20,30'].level).toBe(1);
    expect(data.agriculturalZones['20,30'].monthsInStage).toBe(12);
    data = advanceAgriculturalDevelopment(data, 250);
    expect(data.agriculturalZones['20,30'].level).toBe(2);
    expect(data.agriculturalZones['20,30'].monthsInStage).toBe(0);
  });

  it('regresses conventional farms at 20 years and once every year thereafter', () => {
    let data = createEmptyScenarioData('orleans');
    data = upsertAgriculturalZone(data, {
      id: '20,30', x: 20, y: 30, level: 5, monthsInStage: 0,
      specialization: 'MAR', productionMode: 'CONV', activityAgeMonths: 239
    });
    data = advanceAgriculturalDevelopment(data);
    expect(data.agriculturalZones['20,30'].level).toBe(4);
    expect(data.agriculturalZones['20,30'].activityAgeMonths).toBe(240);
    for (let month = 0; month < 11; month += 1) data = advanceAgriculturalDevelopment(data);
    expect(data.agriculturalZones['20,30'].level).toBe(4);
    data = advanceAgriculturalDevelopment(data);
    expect(data.agriculturalZones['20,30'].level).toBe(3);
    expect(data.agriculturalZones['20,30'].lastStageRegressionAgeYears).toBe(21);
  });

  it('keeps a known crop when a farm regrows from D0 after soil exhaustion', () => {
    let data = createEmptyScenarioData('orleans');
    data = upsertAgriculturalZone(data, {
      id: '20,30', x: 20, y: 30, level: 1, monthsInStage: 0,
      specialization: 'CER', productionMode: 'CONV', activityAgeMonths: 239
    });
    data = advanceAgriculturalDevelopment(data, 0);
    expect(data.agriculturalZones['20,30']).toMatchObject({
      level: 0, specialization: 'CER', productionMode: 'CONV',
      lastStageRegressionAgeYears: 20
    });
    for (let month = 0; month < 11; month += 1) data = advanceAgriculturalDevelopment(data, 0);
    data = advanceAgriculturalDevelopment(data, 250);
    expect(data.agriculturalZones['20,30']).toMatchObject({
      level: 1, specialization: 'CER', productionMode: 'CONV',
      lastStageRegressionAgeYears: 21
    });
    data = advanceAgriculturalDevelopment(data, 250);
    expect(data.agriculturalZones['20,30'].level).toBe(1);
  });

  it('regresses BIO farms from 30 years, then annually', () => {
    let data = createEmptyScenarioData('orleans');
    data = upsertAgriculturalZone(data, {
      id: '20,30', x: 20, y: 30, level: 5, monthsInStage: 0,
      specialization: 'MAR', productionMode: 'BIO', activityAgeMonths: 359
    });
    data = advanceAgriculturalDevelopment(data);
    expect(data.agriculturalZones['20,30'].level).toBe(4);
    expect(data.agriculturalZones['20,30'].activityAgeMonths).toBe(360);
    for (let month = 0; month < 12; month += 1) data = advanceAgriculturalDevelopment(data);
    expect(data.agriculturalZones['20,30'].level).toBe(3);
  });

  it('resets activity age and starts soil recovery when crop or mode changes', () => {
    let data = createEmptyScenarioData('orleans');
    data = upsertAgriculturalZone(data, {
      id: '20,30', x: 20, y: 30, level: 4, monthsInStage: 7,
      specialization: 'MAR', productionMode: 'CONV',
      soilFertility: 0.6, activityAgeMonths: 240, lastStageRegressionAgeYears: 20
    });
    data = updateScenarioZoneLock(data, 20, 30, true);
    data = changeAgriculturalAssignment(data, 20, 30, 'ELE', 'BIO');
    const changed = data.agriculturalZones['20,30'];
    expect(changed.specialization).toBe('ELE');
    expect(changed.productionMode).toBe('BIO');
    expect(changed.activityAgeMonths).toBe(0);
    expect(changed.lastStageRegressionAgeYears).toBe(0);
    expect(changed.level).toBe(1);
    expect(changed.soilFertility).toBe(0.6);
    expect(changed.soilRecoveryActive).toBe(true);
    expect(getScenarioZoneLock(data, 20, 30)).toBe(true);
    data = advanceAgriculturalDevelopment(data);
    expect(data.agriculturalZones['20,30'].soilFertility).toBeCloseTo(0.61);
  });

  it('prevents an agricultural parcel from advancing while its Query lock is active', () => {
    let data = createEmptyScenarioData('orleans');
    data = upsertAgriculturalZone(data, {
      id: '20,30', x: 20, y: 30, level: 2, monthsInStage: 11,
      specialization: 'MAR', productionMode: 'BIO'
    });
    data = updateScenarioZoneLock(data, 20, 30, true);
    const locked = advanceAgriculturalDevelopment(data);
    expect(locked.agriculturalZones['20,30'].level).toBe(2);
    expect(locked.agriculturalZones['20,30'].monthsInStage).toBe(11);
    const unlocked = advanceAgriculturalDevelopment(updateScenarioZoneLock(locked, 20, 30, false));
    expect(unlocked.agriculturalZones['20,30'].level).toBe(3);
    expect(unlocked.agriculturalZones['20,30'].monthsInStage).toBe(0);
  });


  it('adds the D1/D2/D3 blocked-soil delay before the first regression', () => {
    const cases = [
      { level: 1 as const, extraYears: 20 },
      { level: 2 as const, extraYears: 15 },
      { level: 3 as const, extraYears: 10 }
    ];
    for (const item of cases) {
      let data = createEmptyScenarioData('orleans');
      data = upsertAgriculturalZone(data, {
        id: '20,30', x: 20, y: 30, level: item.level, monthsInStage: 0,
        specialization: 'MAR', productionMode: 'CONV', activityAgeMonths: (20 + item.extraYears) * 12 - 1
      });
      data = updateScenarioZoneLock(data, 20, 30, true);
      data = advanceAgriculturalDevelopment(data);
      expect(data.agriculturalZones['20,30'].level).toBe(item.level - 1);
    }
  });


  it('does not delay soil exhaustion or regression at blocked D4/D5', () => {
    for (const level of [4, 5] as const) {
      let data = createEmptyScenarioData('orleans');
      data = upsertAgriculturalZone(data, {
        id: '20,30', x: 20, y: 30, level, monthsInStage: 0,
        specialization: 'MAR', productionMode: 'CONV', activityAgeMonths: 239
      });
      data = updateScenarioZoneLock(data, 20, 30, true);
      data = advanceAgriculturalDevelopment(data);
      expect(data.agriculturalZones['20,30'].level).toBe(level - 1);
    }
  });

  it('records city climate indices above 100 without clamping', () => {
    let data = createEmptyScenarioData('orleans');
    for (let month = 0; month < 12; month++) data = recordMonthlyClimateIndex(data, 2026, month, 125);
    expect(getAnnualClimateIndices(data, 2026)).toEqual(Array(12).fill(125));
  });

  it('resets all overrides for one type without changing other types', () => {
    const initial = createEmptyScenarioData('orleans');
    const one = updateScenarioTypeProperty(initial, 'R.D1', 'climateIndex', 12);
    const two = updateScenarioTypeProperty(one, 'C.PROX', 'climateIndex', 20);
    const reset = resetScenarioTypeProperties(two, 'R.D1');
    expect(reset.constructionTypes['R.D1']).toBeUndefined();
    expect(reset.constructionTypes['C.PROX']?.climateIndex).toBe(20);
  });

  it('keeps evolution locks independent for neighbouring buildings', () => {
    const initial = createEmptyScenarioData('orleans');
    const first = updateScenarioZoneLock(initial, 12, 34, true);
    const both = updateScenarioZoneLock(first, 16, 34, true);
    expect(getScenarioZoneLock(both, 12, 34)).toBe(true);
    expect(getScenarioZoneLock(both, 16, 34)).toBe(true);

    const onlySecond = updateScenarioZoneLock(both, 12, 34, false);
    expect(getScenarioZoneLock(onlySecond, 12, 34)).toBe(false);
    expect(getScenarioZoneLock(onlySecond, 16, 34)).toBe(true);
    expect(Object.keys(onlySecond.constructionTypes)).toHaveLength(0);
  });

  it('round-trips a scenario-bound game save bundle', () => {
    let scenario = updateScenarioTypeProperty(createEmptyScenarioData('orleans'), 'R.D1', 'climateIndex', -20);
    scenario = updateScenarioZoneLock(scenario, 12, 34, true);
    scenario = updateScenarioZoneLock(scenario, 16, 34, true);
    const serialized = serializeScenarioSave({
      format: 'smcity-scenario-save',
      version: 1,
      scenario,
      game: { cityFileName: 'orleans.cty', cityName: 'Orléans', cityYear: 2026, cityMonth: 0 }
    });
    const restored = parseScenarioSave(serialized).scenario;
    expect(restored.constructionTypes['R.D1'].climateIndex).toBe(-20);
    expect(getScenarioZoneLock(restored, 12, 34)).toBe(true);
    expect(getScenarioZoneLock(restored, 16, 34)).toBe(true);
  });
});


describe('Agricultural market allocation policy', () => {
  it('stores the five agreed local/export positions independently for each crop stage', () => {
    let data = createEmptyScenarioData('orleans');
    const shares = [100, 75, 50, 25, 0] as const;
    shares.forEach((share, index) => {
      data = updateAgriculturalMarketOrientation(data, 'MAR', index as 0 | 1 | 2 | 3 | 4, share);
    });
    expect(getAgriculturalMarketLocalShare(data, 'MAR', 0)).toBe(100);
    expect(getAgriculturalMarketLocalShare(data, 'MAR', 1)).toBe(75);
    expect(getAgriculturalMarketLocalShare(data, 'MAR', 2)).toBe(50);
    expect(getAgriculturalMarketLocalShare(data, 'MAR', 3)).toBe(25);
    expect(getAgriculturalMarketLocalShare(data, 'MAR', 4)).toBe(0);
    expect(getAgriculturalMarketLocalShare(data, 'CER', 1)).toBeUndefined();
  });

  it('rejects any market share outside the five supported positions', () => {
    expect(() => updateAgriculturalMarketOrientation(
      createEmptyScenarioData('orleans'), 'MAR', 1, 60 as 0 | 25 | 50 | 75 | 100
    )).toThrow(RangeError);
  });

  it('preserves market orientations in scenario save exports', () => {
    let scenario = createEmptyScenarioData('orleans');
    scenario = updateAgriculturalMarketOrientation(scenario, 'CER', 3, 25);
    const serialized = serializeScenarioSave({
      format: 'smcity-scenario-save',
      version: 1,
      scenario,
      game: { cityFileName: 'orleans.cty', cityName: 'Orléans', cityYear: 2026, cityMonth: 0 }
    });
    expect(parseScenarioSave(serialized).scenario.agriculturalMarketOrientations?.CER?.[3]).toBe(25);
  });
});
