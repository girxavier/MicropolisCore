import type { EditingTool, MainModule } from '../types/micropolisengine.d.js';
import { civicFacilityCatalog } from './smcity/civicFacilities';
import type { ScenarioData } from './smcity/scenarioData';

export type AgriculturalFarmToolType = 'mar' | 'ele' | 'cer' | 'vit';
export type AgriculturalFarmToolMode = 'bio' | 'conv';
export type CivicFacilityToolId = `civic-${string}`;
export type AgriculturalFarmToolId = `agriculture-${AgriculturalFarmToolType}-${AgriculturalFarmToolMode}-d${1 | 2 | 3 | 4 | 5}`;

export type ToolId =
	| 'query'
	| 'bulldoze'
	| 'clear'
	| 'wire'
	| 'road'
	| 'rail'
	| 'park'
	| 'res'
	| 'com'
	| 'ind'
	| 'police'
	| 'fire'
	| 'seaport'
	| 'coal'
	| 'stadium'
	| 'nuclear'
	| 'airport'
	| 'water'
	| 'land'
	| 'forest'
	| 'terrain-paint'
	| 'res-houses' | 'res-building-1' | 'res-building-2' | 'res-building-3' | 'res-building-4'
	| 'com-building-1' | 'com-building-2' | 'com-building-3' | 'com-building-4' | 'com-building-5'
	| 'ind-building-1' | 'ind-building-2' | 'ind-building-3' | 'ind-building-4'
	| 'agriculture'
	| CivicFacilityToolId
	| AgriculturalFarmToolId
	| 'agriculture-maraichage-bio'
	| 'agriculture-maraichage-bio-d1' | 'agriculture-maraichage-bio-d2' | 'agriculture-maraichage-bio-d3' | 'agriculture-maraichage-bio-d4' | 'agriculture-maraichage-bio-d5'
	| 'agriculture-maraichage-conv'
	| 'agriculture-maraichage-conv-d1' | 'agriculture-maraichage-conv-d2' | 'agriculture-maraichage-conv-d3' | 'agriculture-maraichage-conv-d4' | 'agriculture-maraichage-conv-d5';


export type TerrainBrushId = 'land' | 'water' | 'forest';

export const TERRAIN_BRUSHES: ReadonlyArray<{ id: TerrainBrushId; label: string; tileId: number }> = [
	{ id: 'land', label: 'Terre nue', tileId: 0 },
	{ id: 'water', label: 'Eau douce', tileId: 2 },
	{ id: 'forest', label: 'Forêt', tileId: 37 },
];

export interface ToolDef {
	id: ToolId;
	/** Title-case name shown in the palette (after the shortcut). */
	label: string;
	shortcut: string;
	/** Engine cost per placement (from `gCostOf[]` in tool.cpp). */
	cost: number;
}

export interface ToolGroup {
	id: string;
	/** Optional muted group heading in the palette. */
	label?: string;
	tools: ToolDef[];
}

