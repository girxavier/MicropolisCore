import referenceCatalog from '../../../../../content/micropolis/smcity/construction-types.json';
import { AGRICULTURAL_LIFECYCLE_RULES } from './agriculturalProfiles';

export type ScenarioPropertyValue = number | string | boolean | null;
export type ConstructionProperties = Record<string, ScenarioPropertyValue>;
export type AgriculturalDevelopmentLevel = 0 | 1 | 2 | 3 | 4 | 5;
export type AgriculturalMarketLocalShare = 0 | 25 | 50 | 75 | 100;
export type AgriculturalSpecializationId = 'MAR' | 'CER' | 'ELE' | 'VIT' | 'ARB' | 'POL' | 'HOR';

/** Annual policy allocations retained with the scenario; service effects are activated as facilities are implemented. */
export interface MunicipalBudgetPolicy {
  education: number;
  culture: number;
  leisure: number;
}

export interface MunicipalPolicy {
  housing: 'affordable' | 'balanced' | 'market';
  economy: 'local' | 'balanced' | 'export';
  climate: 'adaptation' | 'balanced' | 'growth';
  agriculture: 'agroecology' | 'balanced' | 'intensive';
  mobility: 'public' | 'balanced' | 'road';
}

export interface MonthlyPressureModifiers {
  residential: number;
  commercial: number;
  industrial: number;
  agricultural: number;
}

/** A voted budget is staged in December and only becomes active in its target year. */
export interface PendingAnnualBudget {
  effectiveYear: number;
  tax: number;
  roads: number;
  fire: number;
  police: number;
  education: number;
  culture: number;
  leisure: number;
  municipalPolicy: MunicipalPolicy;
}

export interface AgriculturalZone {
  id: string;
  x: number;
  y: number;
  level: number;
  monthsInStage: number;
  /** Null until the anonymous Zone A parcel develops into a known farm type. */
  specialization: AgriculturalSpecializationId | null;
  /** Production mode is drawn together with the specialization at first development. */
  productionMode: 'BIO' | 'CONV' | null;
  /** Normalized soil fertility carried between months; legacy parcels default to 1. */
  soilFertility?: number;
  /** Months since the current crop and production mode were assigned. */
  activityAgeMonths?: number;
  /** Last completed activity-age year at which a stage regression was applied. */
  lastStageRegressionAgeYears?: number;
  /** A crop rotation triggers gradual soil recovery until fertility reaches 1. */
  soilRecoveryActive?: boolean;
  /** Physical harvest produced during the most recent simulated month, in tonnes. */
  lastMonthlyProductionTonnes?: number;
  /** Cumulative physical production since this parcel was created. */
  cumulativeProductionTonnes?: number;
  /** Calendar month of the most recent non-zero harvest, formatted YYYY-MM. */
  lastProductionDate?: string;
}

export type AgriculturalMarketOrientations = Record<
  string,
  Partial<Record<AgriculturalDevelopmentLevel, AgriculturalMarketLocalShare>>
>;

export interface CivicFacilityPlacement {
  id: string;
  typeId: string;
  x: number;
  y: number;
}

export interface ScenarioData {
  schemaVersion: 1;
  scenarioId: string;
  updatedAt: string;
  constructionTypes: Record<string, ConstructionProperties>;
  monthlyClimateIndices: Record<string, number>;
  lockedZones: Record<string, boolean>;
  agriculturalZones: Record<string, AgriculturalZone>;
  /** Placed civic buildings, stored independently from their future atlas tile art. */
  civicFacilities?: Record<string, CivicFacilityPlacement>;
  /** Local harvest reserve carried between simulated months, in tonnes. */
  agriculturalFoodStockTonnes?: number;
  /** Local-market share by crop specialization and development stage; export is the complement. */
  agriculturalMarketOrientations?: AgriculturalMarketOrientations;
  /** Annual education, culture and leisure allocations voted by the municipal council. */
  municipalBudgetPolicy?: MunicipalBudgetPolicy;
  /** Last smoothed monthly climate/market corrections, retained across save/load. */
  monthlyPressureModifiers?: MonthlyPressureModifiers;
  /** Annual policy questionnaire; choices remain in force until the next council changes them. */
  municipalPolicy?: MunicipalPolicy;
  /** Budget approved at the previous December council, waiting for January activation. */
  pendingAnnualBudget?: PendingAnnualBudget;
}
export interface ScenarioSaveBundle {
  format: 'smcity-scenario-save';
  version: 1;
  scenario: ScenarioData;
  game: {
    cityFileName: string;
    cityName: string;
    cityYear: number;
    cityMonth: number;
  };
}

