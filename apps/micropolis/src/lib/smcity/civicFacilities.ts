/**
 * First civic-facility catalogue for SmCity.
 *
 * Costs are initial balancing estimates in game dollars. Construction is a
 * one-off expense; annualMaintenanceCost is an annual operating expense.
 * residentsPerFacility expresses the population coverage expected from one site.
 */
export interface CivicFacilitySpec {
  id: string;
  label: string;
  constructionCost: number;
  annualMaintenanceCost: number;
  minimumPopulation: number;
  residentsPerFacility: number;
  wellbeing: number;
  priority: number;
}

export interface CivicFacilityPlacement {
  id: string;
  typeId: string;
  x: number;
  y: number;
}

export interface CivicFacilityNeed {
  typeId: string;
  label: string;
  existing: number;
  expected: number;
  missing: number;
  constructionCost: number;
  annualMaintenanceCost: number;
  message: string;
  priority: number;
}

export const civicFacilityCatalog: readonly CivicFacilitySpec[] = [
  { id: 'CIV.SCHOOL', label: 'École', constructionCost: 6000, annualMaintenanceCost: 500, minimumPopulation: 500, residentsPerFacility: 2500, wellbeing: 4, priority: 1 },
  { id: 'CIV.THIRD_PLACE', label: 'Tiers-lieu', constructionCost: 6000, annualMaintenanceCost: 400, minimumPopulation: 500, residentsPerFacility: 4000, wellbeing: 5, priority: 2 },
  { id: 'CIV.ADMIN', label: 'Administration', constructionCost: 9000, annualMaintenanceCost: 600, minimumPopulation: 1000, residentsPerFacility: 50000, wellbeing: 2, priority: 3 },
  { id: 'CIV.LIBRARY', label: 'Bibliothèque', constructionCost: 4000, annualMaintenanceCost: 350, minimumPopulation: 500, residentsPerFacility: 5000, wellbeing: 3, priority: 4 },
  { id: 'CIV.THEATRE', label: 'Salle de spectacle / théâtre', constructionCost: 12000, annualMaintenanceCost: 1000, minimumPopulation: 2000, residentsPerFacility: 10000, wellbeing: 4, priority: 5 },
  { id: 'CIV.GYM', label: 'Gymnase', constructionCost: 5000, annualMaintenanceCost: 450, minimumPopulation: 1000, residentsPerFacility: 7000, wellbeing: 3, priority: 6 },
  { id: 'CIV.CLINIC', label: 'Clinique', constructionCost: 7000, annualMaintenanceCost: 700, minimumPopulation: 1000, residentsPerFacility: 5000, wellbeing: 4, priority: 7 },
  { id: 'CIV.LYCEE', label: 'Lycée', constructionCost: 12000, annualMaintenanceCost: 1000, minimumPopulation: 2500, residentsPerFacility: 8000, wellbeing: 4, priority: 8 },
  { id: 'CIV.POOL', label: 'Piscine', constructionCost: 8000, annualMaintenanceCost: 800, minimumPopulation: 3000, residentsPerFacility: 15000, wellbeing: 3, priority: 9 },
  { id: 'CIV.MUSEUM', label: 'Musée', constructionCost: 10000, annualMaintenanceCost: 900, minimumPopulation: 3000, residentsPerFacility: 15000, wellbeing: 3, priority: 10 },
  { id: 'CIV.POLICE', label: 'Police / gendarmerie', constructionCost: 5000, annualMaintenanceCost: 500, minimumPopulation: 500, residentsPerFacility: 8000, wellbeing: 3, priority: 11 },
  { id: 'CIV.FIRE', label: 'Caserne de pompiers', constructionCost: 5000, annualMaintenanceCost: 500, minimumPopulation: 500, residentsPerFacility: 8000, wellbeing: 3, priority: 12 },
  { id: 'CIV.CHURCH', label: 'Église / lieu de culte', constructionCost: 5000, annualMaintenanceCost: 300, minimumPopulation: 1000, residentsPerFacility: 12000, wellbeing: 2, priority: 13 },
  { id: 'CIV.HOSPITAL', label: 'Hôpital', constructionCost: 18000, annualMaintenanceCost: 1800, minimumPopulation: 3000, residentsPerFacility: 25000, wellbeing: 5, priority: 14 },
  { id: 'CIV.UNIVERSITY', label: 'Université', constructionCost: 30000, annualMaintenanceCost: 2500, minimumPopulation: 10000, residentsPerFacility: 30000, wellbeing: 5, priority: 15 },
  { id: 'CIV.STADIUM', label: 'Stade', constructionCost: 25000, annualMaintenanceCost: 2500, minimumPopulation: 10000, residentsPerFacility: 50000, wellbeing: 3, priority: 16 },
  { id: 'CIV.WASTE_DROP', label: 'Déchetterie', constructionCost: 3500, annualMaintenanceCost: 300, minimumPopulation: 1000, residentsPerFacility: 10000, wellbeing: 1, priority: 17 },
  { id: 'CIV.REUSE', label: 'Ressourcerie', constructionCost: 8000, annualMaintenanceCost: 600, minimumPopulation: 3000, residentsPerFacility: 20000, wellbeing: 3, priority: 18 },
  { id: 'CIV.SORTING', label: 'Centre de tri', constructionCost: 15000, annualMaintenanceCost: 1200, minimumPopulation: 5000, residentsPerFacility: 30000, wellbeing: 2, priority: 19 },
  { id: 'CIV.LANDFILL', label: 'Décharge', constructionCost: 12000, annualMaintenanceCost: 1000, minimumPopulation: 2000, residentsPerFacility: 20000, wellbeing: 0, priority: 20 },
  { id: 'CIV.INCINERATOR', label: 'Incinérateur', constructionCost: 25000, annualMaintenanceCost: 3000, minimumPopulation: 10000, residentsPerFacility: 50000, wellbeing: 0, priority: 21 }
] as const;