/** Cheapest → most expensive; similar tools grouped. */
export const GAME_TOOL_GROUPS: ToolGroup[] = [
	{
		id: 'inspect',
		tools: [{ id: 'query', label: 'Query', shortcut: 'Q', cost: 0 }],
	},
	{
		id: 'clear',
		tools: [
			{ id: 'clear', label: 'CLEAR · Terre nue', shortcut: 'X', cost: 0 },
			{ id: 'bulldoze', label: 'Bulldozer', shortcut: 'B', cost: 1 }
		],
	},
	{
		id: 'transport',
		label: 'Transport',
		tools: [
			{ id: 'wire', label: 'Wire', shortcut: 'W', cost: 5 },
			{ id: 'road', label: 'Road', shortcut: 'R', cost: 10 },
			{ id: 'rail', label: 'Rail', shortcut: 'L', cost: 20 },
		],
	},
	{
		id: 'zones',
		label: 'Zones',
		tools: [
			{ id: 'res', label: 'Residential', shortcut: 'U', cost: 100 },
			{ id: 'com', label: 'Commercial', shortcut: 'E', cost: 100 },
			{ id: 'ind', label: 'Industrial', shortcut: 'T', cost: 100 },
			{ id: 'agriculture', label: 'Agriculture', shortcut: '—', cost: 100 },
		],
	},
	{
		id: 'civic',
		label: 'Civic',
		tools: [
			{ id: 'park', label: 'Park', shortcut: 'P', cost: 10 },
			{ id: 'police', label: 'Police', shortcut: 'K', cost: 500 },
			{ id: 'fire', label: 'Fire', shortcut: 'F', cost: 500 },
		],
	},
	{
		id: 'civic-facilities',
		label: 'Équipements collectifs',
		tools: civicFacilityCatalog.map((facility) => ({
			id: `civic-${facility.id.slice(4).toLowerCase().replace(/_/g, '-')}` as CivicFacilityToolId,
			label: facility.label,
			shortcut: '—',
			cost: facility.constructionCost
		})),
	},
	{
		id: 'major',
		label: 'Major',
		tools: [
			{ id: 'seaport', label: 'Seaport', shortcut: 'H', cost: 3000 },
			{ id: 'coal', label: 'Coal Power', shortcut: 'Y', cost: 3000 },
			{ id: 'stadium', label: 'Stadium', shortcut: 'S', cost: 5000 },
			{ id: 'nuclear', label: 'Nuclear', shortcut: 'N', cost: 5000 },
			{ id: 'airport', label: 'Airport', shortcut: 'A', cost: 10000 },
		],
	},
	{
		id: 'residential-buildings',
		label: 'Bâtiments résidentiels',
		tools: [
			{ id: 'res-houses', label: 'Maisons individuelles', shortcut: '—', cost: 0 },
			{ id: 'res-building-1', label: 'Faible densité', shortcut: '—', cost: 0 },
			{ id: 'res-building-2', label: 'Densité moyenne-faible', shortcut: '—', cost: 0 },
			{ id: 'res-building-3', label: 'Densité moyenne-forte', shortcut: '—', cost: 0 },
			{ id: 'res-building-4', label: 'Forte densité', shortcut: '—', cost: 0 },
		],
	},
	{
		id: 'commercial-buildings',
		label: 'Bâtiments commerciaux',
		tools: [
			{ id: 'com-building-1', label: 'Commerce · densité 1', shortcut: '—', cost: 0 },
			{ id: 'com-building-2', label: 'Commerce · densité 2', shortcut: '—', cost: 0 },
			{ id: 'com-building-3', label: 'Commerce · densité 3', shortcut: '—', cost: 0 },
			{ id: 'com-building-4', label: 'Commerce · densité 4', shortcut: '—', cost: 0 },
			{ id: 'com-building-5', label: 'Commerce · densité 5', shortcut: '—', cost: 0 },
		],
	},
	{
		id: 'industrial-buildings',
		label: 'Bâtiments industriels',
		tools: [
			{ id: 'ind-building-1', label: 'Industrie · densité 1', shortcut: '—', cost: 0 },
			{ id: 'ind-building-2', label: 'Industrie · densité 2', shortcut: '—', cost: 0 },
			{ id: 'ind-building-3', label: 'Industrie · densité 3', shortcut: '—', cost: 0 },
			{ id: 'ind-building-4', label: 'Industrie · densité 4', shortcut: '—', cost: 0 },
		],
	},
	{
		id: 'agriculture-buildings',
		label: 'Parcelles agricoles · édition précise',
		tools: (['mar', 'ele', 'cer', 'vit'] as const).flatMap((crop) =>
			(['bio', 'conv'] as const).flatMap((mode) =>
				([1, 2, 3, 4, 5] as const).map((level) => ({
					id: `agriculture-${crop}-${mode}-d${level}` as AgriculturalFarmToolId,
					label: `${({ mar: 'Maraîchage', ele: 'Élevage', cer: 'Céréales', vit: 'Vigne' })[crop]} ${mode.toUpperCase()} · D${level}`,
					shortcut: '—',
					cost: 0
				}))
			)
		),
	},
	{
		id: 'terrain',
		label: 'Terrain',
		tools: [
			{ id: 'terrain-paint', label: 'Pinceau terrain', shortcut: '—', cost: 0 },
			{ id: 'water', label: 'Eau douce (rivière / lac)', shortcut: 'M', cost: 0 },
			{ id: 'forest', label: 'Forêt', shortcut: 'V', cost: 0 },
			{ id: 'land', label: 'Dégager le terrain', shortcut: 'G', cost: 0 },
		],
	},
];