const STORAGE_PREFIX = 'smcity:scenario-data:v1:';
const commonProperties = (referenceCatalog as { commonProperties: string[] }).commonProperties;
const allowedMarketShares = new Set<number>([0, 25, 50, 75, 100]);

export function createEmptyScenarioData(scenarioId: string): ScenarioData {
  return {
    schemaVersion: 1,
    scenarioId,
    updatedAt: new Date(0).toISOString(),
    constructionTypes: {},
    monthlyClimateIndices: {},
    lockedZones: {},
    agriculturalZones: {},
    civicFacilities: {},
    agriculturalMarketOrientations: {},
    municipalBudgetPolicy: { education: 15, culture: 15, leisure: 15 },
    monthlyPressureModifiers: { residential: 0, commercial: 0, industrial: 0, agricultural: 0 },
    municipalPolicy: { housing: 'balanced', economy: 'balanced', climate: 'balanced', agriculture: 'balanced', mobility: 'balanced' }
  };
}

/** The current budget remains active until year-end; only November and December prepare the next year. */
export function isBudgetPreparationMonth(month: number): boolean {
  if (!Number.isInteger(month) || month < 0 || month > 11) throw new RangeError('Invalid calendar month');
  return month === 10 || month === 11;
}

export function scheduleAnnualBudget(data: ScenarioData, budget: PendingAnnualBudget): ScenarioData {
  const allocations = [budget.roads, budget.fire, budget.police, budget.education, budget.culture, budget.leisure];
  if (!Number.isInteger(budget.effectiveYear) || budget.effectiveYear < 2026 ||
      !Number.isInteger(budget.tax) || budget.tax < 0 || budget.tax > 20 ||
      allocations.some(value => !Number.isInteger(value) || value < 0 || value > 100)) {
    throw new RangeError('Invalid annual budget proposal');
  }
  return { ...data, updatedAt: new Date().toISOString(), pendingAnnualBudget: { ...budget, municipalPolicy: { ...budget.municipalPolicy } } };
}

/** Record a civic facility placement; its atlas artwork can be added independently later. */
export function upsertCivicFacility(data: ScenarioData, facility: CivicFacilityPlacement): ScenarioData {
  if (!facility.id.trim() || !/^CIV\\.[A-Z_]+$/.test(facility.typeId) ||
      !Number.isInteger(facility.x) || !Number.isInteger(facility.y) ||
      facility.x < 0 || facility.y < 0 || facility.x >= 120 || facility.y >= 100) {
    throw new RangeError('Invalid civic facility placement');
  }
  const id = `${facility.x},${facility.y}`;
  return {
    ...data,
    updatedAt: new Date().toISOString(),
    civicFacilities: { ...(data.civicFacilities ?? {}), [id]: { ...facility, id } }
  };
}

export function removeCivicFacility(data: ScenarioData, x: number, y: number): ScenarioData {
  const civicFacilities = { ...(data.civicFacilities ?? {}) };
  delete civicFacilities[`${x},${y}`];
  return { ...data, updatedAt: new Date().toISOString(), civicFacilities };
}

export function normalizeScenarioId(value: string): string {
  const normalized = value.trim().replace(/\\/g, '/').split('/').pop() ?? '';
  return normalized.replace(/\.(cty|mop|json)$/i, '').toLowerCase() || 'default';
}

export function recordMonthlyClimateIndex(data: ScenarioData, year: number, month: number, index: number): ScenarioData {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 0 || month > 11 || !Number.isFinite(index)) {
    throw new RangeError('Invalid monthly climate record');
  }
  const key = `${year}-${String(month + 1).padStart(2, '0')}`;
  return { ...data, updatedAt: new Date().toISOString(), monthlyClimateIndices: { ...data.monthlyClimateIndices, [key]: index } };
}

export function getAnnualClimateIndices(data: ScenarioData, year: number): number[] | null {
  const values = Array.from({ length: 12 }, (_, month) => data.monthlyClimateIndices?.[`${year}-${String(month + 1).padStart(2, '0')}`]);
  return values.every((value): value is number => typeof value === 'number') ? values : null;
}

