import { describe, expect, it } from 'vitest';
import { civicFacilityAtlasCell, civicFacilityAtlasCells, civicFacilityAtlasStartRow } from './civicFacilityAtlas';
import { civicFacilityCatalog } from './civicFacilities';

describe('civic facility atlas allocation', () => {
  it('starts on the first atlas row after the agricultural artwork', () => {
    expect(civicFacilityAtlasStartRow).toBe(43);
    expect(civicFacilityAtlasCell('CIV.SCHOOL', 0, 0)).toMatchObject({
      mapTileId: 53,
      mopValue: 25,
      tileSet: 1,
      atlasTileId: 11 * 32 + 3
    });
  });

  it('allocates one unique 3×3 atlas group per civic building', () => {
    const groups = civicFacilityCatalog.map((facility) => civicFacilityAtlasCells(facility.id));
    expect(groups.every((group) => group.length === 9)).toBe(true);
    const mopValues = groups.map((group) => group[0].mopValue);
    expect(new Set(mopValues).size).toBe(civicFacilityCatalog.length);
    const sourceCells = groups.flat().map((cell) => `${cell.tileSet}:${cell.atlasTileId}`);
    expect(new Set(sourceCells).size).toBe(sourceCells.length);
  });

  it('keeps all allocated artwork below the agriculture rows and inside the 10-set atlas', () => {
    const last = civicFacilityCatalog.at(-1)!;
    const cells = civicFacilityAtlasCells(last.id);
    expect(cells.every((cell) => cell.tileSet >= 1 && cell.tileSet < 10)).toBe(true);
    expect(cells.every((cell) => cell.atlasTileId >= 0 && cell.atlasTileId < 1024)).toBe(true);
  });

  it('rejects unknown facilities and cells outside a 3×3 footprint', () => {
    expect(civicFacilityAtlasCell('CIV.UNKNOWN', 0, 0)).toBeNull();
    expect(civicFacilityAtlasCell('CIV.SCHOOL', 3, 0)).toBeNull();
  });
});
