/**
 * Starting conditions for each SmCity reference scenario.
 *
 * Keep each city's treasury as an independent setting: the five values happen
 * to start at 250,000 €, but can be tuned separately as scenarios are balanced.
 */
export const REFERENCE_CITY_STARTING_CONDITIONS = {
  marseille: { funds: 250_000, tax: 5 },
  gap: { funds: 250_000, tax: 5 },
  orleans: { funds: 250_000, tax: 5 },
  brest: { funds: 250_000, tax: 5 },
  toulouse: { funds: 250_000, tax: 5 },
} as const;

export type ReferenceCityId = keyof typeof REFERENCE_CITY_STARTING_CONDITIONS;

export function getReferenceCityStartingConditions(fileName: string) {
  const leaf = fileName.trim().split(/[\\/]/).pop() ?? '';
  const id = leaf.replace(/\.cty$/i, '').toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(REFERENCE_CITY_STARTING_CONDITIONS, id)) return null;
  return REFERENCE_CITY_STARTING_CONDITIONS[id as ReferenceCityId];
}

export function isReferenceCityFile(fileName: string): boolean {
  return getReferenceCityStartingConditions(fileName) !== null;
}