export function updateScenarioZoneLock(data: ScenarioData, x: number, y: number, locked: boolean): ScenarioData {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) throw new RangeError('Invalid zone coordinates');
  const key = `${x},${y}`;
  const lockedZones = { ...(data.lockedZones ?? {}) };
  if (locked) lockedZones[key] = true;
  else delete lockedZones[key];
  return { ...data, updatedAt: new Date().toISOString(), lockedZones };
}

export function getScenarioZoneLock(data: ScenarioData, x: number, y: number): boolean {
  return data.lockedZones?.[`${x},${y}`] === true;
}

export function getScenarioTypeProperties(data: ScenarioData, typeId: string): ConstructionProperties {
  return { ...(data.constructionTypes[typeId] ?? {}) };
}

export function resetScenarioTypeProperties(data: ScenarioData, typeId: string): ScenarioData {
  if (!typeId.trim()) throw new Error('A construction type is required');
  const constructionTypes = { ...data.constructionTypes };
  delete constructionTypes[typeId];
  return { ...data, updatedAt: new Date().toISOString(), constructionTypes };
}

export function updateScenarioTypeProperty(
  data: ScenarioData,
  typeId: string,
  property: string,
  value: ScenarioPropertyValue
): ScenarioData {
  if (!typeId.trim()) throw new Error('A construction type is required');
  if (!commonProperties.includes(property)) throw new Error(`Unsupported construction property: ${property}`);
  if (property === 'climateIndex' && typeof value === 'number' && (!Number.isFinite(value) || value < -100 || value > 100)) {
    throw new RangeError('climateIndex must be between -100 and +100');
  }
  return {
    ...data,
    updatedAt: new Date().toISOString(),
    constructionTypes: {
      ...data.constructionTypes,
      [typeId]: { ...(data.constructionTypes[typeId] ?? {}), [property]: value }
    }
  };
}

/** Store the annual policy questionnaire choices with the city scenario. */
export function updateMunicipalPolicy(data: ScenarioData, policy: MunicipalPolicy): ScenarioData {
  const valid = (value: string, choices: readonly string[]) => choices.includes(value);
  if (!valid(policy.housing, ['affordable', 'balanced', 'market']) ||
      !valid(policy.economy, ['local', 'balanced', 'export']) ||
      !valid(policy.climate, ['adaptation', 'balanced', 'growth']) ||
      !valid(policy.agriculture, ['agroecology', 'balanced', 'intensive']) ||
      !valid(policy.mobility, ['public', 'balanced', 'road'])) {
    throw new RangeError('Invalid municipal policy choice');
  }
  return { ...data, updatedAt: new Date().toISOString(), municipalPolicy: { ...policy } };
}

/** Persist the annual policy envelopes alongside the rest of the city scenario. */
export function updateMunicipalBudgetPolicy(
  data: ScenarioData,
  policy: MunicipalBudgetPolicy
): ScenarioData {
  const values = [policy.education, policy.culture, policy.leisure];
  if (values.some(value => !Number.isFinite(value) || value < 0 || value > 100)) {
    throw new RangeError('Municipal budget policy percentages must be between 0 and 100');
  }
  return {
    ...data,
    updatedAt: new Date().toISOString(),
    municipalBudgetPolicy: { ...policy }
  };
}

/** Read the persisted local-market share for a crop type and stage. */
export function getAgriculturalMarketLocalShare(
  data: ScenarioData,
  specialization: AgriculturalSpecializationId,
  level: AgriculturalDevelopmentLevel
): AgriculturalMarketLocalShare | undefined {
  return data.agriculturalMarketOrientations?.[specialization]?.[level];
}

/**
 * Set one of the five agreed market-allocation positions.
 * Export share is derived as 100 - local share, so the two destinations always sum to 100%.
 */
export function updateAgriculturalMarketOrientation(
  data: ScenarioData,
  specialization: AgriculturalSpecializationId,
  level: AgriculturalDevelopmentLevel,
  localShare: AgriculturalMarketLocalShare
): ScenarioData {
  if (!allowedMarketShares.has(localShare)) throw new RangeError('Market share must be 0, 25, 50, 75 or 100');
  return {
    ...data,
    updatedAt: new Date().toISOString(),
    agriculturalMarketOrientations: {
      ...(data.agriculturalMarketOrientations ?? {}),
      [specialization]: {
        ...(data.agriculturalMarketOrientations?.[specialization] ?? {}),
        [level]: localShare
      }
    }
  };
}

