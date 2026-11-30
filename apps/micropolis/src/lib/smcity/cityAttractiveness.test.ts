import { describe, expect, it } from 'vitest';
import {
  applyMonthlyCityPressureModifiers,
  calculateMonthlyCityPressureModifiers,
  calculateMonthlyClimateSuitability,
  type CityAttractivenessInputs
} from './cityAttractiveness';

const favourable: CityAttractivenessInputs = {
  climate: { minimumTemperatureC: 14, maximumTemperatureC: 24, rainfallMm: 65, sunshineHours: 190 },
  urbanWellbeing: { climateIndex: 0, severeClimateEvents: [], pollutionQuality: 0.9, natureCoverage: 0.8 },
  residential: { publicServicesQuality: 0.9, commercialServicesQuality: 0.9, taxRate: 5, employmentAvailability: 0.9 },
  commercial: { populationDemand: 0.8, accessibility: 0.9, localSupply: 0.8, importSupply: 0.8 },
  industrial: { laborAvailability: 0.8, marketAccess: 0.9, localDemand: 0.8 },
  agricultural: { affordableLandAvailability: 0.8, foodNeedPressure: 0.9, soilAndWaterQuality: 0.8 }
};

describe('monthly city attractiveness', () => {
  it('is deterministic for identical monthly market and climate inputs', () => {
    const neutral: CityAttractivenessInputs = {
      climate: { minimumTemperatureC: 14, maximumTemperatureC: 24, rainfallMm: 65, sunshineHours: 190 },
      urbanWellbeing: { climateIndex: 0, severeClimateEvents: [], pollutionQuality: 0.5, natureCoverage: 0.5 },
      residential: { publicServicesQuality: 0.5, commercialServicesQuality: 0.5, taxRate: 5, employmentAvailability: 0.5 },
      commercial: { populationDemand: 0.5, accessibility: 0.5, localSupply: 0.5, importSupply: 0.5 },
      industrial: { laborAvailability: 0.5, marketAccess: 0.5, localDemand: 0.5 },
      agricultural: { affordableLandAvailability: 0.5, foodNeedPressure: 0.5, soilAndWaterQuality: 0.5 }
    };
    expect(calculateMonthlyCityPressureModifiers(neutral)).toEqual(
      calculateMonthlyCityPressureModifiers(neutral)
    );
    expect(calculateMonthlyCityPressureModifiers(neutral)).toEqual({
      residential: expect.any(Number), commercial: expect.any(Number),
      industrial: expect.any(Number), agricultural: expect.any(Number)
    });
  });

  it('rewards strong services and a moderate tax burden', () => {
    const result = calculateMonthlyCityPressureModifiers(favourable);
    expect(result.residential).toBeGreaterThan(0);
    expect(result.commercial).toBeGreaterThan(0);
    expect(result.industrial).toBeGreaterThan(0);
    expect(result.agricultural).toBeGreaterThan(0);
  });

  it('lets excellent services compensate for a high tax rate', () => {
    const highTaxWellServed = calculateMonthlyCityPressureModifiers({
      ...favourable,
      residential: { ...favourable.residential, taxRate: 15, publicServicesQuality: 0.95, commercialServicesQuality: 0.95 }
    });
    const highTaxPoorServices = calculateMonthlyCityPressureModifiers({
      ...favourable,
      residential: { ...favourable.residential, taxRate: 15, publicServicesQuality: 0.15, commercialServicesQuality: 0.15 },
      urbanWellbeing: { climateIndex: 65, severeClimateEvents: ['heat', 'flood', 'drought'], pollutionQuality: 0.15, natureCoverage: 0.15 }
    });
    const lowTaxPoorServices = calculateMonthlyCityPressureModifiers({
      ...favourable,
      residential: { ...favourable.residential, taxRate: 5, publicServicesQuality: 0.15, commercialServicesQuality: 0.15 },
      urbanWellbeing: { climateIndex: 65, severeClimateEvents: ['heat', 'flood', 'drought'], pollutionQuality: 0.15, natureCoverage: 0.15 }
    });

    expect(highTaxWellServed.residential).toBeGreaterThan(highTaxPoorServices.residential);
    expect(highTaxWellServed.residential).toBeGreaterThan(lowTaxPoorServices.residential);
    expect(highTaxPoorServices.residential).toBeLessThan(0);
  });

  it('makes each of the three residential pillars independently measurable', () => {
    const baseline = calculateMonthlyCityPressureModifiers({
      ...favourable,
      urbanWellbeing: { climateIndex: 0, severeClimateEvents: [], pollutionQuality: 0.5, natureCoverage: 0.5 },
      residential: { publicServicesQuality: 0.5, commercialServicesQuality: 0.5, taxRate: 5, employmentAvailability: 1 }
    });
    const betterServices = calculateMonthlyCityPressureModifiers({
      ...favourable,
      urbanWellbeing: { climateIndex: 0, severeClimateEvents: [], pollutionQuality: 0.5, natureCoverage: 0.5 },
      residential: { publicServicesQuality: 1, commercialServicesQuality: 1, taxRate: 5, employmentAvailability: 1 }
    });
    const betterWellbeing = calculateMonthlyCityPressureModifiers({
      ...favourable,
      urbanWellbeing: { climateIndex: 0, severeClimateEvents: [], pollutionQuality: 1, natureCoverage: 1 },
      residential: { publicServicesQuality: 0.5, commercialServicesQuality: 0.5, taxRate: 5, employmentAvailability: 1 }
    });
    const higherTaxes = calculateMonthlyCityPressureModifiers({
      ...favourable,
      urbanWellbeing: { climateIndex: 0, severeClimateEvents: [], pollutionQuality: 0.5, natureCoverage: 0.5 },
      residential: { publicServicesQuality: 0.5, commercialServicesQuality: 0.5, taxRate: 15, employmentAvailability: 1 }
    });
    expect(betterServices.residential).toBeGreaterThan(baseline.residential);
    expect(betterWellbeing.residential).toBeGreaterThan(baseline.residential);
    expect(higherTaxes.residential).toBeLessThan(baseline.residential);
  });

  it('does not count the climate adaptation policy twice in residential wellbeing', () => {
    const moderateWeather = { ...favourable, climate: { minimumTemperatureC: 18, maximumTemperatureC: 35, rainfallMm: 65, sunshineHours: 190 } };
    const balanced = calculateMonthlyCityPressureModifiers(moderateWeather);
    const adapted = calculateMonthlyCityPressureModifiers({
      ...moderateWeather,
      policy: { housing: 'balanced', economy: 'balanced', climate: 'adaptation', agriculture: 'balanced', mobility: 'balanced' }
    });
    expect(adapted.residential).toBeGreaterThan(balanced.residential);
    expect(adapted.residential - balanced.residential).toBeLessThanOrEqual(4);
  });

  it('limits residential attraction when jobs are scarce', () => {
    const jobsAvailable = calculateMonthlyCityPressureModifiers(favourable);
    const fewJobs = calculateMonthlyCityPressureModifiers({
      ...favourable,
      residential: { ...favourable.residential, employmentAvailability: 0.05 }
    });
    expect(fewJobs.residential).toBeLessThan(jobsAvailable.residential);
  });

  it('penalizes a deteriorating urban climate and severe weather events', () => {
    const healthy = calculateMonthlyCityPressureModifiers(favourable);
    const climateDamaged = calculateMonthlyCityPressureModifiers({
      ...favourable,
      urbanWellbeing: {
        climateIndex: 65,
        severeClimateEvents: ['heat', 'flood', 'drought'],
        pollutionQuality: 0.25,
        natureCoverage: 0.15
      }
    });
    expect(climateDamaged.residential).toBeLessThan(healthy.residential);
  });

  it('rewards urban nature and clean surroundings independently of weather', () => {
    const greenCity = calculateMonthlyCityPressureModifiers(favourable);
    const pollutedConcreteCity = calculateMonthlyCityPressureModifiers({
      ...favourable,
      urbanWellbeing: { climateIndex: 0, severeClimateEvents: [], pollutionQuality: 0.1, natureCoverage: 0.05 }
    });
    expect(greenCity.residential).toBeGreaterThan(pollutedConcreteCity.residential);
  });

  it('uses a progressive tax burden rather than a linear tax penalty', () => {
    const atFive = calculateMonthlyCityPressureModifiers({
      ...favourable, residential: { ...favourable.residential, taxRate: 5 }
    });
    const atTen = calculateMonthlyCityPressureModifiers({
      ...favourable, residential: { ...favourable.residential, taxRate: 10 }
    });
    const atFifteen = calculateMonthlyCityPressureModifiers({
      ...favourable, residential: { ...favourable.residential, taxRate: 15 }
    });
    expect(atFive.residential).toBeGreaterThan(atTen.residential);
    expect(atTen.residential).toBeGreaterThan(atFifteen.residential);
  });

  it('reduces agricultural attractiveness during heat and drought', () => {
    const normal = calculateMonthlyClimateSuitability(favourable.climate);
    const harsh = calculateMonthlyClimateSuitability({
      minimumTemperatureC: 22, maximumTemperatureC: 42, rainfallMm: 0, sunshineHours: 300
    });
    expect(harsh.agricultural).toBeLessThan(normal.agricultural);
    expect(harsh.residential).toBeLessThan(normal.residential);
  });

  it('reduces transport-sensitive market attractiveness during excessive rain', () => {
    const normal = calculateMonthlyClimateSuitability(favourable.climate);
    const wet = calculateMonthlyClimateSuitability({
      minimumTemperatureC: 14, maximumTemperatureC: 24, rainfallMm: 240, sunshineHours: 100
    });
    expect(wet.commercial).toBeLessThan(normal.commercial);
    expect(wet.industrial).toBeLessThan(normal.industrial);
  });

  it('applies monthly inertia and bounds the correction', () => {
    const first = calculateMonthlyCityPressureModifiers(favourable);
    const second = calculateMonthlyCityPressureModifiers(favourable, first);
    expect(second.residential).toBeGreaterThan(first.residential);
    expect(second.residential).toBeLessThanOrEqual(220);
    expect(second.commercial).toBeLessThanOrEqual(220);
  });

  it('lets the annual political choices alter sector attractiveness', () => {
    const moderateWeather = { ...favourable, climate: { minimumTemperatureC: 18, maximumTemperatureC: 35, rainfallMm: 65, sunshineHours: 190 } };
    const balanced = calculateMonthlyCityPressureModifiers(moderateWeather);
    const policyDriven = calculateMonthlyCityPressureModifiers({
      ...moderateWeather,
      policy: {
        housing: 'affordable', economy: 'local', climate: 'adaptation',
        agriculture: 'agroecology', mobility: 'public'
      }
    });
    expect(policyDriven.residential).toBeGreaterThan(balanced.residential);
    expect(policyDriven.commercial).toBeGreaterThan(balanced.commercial);
    expect(policyDriven.industrial).toBeGreaterThan(balanced.industrial);
    expect(policyDriven.agricultural).toBeGreaterThan(balanced.agricultural);
  });

  it('adds modifiers to the native pressures without exceeding Micropolis bounds', () => {
    const values = applyMonthlyCityPressureModifiers(
      { residential: 1450, commercial: -1490, industrial: 0, agricultural: 0 },
      { residential: 220, commercial: -220, industrial: 100, agricultural: -100 }
    );
    expect(values.residentialPressure).toBe(1500);
    expect(values.commercialPressure).toBe(-1500);
    expect(values.industrialPressure).toBe(100);
    expect(values.agriculturalPressure).toBe(-100);
  });
});