/** Map a civic construction ID to its palette tool ID for message actions. */
export function civicFacilityToolForType(typeId: string): CivicFacilityToolId | null {
	const facility = civicFacilityCatalog.find((item) => item.id === typeId);
	return facility
		? `civic-${facility.id.slice(4).toLowerCase().replace(/_/g, '-')}`
		: null;
}

/** Map a civic palette entry back to its stable scenario construction ID. */
export function civicFacilityTypeForTool(id: string): string | null {
	return civicFacilityCatalog.find((facility) =>
		`civic-${facility.id.slice(4).toLowerCase().replace(/_/g, '-')}` === id
	)?.id ?? null;
}

export interface ScenarioBuildingFootprint {
	kind: 'agricultural' | 'civic';
	x: number;
	y: number;
}

/** Temporarily grant construction funds for one editor action, then restore the exact treasury. */
export function runToolWithTemporaryEditorFunds<T>(
	editorMode: boolean,
	currentFunds: number,
	setFunds: (funds: number) => void,
	run: () => T
): T {
	if (!editorMode) return run();
	setFunds(1_000_000_000);
	try {
		return run();
	} finally {
		setFunds(currentFunds);
	}
}

/** Resolve any clicked tile in a scenario-managed 3×3 building to its placement centre. */
export function findScenarioBuildingAtTile(
	data: Pick<ScenarioData, 'agriculturalZones' | 'civicFacilities'>,
	x: number,
	y: number
): ScenarioBuildingFootprint | null {
	const civic = Object.values(data.civicFacilities ?? {}).find((facility) =>
		Math.abs(facility.x - x) <= 1 && Math.abs(facility.y - y) <= 1
	);
	if (civic) return { kind: 'civic', x: civic.x, y: civic.y };
	const agricultural = Object.values(data.agriculturalZones ?? {}).find((zone) =>
		Math.abs(zone.x - x) <= 1 && Math.abs(zone.y - y) <= 1
	);
	return agricultural ? { kind: 'agricultural', x: agricultural.x, y: agricultural.y } : null;
}

export const GAME_TOOLS: ToolDef[] = GAME_TOOL_GROUPS.flatMap((g) => g.tools);

export const TOOL_BY_SHORTCUT: Record<string, ToolId> = Object.fromEntries(
	GAME_TOOLS.filter((t) => t.shortcut !== '—').map((t) => [t.shortcut.toLowerCase(), t.id]),
);

export function toolMenuLabel(tool: ToolDef): string {
	return `${tool.label} ($${tool.cost})`;
}

