import { civicFacilityCatalog } from './civicFacilities';

/**
 * Civic building artwork starts immediately below the four agricultural
 * sprite families (last agricultural row: 42). Each building occupies one
 * 3×3 atlas group, in catalogue order, at columns 3–5.
 *
 * The nine reserved map tile IDs are shared with the agricultural overlay;
 * MOP values 25+ select civic facility families, while 1–24 remain agriculture.
 */
export const civicFacilityAtlasStartRow = 43;
export const civicFacilityAtlasStartColumn = 3;
export const civicFacilityFirstMopValue = 25;
export const civicFacilityMapTileIds = [53, 54, 55, 223, 610, 611, 1020, 1021, 1022] as const;

export interface CivicFacilityAtlasCell {
  mapTileId: number;
  mopValue: number;
  atlasTileId: number;
  tileSet: number;
}

export function civicFacilityAtlasCell(typeId: string, dx: number, dy: number): CivicFacilityAtlasCell | null {
  const facilityIndex = civicFacilityCatalog.findIndex((item) => item.id === typeId);
  if (facilityIndex < 0 || !Number.isInteger(dx) || !Number.isInteger(dy) || dx < 0 || dx > 2 || dy < 0 || dy > 2) {
    return null;
  }
  const atlasRow = civicFacilityAtlasStartRow + facilityIndex * 3 + dy;
  const atlasColumn = civicFacilityAtlasStartColumn + dx;
  return {
    mapTileId: civicFacilityMapTileIds[dy * 3 + dx],
    mopValue: civicFacilityFirstMopValue + facilityIndex,
    atlasTileId: (atlasRow % 32) * 32 + atlasColumn,
    tileSet: Math.floor(atlasRow / 32)
  };
}

export function civicFacilityAtlasCells(typeId: string): CivicFacilityAtlasCell[] {
  return Array.from({ length: 9 }, (_, index) =>
    civicFacilityAtlasCell(typeId, index % 3, Math.floor(index / 3))
  ).filter((cell): cell is CivicFacilityAtlasCell => cell !== null);
}
