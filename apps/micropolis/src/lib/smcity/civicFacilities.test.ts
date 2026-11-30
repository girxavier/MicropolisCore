import { describe, expect, it } from 'vitest';
import { assessCivicFacilityNeeds, civicFacilityCatalog } from './civicFacilities';

describe('civic facility demand', () => {
  it('keeps the initial special-building list aligned with the civic construction catalogue', () => {
    const ids = civicFacilityCatalog.map((item) => item.id);
    expect(ids).toContain('CIV.SCHOOL');
    expect(ids).toContain('CIV.THEATRE');
    expect(ids).toContain('CIV.THIRD_PLACE');
    expect(ids).toContain('CIV.ADMIN');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('creates a resident request when the city reaches a facility threshold', () => {
    const needs = assessCivicFacilityNeeds(1000, []);
    expect(needs[0]).toMatchObject({
      typeId: 'CIV.SCHOOL',
      label: 'École',
      existing: 0,
      expected: 1,
      missing: 1,
      constructionCost: 6000,
      annualMaintenanceCost: 500
    });
    expect(needs[0].message).toContain('réclament');
  });

  it('stops requesting a facility once its population coverage is met', () => {
    const needs = assessCivicFacilityNeeds(1000, [
      { id: '20,30', typeId: 'CIV.SCHOOL', x: 20, y: 30 }
    ]);
    expect(needs.some((item) => item.typeId === 'CIV.SCHOOL')).toBe(false);
  });

  it('asks for additional capacity when population grows beyond existing coverage', () => {
    const needs = assessCivicFacilityNeeds(6000, [
      { id: '20,30', typeId: 'CIV.SCHOOL', x: 20, y: 30 }
    ]);
    expect(needs.find((item) => item.typeId === 'CIV.SCHOOL')).toMatchObject({
      existing: 1,
      expected: 3,
      missing: 2
    });
  });

  it('rejects invalid population values', () => {
    expect(() => assessCivicFacilityNeeds(-1, [])).toThrow(RangeError);
  });
});
