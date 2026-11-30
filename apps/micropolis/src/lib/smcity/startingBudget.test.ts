import { describe, expect, it } from 'vitest';
import { calculateReferenceStartingFunds, isReferenceCityFile } from './startingBudget';

describe('reference city starting budget', () => {
  it('uses the 2% tax formula with the medium difficulty multiplier', () => {
    // (12,000 × 50 / 120) × 2 × 1.2 = 12,000.
    expect(calculateReferenceStartingFunds(12_000, 50)).toBe(12_000);
  });

  it('preserves the engine integer division before applying the tax rate', () => {
    expect(calculateReferenceStartingFunds(1, 119)).toBe(0);
    expect(calculateReferenceStartingFunds(1, 120)).toBe(2);
  });

  it('recognizes only the five reference city files, regardless of path casing', () => {
    expect(isReferenceCityFile('/cities/orleans.cty')).toBe(true);
    expect(isReferenceCityFile('C:\\cities\\TOULOUSE.CTY')).toBe(true);
    expect(isReferenceCityFile('/cities/player-save.cty')).toBe(false);
  });
});
