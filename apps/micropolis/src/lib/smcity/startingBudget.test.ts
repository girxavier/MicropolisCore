import { describe, expect, it } from 'vitest';
import {
  getReferenceCityStartingConditions,
  isReferenceCityFile,
  REFERENCE_CITY_STARTING_CONDITIONS
} from './startingBudget';

describe('reference city starting conditions', () => {
  it('sets each reference scenario treasury independently to 250,000 € for now', () => {
    expect(REFERENCE_CITY_STARTING_CONDITIONS).toEqual({
      marseille: { funds: 250_000, tax: 5 },
      gap: { funds: 250_000, tax: 5 },
      orleans: { funds: 250_000, tax: 5 },
      brest: { funds: 250_000, tax: 5 },
      toulouse: { funds: 250_000, tax: 5 }
    });
  });

  it('returns the correct independent conditions from a scenario filename', () => {
    expect(getReferenceCityStartingConditions('/cities/orleans.cty')).toEqual({ funds: 250_000, tax: 5 });
    expect(getReferenceCityStartingConditions('C:\\cities\\TOULOUSE.CTY')).toEqual({ funds: 250_000, tax: 5 });
    expect(getReferenceCityStartingConditions('/cities/player-save.cty')).toBeNull();
  });

  it('recognizes only the five reference city files, regardless of path casing', () => {
    expect(isReferenceCityFile('/cities/orleans.cty')).toBe(true);
    expect(isReferenceCityFile('C:\\cities\\TOULOUSE.CTY')).toBe(true);
    expect(isReferenceCityFile('/cities/player-save.cty')).toBe(false);
  });
});
