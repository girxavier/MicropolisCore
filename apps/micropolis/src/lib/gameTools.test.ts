import { describe, expect, it, vi } from 'vitest';
import { agriculturalLevelForTool, agriculturalProductionModeForTool, agriculturalSpecializationForTool, civicFacilityToolForType, civicFacilityTypeForTool, findScenarioBuildingAtTile, resolveDirectBuildingCenterTile, runToolWithTemporaryEditorFunds, toolFootprintAtCenter } from './gameTools';

describe('toolFootprintAtCenter', () => {
	it('1×1 tools sit on the hovered tile', () => {
		expect(toolFootprintAtCenter(10, 20, 'road')).toEqual({ x: 10, y: 20, w: 1, h: 1 });
	});

	it('the generic terrain brush edits one map cell', () => {
		expect(toolFootprintAtCenter(10, 20, 'terrain-paint')).toEqual({ x: 10, y: 20, w: 1, h: 1 });
	});

	it('3×3 zones anchor top-left at center − (1, 1)', () => {
		expect(toolFootprintAtCenter(10, 20, 'res')).toEqual({ x: 9, y: 19, w: 3, h: 3 });
	});

	it('4×4 buildings anchor top-left at center − (1, 1)', () => {
		expect(toolFootprintAtCenter(10, 20, 'seaport')).toEqual({ x: 9, y: 19, w: 4, h: 4 });
	});

	it('6×6 airport anchors top-left at center − (1, 1)', () => {
		expect(toolFootprintAtCenter(10, 20, 'airport')).toEqual({ x: 9, y: 19, w: 6, h: 6 });
	});
});

describe('direct building variants', () => {
	const module = {
		Tiles: {
			RZB: { value: 265 },
			FREEZ: { value: 244 },
			CZB: { value: 436 },
			IND1: { value: 621 }
		}
	} as never;

	it('places a free residential lot for individual houses', () => {
		expect(resolveDirectBuildingCenterTile(module, 'res-houses')).toBe(244);
	});

	it('uses engine residential and commercial density bands', () => {
		expect(resolveDirectBuildingCenterTile(module, 'res-building-1')).toBe(337);
		expect(resolveDirectBuildingCenterTile(module, 'res-building-4')).toBe(364);
		expect(resolveDirectBuildingCenterTile(module, 'com-building-1')).toBe(526);
		expect(resolveDirectBuildingCenterTile(module, 'com-building-5')).toBe(562);
	});

	it('accounts for the industrial tile family centre offset', () => {
		expect(resolveDirectBuildingCenterTile(module, 'ind-building-1')).toBe(661);
		expect(resolveDirectBuildingCenterTile(module, 'ind-building-4')).toBe(688);
	});
});

describe('agricultural placement tools', () => {
	it('uses a single generic D1 tool in game mode', () => {
		expect(agriculturalLevelForTool('agriculture')).toBe(1);
		expect(agriculturalSpecializationForTool('agriculture')).toBeNull();
		expect(agriculturalProductionModeForTool('agriculture')).toBeNull();
		expect(toolFootprintAtCenter(10, 20, 'agriculture')).toEqual({ x: 9, y: 19, w: 3, h: 3 });
	});

	it('encodes all four crops and both modes for exact editor placement', () => {
		expect(agriculturalLevelForTool('agriculture-ele-bio-d3')).toBe(3);
		expect(agriculturalSpecializationForTool('agriculture-ele-bio-d3')).toBe('ELE');
		expect(agriculturalProductionModeForTool('agriculture-ele-bio-d3')).toBe('BIO');
		expect(agriculturalSpecializationForTool('agriculture-vit-conv-d5')).toBe('VIT');
		expect(agriculturalProductionModeForTool('agriculture-vit-conv-d5')).toBe('CONV');
	});
});

describe('civic facility construction tools', () => {
	it('maps stable civic construction IDs to selectable 3×3 tools', () => {
		const tool = civicFacilityToolForType('CIV.THIRD_PLACE');
		expect(tool).toBe('civic-third-place');
		expect(civicFacilityTypeForTool(tool!)).toBe('CIV.THIRD_PLACE');
		expect(toolFootprintAtCenter(40, 50, tool!)).toEqual({ x: 39, y: 49, w: 3, h: 3 });
	});

	it('rejects unknown civic facility IDs', () => {
		expect(civicFacilityToolForType('CIV.UNKNOWN')).toBeNull();
		expect(civicFacilityTypeForTool('civic-unknown')).toBeNull();
	});
});


describe('scenario-managed building demolition lookup', () => {
	it('resolves any tile of administration and public-service facilities to the full 3×3 placement', () => {
		const data = {
			civicFacilities: {
				'40,50': { id: '40,50', typeId: 'CIV.ADMIN', x: 40, y: 50 },
				'60,70': { id: '60,70', typeId: 'CIV.FIRE', x: 60, y: 70 }
			},
			agriculturalZones: {}
		} as never;
		expect(findScenarioBuildingAtTile(data, 39, 49)).toEqual({ kind: 'civic', x: 40, y: 50 });
		expect(findScenarioBuildingAtTile(data, 61, 71)).toEqual({ kind: 'civic', x: 60, y: 70 });
	});

	it('resolves agricultural parcels across their whole 3×3 footprint', () => {
		const data = {
			civicFacilities: {},
			agriculturalZones: { '20,30': { id: '20,30', x: 20, y: 30, level: 2 } }
		} as never;
		expect(findScenarioBuildingAtTile(data, 19, 31)).toEqual({ kind: 'agricultural', x: 20, y: 30 });
		expect(findScenarioBuildingAtTile(data, 17, 30)).toBeNull();
	});
});


describe('editor construction funds', () => {
	it('restores the exact treasury after a free editor construction action', () => {
		const setFunds = vi.fn();
		const run = vi.fn(() => 'built');
		expect(runToolWithTemporaryEditorFunds(true, 125_000, setFunds, run)).toBe('built');
		expect(run).toHaveBeenCalledOnce();
		expect(setFunds).toHaveBeenNthCalledWith(1, 1_000_000_000);
		expect(setFunds).toHaveBeenNthCalledWith(2, 125_000);
	});

	it('does not alter the treasury or invoke temporary funding in game mode', () => {
		const setFunds = vi.fn();
		const run = vi.fn(() => 'built');
		expect(runToolWithTemporaryEditorFunds(false, 125_000, setFunds, run)).toBe('built');
		expect(setFunds).not.toHaveBeenCalled();
	});

	it('restores the treasury even when the native tool fails', () => {
		const setFunds = vi.fn();
		const run = vi.fn(() => { throw new Error('tool failed'); });
		expect(() => runToolWithTemporaryEditorFunds(true, 125_000, setFunds, run)).toThrow('tool failed');
		expect(setFunds).toHaveBeenLastCalledWith(125_000);
	});
});