/**
 * A newly placed game-mode parcel is deliberately anonymous: it is displayed as
 * Zone A / D0 until the food market allows its first development. No crop or
 * production method is disclosed or simulated before that transition.
 */
export function createUndeterminedAgriculturalZone(x: number, y: number): AgriculturalZone {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 1 || y < 1) {
    throw new RangeError('Invalid agricultural zone coordinates');
  }
  return {
    id: `${x},${y}`, x, y, level: 0, monthsInStage: 0,
    specialization: null, productionMode: null,
    soilFertility: 1, activityAgeMonths: 0,
    lastStageRegressionAgeYears: 0, soilRecoveryActive: false
  };
}

/**
 * Draw a crop and production mode independently and uniformly when Zone A first
 * develops. The RNG parameter makes the rule deterministic in tests.
 */
export function createRandomAgriculturalZone(
  x: number,
  y: number,
  random: () => number = Math.random
): AgriculturalZone {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 1 || y < 1) {
    throw new RangeError('Invalid agricultural zone coordinates');
  }
  const cropTypes = ['MAR', 'ELE', 'CER', 'VIT'] as const;
  const modes = ['BIO', 'CONV'] as const;
  const cropRoll = random();
  const modeRoll = random();
  if (![cropRoll, modeRoll].every(value => Number.isFinite(value) && value >= 0 && value < 1)) {
    throw new RangeError('Random source must return values in [0, 1)');
  }
  return {
    id: `${x},${y}`, x, y, level: 1, monthsInStage: 0,
    specialization: cropTypes[Math.floor(cropRoll * cropTypes.length)],
    productionMode: modes[Math.floor(modeRoll * modes.length)],
    soilFertility: 1, activityAgeMonths: 0,
    lastStageRegressionAgeYears: 0, soilRecoveryActive: false
  };
}
export function upsertAgriculturalZone(data: ScenarioData, zone: AgriculturalZone): ScenarioData {
  if (!Number.isInteger(zone.x) || !Number.isInteger(zone.y) || zone.x < 1 || zone.y < 1 ||
      !Number.isInteger(zone.level) || zone.level < 0 || zone.level > 5 ||
      !Number.isInteger(zone.monthsInStage) || zone.monthsInStage < 0 || zone.monthsInStage > 11 ||
      !((zone.specialization === null && zone.productionMode === null) ||
        ((zone.specialization === 'MAR' || zone.specialization === 'CER' || zone.specialization === 'ELE' || zone.specialization === 'VIT') &&
         (zone.productionMode === 'BIO' || zone.productionMode === 'CONV'))) ||
      (zone.level === 0 && ((zone.specialization === null) !== (zone.productionMode === null))) ||
      (zone.level > 0 && (zone.specialization === null || zone.productionMode === null)) ||
      (zone.soilFertility !== undefined && (!Number.isFinite(zone.soilFertility) || zone.soilFertility < 0 || zone.soilFertility > 1)) ||
      (zone.activityAgeMonths !== undefined && (!Number.isInteger(zone.activityAgeMonths) || zone.activityAgeMonths < 0)) ||
      (zone.lastStageRegressionAgeYears !== undefined && (!Number.isInteger(zone.lastStageRegressionAgeYears) || zone.lastStageRegressionAgeYears < 0))) {
    throw new RangeError('Invalid agricultural zone');
  }
  const id = `${zone.x},${zone.y}`;
  return { ...data, updatedAt: new Date().toISOString(), agriculturalZones: { ...(data.agriculturalZones ?? {}), [id]: { ...zone, id } } };
}

export function removeAgriculturalZone(data: ScenarioData, x: number, y: number): ScenarioData {
  const agriculturalZones = { ...(data.agriculturalZones ?? {}) };
  delete agriculturalZones[`${x},${y}`];
  return { ...data, updatedAt: new Date().toISOString(), agriculturalZones };
}

/** Advance each active farm by one simulated month; one development stage takes 12 months. */
/**
 * Change crop or production mode. The new activity gets a fresh age counter,
 * while the physical soil state is retained and starts recovering gradually.
 */