export function resolveEditingTool(module: MainModule, id: ToolId): EditingTool {
	const t = module.EditingTool;
	if (id.startsWith('civic-')) return t.TOOL_COMMERCIAL;
	if (id === 'agriculture' || id.startsWith('agriculture-')) return t.TOOL_COMMERCIAL;
	switch (id) {
		case 'query':
			return t.TOOL_QUERY;
		case 'bulldoze':
		case 'clear':
			return t.TOOL_BULLDOZER;
		case 'wire':
			return t.TOOL_WIRE;
		case 'road':
			return t.TOOL_ROAD;
		case 'rail':
			return t.TOOL_RAILROAD;
		case 'park':
			return t.TOOL_PARK;
		case 'res':
			return t.TOOL_RESIDENTIAL;
		case 'com':
			return t.TOOL_COMMERCIAL;
		case 'ind':
			return t.TOOL_INDUSTRIAL;
		case 'police':
			return t.TOOL_POLICESTATION;
		case 'fire':
			return t.TOOL_FIRESTATION;
		case 'seaport':
			return t.TOOL_SEAPORT;
		case 'coal':
			return t.TOOL_COALPOWER;
		case 'stadium':
			return t.TOOL_STADIUM;
		case 'nuclear':
			return t.TOOL_NUCLEARPOWER;
		case 'airport':
			return t.TOOL_AIRPORT;
		case 'terrain-paint':
			// The editor handles this generic brush directly; this is a safe fallback.
			return t.TOOL_LAND;
		case 'water':
			return t.TOOL_WATER;
		case 'land':
			return t.TOOL_LAND;
		case 'forest':
			return t.TOOL_FOREST;
		case 'res-houses': case 'res-building-1': case 'res-building-2': case 'res-building-3': case 'res-building-4':
			return t.TOOL_RESIDENTIAL;
		case 'com-building-1': case 'com-building-2': case 'com-building-3': case 'com-building-4': case 'com-building-5':
			return t.TOOL_COMMERCIAL;
		case 'ind-building-1': case 'ind-building-2': case 'ind-building-3': case 'ind-building-4':
			return t.TOOL_INDUSTRIAL;
		case 'agriculture-maraichage-bio':
		case 'agriculture-maraichage-bio-d1': case 'agriculture-maraichage-bio-d2': case 'agriculture-maraichage-bio-d3':
		case 'agriculture-maraichage-bio-d4': case 'agriculture-maraichage-bio-d5':
		case 'agriculture-maraichage-conv':
		case 'agriculture-maraichage-conv-d1': case 'agriculture-maraichage-conv-d2': case 'agriculture-maraichage-conv-d3':
		case 'agriculture-maraichage-conv-d4': case 'agriculture-maraichage-conv-d5':
			return t.TOOL_COMMERCIAL;
		default:
			return t.TOOL_ROAD;
	}
}

/** Development level encoded by a direct editor tool; game mode always starts at D1. */
export function agriculturalLevelForTool(id: ToolId): number | null {
	if (id === 'agriculture') return 1;
	if (id === 'agriculture-maraichage-bio' || id === 'agriculture-maraichage-conv') return 0;
	const modern = /^agriculture-(?:mar|ele|cer|vit)-(?:bio|conv)-d([1-5])$/.exec(id);
	if (modern) return Number(modern[1]);
	const legacy = /^agriculture-maraichage-(?:bio|conv)-d([1-5])$/.exec(id);
	return legacy ? Number(legacy[1]) : null;
}

/** Exact crop type selected by a direct editor placement tool. */
export function agriculturalSpecializationForTool(id: ToolId): 'MAR' | 'ELE' | 'CER' | 'VIT' | null {
	const match = /^agriculture-(mar|ele|cer|vit)-(?:bio|conv)-d[1-5]$/.exec(id);
	if (!match) return id.startsWith('agriculture-maraichage-') ? 'MAR' : null;
	return ({ mar: 'MAR', ele: 'ELE', cer: 'CER', vit: 'VIT' } as const)[match[1] as 'mar' | 'ele' | 'cer' | 'vit'];
}

/** Production mode encoded by a direct editor placement tool; generic game placement is random. */
export function agriculturalProductionModeForTool(id: ToolId): 'BIO' | 'CONV' | null {
	const modern = /^agriculture-(?:mar|ele|cer|vit)-(bio|conv)-d[1-5]$/.exec(id);
	if (modern) return modern[1] === 'bio' ? 'BIO' : 'CONV';
	if (id === 'agriculture-maraichage-bio' || id.startsWith('agriculture-maraichage-bio-d')) return 'BIO';
	if (id === 'agriculture-maraichage-conv' || id.startsWith('agriculture-maraichage-conv-d')) return 'CONV';
	return null;
}

