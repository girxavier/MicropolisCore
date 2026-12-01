/**
 * Shared starting conditions for the five SmCity reference cities.
 *
 * These are deliberate game-design defaults, not values derived from each
 * map's population or land value: every reference mayor starts identically.
 */
export const REFERENCE_CITY_IDS = ['marseille', 'gap', 'orleans', 'brest', 'toulouse'] as const;
export const REFERENCE_CITY_STARTING_FUNDS = 1_000_000;
export const REFERENCE_CITY_STARTING_TAX = 5;

export function calculateReferenceStartingFunds(): number {
  return REFERENCE_CITY_STARTING_FUNDS;
}

export function isReferenceCityFile(fileName: string): boolean {
  const leaf = fileName.trim().split(/[\\/]/).pop() ?? '';
  const id = leaf.replace(/\.cty$/i, '').toLowerCase();
  return (REFERENCE_CITY_IDS as readonly string[]).includes(id);
}