export function changeAgriculturalAssignment(
  data: ScenarioData,
  x: number,
  y: number,
  specialization: AgriculturalSpecializationId,
  productionMode: 'BIO' | 'CONV'
): ScenarioData {
  const key = `${x},${y}`;
  const zone = data.agriculturalZones?.[key];
  if (!zone) throw new Error(`No agricultural parcel at ${key}`);
  if (zone.specialization === specialization && zone.productionMode === productionMode) return data;
  return {
    ...data,
    updatedAt: new Date().toISOString(),
    agriculturalZones: {
      ...data.agriculturalZones,
      [key]: {
        ...zone,
        specialization,
        productionMode,
        level: 1,
        activityAgeMonths: 0,
        lastStageRegressionAgeYears: 0,
        monthsInStage: 0,
        lastMonthlyProductionTonnes: 0,
        soilRecoveryActive: true
      }
    }
  };
}

/**
 * Advance every farm by one simulated month.
 * Soil exhaustion starts after 10 years in conventional farming and 20 in BIO.
 * The first stage regression occurs at 20/30 years respectively, then once
 * at each yearly anniversary. A locked parcel can decline but cannot grow.
 */
export function advanceAgriculturalDevelopment(
  data: ScenarioData,
  agriculturalPressure = 1500,
  random: () => number = Math.random
): ScenarioData {
  if (!Number.isFinite(agriculturalPressure)) throw new RangeError('Agricultural pressure must be finite');
  const current = data.agriculturalZones ?? {};
  if (Object.keys(current).length === 0) return data;
  const agriculturalZones: Record<string, AgriculturalZone> = {};
  for (const [key, zone] of Object.entries(current)) {
    const activityAgeMonths = (zone.activityAgeMonths ?? 0) + 1;
    const ageYears = Math.floor(activityAgeMonths / 12);
    const locked = data.lockedZones?.[key] === true;
    const blockedSoilDelayYears = locked
      ? ({ 1: 20, 2: 15, 3: 10 } as const)[zone.level as 1 | 2 | 3] ?? 0
      : 0;
    const regressionThreshold = zone.productionMode === null
      ? Number.POSITIVE_INFINITY
      : AGRICULTURAL_LIFECYCLE_RULES.firstStageRegressionAfterYears[zone.productionMode] + blockedSoilDelayYears;
    const lastRegressionYear = zone.lastStageRegressionAgeYears ?? 0;
    const shouldRegress = zone.level > 0 && ageYears >= regressionThreshold && ageYears > lastRegressionYear &&
      (ageYears - regressionThreshold) % AGRICULTURAL_LIFECYCLE_RULES.stageRegressionIntervalYears === 0;
    const recoveringFertility = zone.soilRecoveryActive
      ? Math.min(1, (zone.soilFertility ?? 1) + AGRICULTURAL_LIFECYCLE_RULES.soilRecoveryPerMonthAfterChange)
      : zone.soilFertility;

    if (shouldRegress) {
      agriculturalZones[key] = {
        ...zone,
        activityAgeMonths,
        level: Math.max(0, zone.level - 1),
        monthsInStage: zone.level > 0 ? 0 : zone.monthsInStage,
        lastStageRegressionAgeYears: ageYears,
        soilFertility: recoveringFertility,
        soilRecoveryActive: Boolean(zone.soilRecoveryActive && (recoveringFertility ?? 1) < 1)
      };
      continue;
    }

    const elapsed = zone.monthsInStage + 1;
    // A farm only expands when the food market signals a real need for more local production.
    // The timer keeps accumulating during weak demand, so a later shortage can unlock growth.
    const canGrow = !locked && zone.level < 5 && agriculturalPressure >= 100;
    const nextLevel = canGrow && elapsed >= 12 ? zone.level + 1 : zone.level;
    const nextMonthsInStage = locked ? zone.monthsInStage : nextLevel !== zone.level ? 0 : elapsed;
    // The first successful growth of an anonymous Zone A reveals its crop and
    // BIO/conventional mode. Later stage changes keep that established identity.
    const firstAssignment = zone.level === 0 && zone.specialization === null && zone.productionMode === null && nextLevel === 1
      ? createRandomAgriculturalZone(zone.x, zone.y, random)
      : null;
    // A known farm that regrows from D0 after soil exhaustion keeps its type.
    // Mark the return year so the same anniversary cannot immediately regress it again.
    const returningKnownFarmFromD0 = zone.level === 0 && zone.specialization !== null &&
      zone.productionMode !== null && nextLevel === 1;
    agriculturalZones[key] = {
      ...zone,
      ...(firstAssignment ? {
        specialization: firstAssignment.specialization,
        productionMode: firstAssignment.productionMode
      } : {}),
      // D0 is only a reservation: the farm's biological age starts when its
      // specialization is revealed. A known farm returning from D0 keeps its age.
      activityAgeMonths: firstAssignment ? 0 : activityAgeMonths,
      level: nextLevel,
      monthsInStage: nextMonthsInStage,
      lastStageRegressionAgeYears: firstAssignment ? 0
        : returningKnownFarmFromD0 ? ageYears : zone.lastStageRegressionAgeYears,
      soilFertility: recoveringFertility,
      soilRecoveryActive: Boolean(zone.soilRecoveryActive && (recoveringFertility ?? 1) < 1)
    };
  }
  return { ...data, updatedAt: new Date().toISOString(), agriculturalZones };
}

