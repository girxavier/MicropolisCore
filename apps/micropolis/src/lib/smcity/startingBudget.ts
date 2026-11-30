/**
 * Starting treasury for the five reference cities.
 *
 * We normalize their difficulty to Micropolis' medium level before applying
 * the same tax rule to each city. The engine's collectTax() first performs
 * integer division by 120, then applies the tax rate and FLevels[medium] = 1.2.
 */
export const REFERENCE_CITY_IDS = ['marseille', 'gap', 'orleans', 'brest', 'toulouse'] as const;

export function calculateReferenceStartingFunds(totalPop: number, landValueAverage: number): number {
  const population = Number.isFinite(totalPop) ? Math.max(0, Math.trunc(totalPop)) : 0;
  const landValue = Number.isFinite(landValueAverage) ? Math.max(0, Math.trunc(landValueAverage)) : 0;
  const taxableBase = Math.trunc((population * landValue) / 120);
  // 2% tax rate × medium-difficulty multiplier (1.2).
  return Math.trunc(taxableBase * 2 * 1.2);
}

export function isReferenceCityFile(fileName: string): boolean {
  const leaf = fileName.trim().replace(/\\\\/g, '/').split('/').pop() ?? '';
  const id = leaf.replace(/\\.cty$/i, '').toLowerCase();
  return (REFERENCE_CITY_IDS as readonly string[]).includes(id);
}