/** Return the unmet civic expectations, ordered by the most pressing need. */
export function assessCivicFacilityNeeds(
  population: number,
  placements: readonly CivicFacilityPlacement[]
): CivicFacilityNeed[] {
  if (!Number.isFinite(population) || population < 0) throw new RangeError('Population must be a non-negative number');
  const counts = new Map<string, number>();
  for (const placement of placements) counts.set(placement.typeId, (counts.get(placement.typeId) ?? 0) + 1);
  return civicFacilityCatalog.flatMap((facility) => {
    if (population < facility.minimumPopulation) return [];
    const expected = Math.max(1, Math.ceil(population / facility.residentsPerFacility));
    const existing = counts.get(facility.id) ?? 0;
    const missing = Math.max(0, expected - existing);
    if (missing === 0) return [];
    return [{
      typeId: facility.id, label: facility.label, existing, expected, missing,
      constructionCost: facility.constructionCost, annualMaintenanceCost: facility.annualMaintenanceCost,
      message: missing === 1
        ? `Les habitants réclament un(e) ${facility.label.toLowerCase()} : cet équipement manque à la ville.`
        : `Les habitants réclament ${missing} équipements supplémentaires : ${facility.label.toLowerCase()}.`,
      priority: facility.priority
    }];
  }).sort((a, b) => a.priority - b.priority);
}

/** Weighted civic-service coverage, normalized to 0..1 for the residential attractiveness model. */
export function calculateCivicWellbeing(
  population: number,
  placements: readonly CivicFacilityPlacement[]
): number {
  if (!Number.isFinite(population) || population < 0) throw new RangeError('Population must be a non-negative number');
  if (population === 0) return 0;
  const counts = new Map<string, number>();
  for (const placement of placements) counts.set(placement.typeId, (counts.get(placement.typeId) ?? 0) + 1);
  let expectedWeight = 0;
  let coveredWeight = 0;
  for (const facility of civicFacilityCatalog) {
    if (population < facility.minimumPopulation || facility.wellbeing <= 0) continue;
    const expected = Math.max(1, Math.ceil(population / facility.residentsPerFacility));
    expectedWeight += expected * facility.wellbeing;
    coveredWeight += Math.min(expected, counts.get(facility.id) ?? 0) * facility.wellbeing;
  }
  return expectedWeight > 0 ? Math.max(0, Math.min(1, coveredWeight / expectedWeight)) : 0;
}

export function getCivicFacilitySpec(typeId: string): CivicFacilitySpec | undefined {
  return civicFacilityCatalog.find((facility) => facility.id === typeId);
}
