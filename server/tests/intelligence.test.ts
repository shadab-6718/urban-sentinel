import { describe, expect, it } from 'vitest';
import {
  classifyRiskLevel,
  computeRiskZones,
  computeTrendSummary,
  detectPatternsAndWarnings,
  detectSpatialHotspots,
  haversineMeters,
} from '../src/intelligence/engine';
import { generateTelanganaDemoDataset } from '../src/repositories/demoDataset';

describe('Deterministic Intelligence Engine', () => {
  const bundle = generateTelanganaDemoDataset();

  it('computes Haversine distance accurately between Gachibowli and Madhapur', () => {
    const dist = haversineMeters(17.4401, 78.3489, 17.4483, 78.3915);
    expect(dist).toBeGreaterThan(4000);
    expect(dist).toBeLessThan(5500);
  });

  it('classifies normalized risk scores into Low, Moderate, High, Critical', () => {
    expect(classifyRiskLevel(10)).toBe('LOW');
    expect(classifyRiskLevel(35)).toBe('MODERATE');
    expect(classifyRiskLevel(60)).toBe('HIGH');
    expect(classifyRiskLevel(85)).toBe('CRITICAL');
  });

  it('computes daily trend series and delta without LLM', () => {
    const trend = computeTrendSummary(bundle.incidents, 20);
    expect(trend.windowDays).toBe(20);
    expect(trend.dailySeries).toHaveLength(20);
    expect(trend.currentCount).toBeGreaterThan(0);
  });

  it('detects spatial hotspots in Telangana demonstration dataset', () => {
    const hotspots = detectSpatialHotspots(bundle.incidents, {
      hotspotRadiusMeters: 1800,
      hotspotMinIncidents: 4,
      alertSurgeThresholdPct: 45,
    });
    expect(hotspots.length).toBeGreaterThan(0);
    expect(hotspots[0].incidentCount).toBeGreaterThanOrEqual(4);
  });

  it('calculates explainable risk zones with contributing factors and 0-100 scores', () => {
    const zones = computeRiskZones(bundle.incidents, bundle.areas, bundle.districts, bundle.categories);
    expect(zones.length).toBe(bundle.areas.length);
    for (const z of zones) {
      expect(z.riskScore).toBeGreaterThanOrEqual(0);
      expect(z.riskScore).toBeLessThanOrEqual(100);
      expect(z.contributingFactors.length).toBe(4);
      expect(z.dataSource).toContain('DEMO_DATA');
    }
  });

  it('does not generate database risk zones for areas without recent incidents', () => {
    const zones = computeRiskZones(
      [],
      [bundle.areas[0]],
      bundle.districts,
      bundle.categories,
      new Date('2026-01-30T12:00:00.000Z'),
      'DATABASE'
    );

    expect(zones).toEqual([]);
  });

  it('labels database-backed risk zones with their actual data source', () => {
    const now = new Date('2026-01-30T12:00:00.000Z');
    const area = bundle.areas[0];
    const incident = {
      ...bundle.incidents[0],
      areaId: area.id,
      incidentAt: new Date(now.getTime() - 60 * 60 * 1000).toISOString(),
    };
    const zones = computeRiskZones(
      [incident],
      [area],
      bundle.districts,
      bundle.categories,
      now,
      'DATABASE'
    );

    expect(zones).toHaveLength(1);
    expect(zones[0].dataSource).toBe('DATABASE (Deterministic Heuristic Model)');
  });

  it('generates explainable early warnings with supporting incident references', () => {
    const { warnings } = detectPatternsAndWarnings(
      bundle.incidents,
      bundle.areas,
      bundle.districts,
      bundle.categories,
      { hotspotRadiusMeters: 1800, hotspotMinIncidents: 4, alertSurgeThresholdPct: 45 }
    );
    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings[0].supportingIncidentIds.length).toBeGreaterThanOrEqual(3);
    expect(warnings[0].explanation).toContain('last 7 days');
  });

  it('does not generate early warnings without supporting incidents', () => {
    const { warnings } = detectPatternsAndWarnings(
      [],
      bundle.areas,
      bundle.districts,
      bundle.categories,
      { hotspotRadiusMeters: 1800, hotspotMinIncidents: 4, alertSurgeThresholdPct: 45 },
      new Date('2026-01-30T12:00:00.000Z')
    );

    expect(warnings).toEqual([]);
  });
});