/** Tile footprint per tool — mirrors `gToolSize[]` in micropolis-engine `tool.cpp`. */
const TOOL_FOOTPRINT_SIZE: Partial<Record<ToolId, number>> = {
	query: 1,
	clear: 1,
	bulldoze: 1,
	wire: 1,
	road: 1,
	rail: 1,
	park: 1,
	res: 3,
	com: 3,
	ind: 3,
	police: 3,
	fire: 3,
	seaport: 4,
	coal: 4,
	stadium: 4,
	nuclear: 4,
	airport: 6,
	water: 1,
	land: 1,
	forest: 1,
	'terrain-paint': 1,
	'res-houses': 3,
	'res-building-1': 3, 'res-building-2': 3, 'res-building-3': 3, 'res-building-4': 3,
	'com-building-1': 3, 'com-building-2': 3, 'com-building-3': 3, 'com-building-4': 3, 'com-building-5': 3,
	'ind-building-1': 3, 'ind-building-2': 3, 'ind-building-3': 3, 'ind-building-4': 3,
	'agriculture': 3,
	'agriculture-maraichage-bio': 3,
	'agriculture-maraichage-bio-d1': 3, 'agriculture-maraichage-bio-d2': 3, 'agriculture-maraichage-bio-d3': 3,
	'agriculture-maraichage-bio-d4': 3, 'agriculture-maraichage-bio-d5': 3,
	'agriculture-maraichage-conv': 3,
	'agriculture-maraichage-conv-d1': 3, 'agriculture-maraichage-conv-d2': 3, 'agriculture-maraichage-conv-d3': 3,
	'agriculture-maraichage-conv-d4': 3, 'agriculture-maraichage-conv-d5': 3,
};


/** Return the centre tile ID for an engine-native developed 3×3 zone variant. */
export function resolveDirectBuildingCenterTile(module: MainModule, id: ToolId): number | null {
	const tiles = module.Tiles;
	const suffix = Number(id.slice(-1));
	if (id === 'res-houses') return tiles.FREEZ.value;
	if (id.startsWith('res-building-') && suffix >= 1 && suffix <= 4) {
		// The engine's residential plop uses 4 land-value bands × 4 density levels.
		return tiles.RZB.value + ((2 * 4 + (suffix - 1)) * 9);
	}
	if (id.startsWith('com-building-') && suffix >= 1 && suffix <= 5) {
		// Commercial variants use 4 land-value bands × 5 density levels.
		return tiles.CZB.value + ((2 * 5 + (suffix - 1)) * 9);
	}
	if (id.startsWith('ind-building-') && suffix >= 1 && suffix <= 4) {
		// Industrial variants use 2 land-value bands × 4 density levels.
		return tiles.IND1.value + ((1 * 4 + (suffix - 1)) * 9) + 4;
	}
	return null;
}

export interface ToolFootprint {
	x: number;
	y: number;
	w: number;
	h: number;
}

/**
 * Screen footprint for the active tool at the hovered tile.
 * Multi-tile buildings use engine `buildBuilding` anchor: top-left = center − (1, 1).
 */
export function toolFootprintAtCenter(centerX: number, centerY: number, id: ToolId): ToolFootprint {
	const size = TOOL_FOOTPRINT_SIZE[id] ?? (id.startsWith('agriculture-') || id.startsWith('civic-') ? 3 : 1);
	if (size <= 1) {
		return { x: centerX, y: centerY, w: 1, h: 1 };
	}
	return {
		x: centerX - 1,
		y: centerY - 1,
		w: size,
		h: size,
	};
}

export function toolCursor(id: ToolId, panning: boolean, shiftPanHeld = false): string {
	if (panning) return 'grabbing';
	if (shiftPanHeld) return 'grab';
	switch (id) {
		case 'query':
			return 'crosshair';
		case 'bulldoze':
		case 'clear':
		case 'terrain-paint':
			return 'cell';
		default:
			return 'default';
	}
}