export function serializeScenarioSave(bundle: ScenarioSaveBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function parseScenarioSave(serialized: string): ScenarioSaveBundle {
  const parsed = JSON.parse(serialized) as Partial<ScenarioSaveBundle>;
  if (parsed.format !== 'smcity-scenario-save' || parsed.version !== 1 ||
      !parsed.scenario || parsed.scenario.schemaVersion !== 1 ||
      typeof parsed.scenario.scenarioId !== 'string' ||
      !parsed.scenario.constructionTypes || typeof parsed.scenario.constructionTypes !== 'object' ||
      !parsed.game || typeof parsed.game.cityFileName !== 'string') {
    throw new Error('Invalid SmCity scenario save');
  }
  return parsed as ScenarioSaveBundle;
}

export function loadScenarioData(scenarioId: string): ScenarioData {
  if (typeof localStorage === 'undefined') return createEmptyScenarioData(scenarioId);
  const raw = localStorage.getItem(STORAGE_PREFIX + normalizeScenarioId(scenarioId));
  if (!raw) return createEmptyScenarioData(scenarioId);
  try {
    const parsed = JSON.parse(raw) as ScenarioData;
    if (parsed.schemaVersion !== 1 || !parsed.constructionTypes || typeof parsed.constructionTypes !== 'object') {
      return createEmptyScenarioData(scenarioId);
    }
    return {
      ...parsed,
      scenarioId,
      monthlyClimateIndices: parsed.monthlyClimateIndices ?? {},
      lockedZones: parsed.lockedZones ?? {},
      agriculturalZones: parsed.agriculturalZones ?? {},
      civicFacilities: parsed.civicFacilities ?? {},
      agriculturalFoodStockTonnes: Number.isFinite(parsed.agriculturalFoodStockTonnes) && (parsed.agriculturalFoodStockTonnes ?? 0) >= 0 ? parsed.agriculturalFoodStockTonnes : 0,
      agriculturalMarketOrientations: parsed.agriculturalMarketOrientations ?? {},
      municipalBudgetPolicy: parsed.municipalBudgetPolicy ?? { education: 15, culture: 15, leisure: 15 },
      monthlyPressureModifiers: parsed.monthlyPressureModifiers ?? { residential: 0, commercial: 0, industrial: 0, agricultural: 0 },
      municipalPolicy: parsed.municipalPolicy ?? { housing: 'balanced', economy: 'balanced', climate: 'balanced', agriculture: 'balanced', mobility: 'balanced' }
    };
  } catch {
    return createEmptyScenarioData(scenarioId);
  }
}

export function saveScenarioData(data: ScenarioData): void {
  if (typeof localStorage === 'undefined') throw new Error('Scenario storage is only available in a browser');
  localStorage.setItem(STORAGE_PREFIX + normalizeScenarioId(data.scenarioId), JSON.stringify(data));
}

export function exportScenarioSave(bundle: ScenarioSaveBundle): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') throw new Error('Export is only available in a browser');
  const blob = new Blob([serializeScenarioSave(bundle)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${normalizeScenarioId(bundle.scenario.scenarioId)}.smcity.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}
