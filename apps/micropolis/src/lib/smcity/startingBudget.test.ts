import { describe, expect, it } from 'vitest';
import { calculateReferenceStartingFunds, isReferenceCityFile, REFERENCE_CITY_STARTING_TAX } from './startingBudget';

describe('reference city starting budget', () => {
  it('gives every reference city the fixed 250,000 € starting treasury', () => {
    expect(calculateReferenceStartingFunds()).toBe(250_000);
  });

  it('uses the agreed 5% starting tax rate', () => {
    expect(REFERENCE_CITY_STARTING_TAX).toBe(5);
  });

  it('recognizes only the five reference city files, regardless of path casing', () => {
    expect(isReferenceCityFile('/cities/orleans.cty')).toBe(true);
    expect(isReferenceCityFile('C:\\cities\\TOULOUSE.CTY')).toBe(true);
    expect(isReferenceCityFile('/cities/player-save.cty')).toBe(false);
  });
});
