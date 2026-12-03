import { describe, expect, it, vi } from 'vitest';
import { loadDatabaseIntelligenceConfig } from '../src/repositories/intelligenceConfigRepository';

describe('Database intelligence configuration', () => {
  const fallback = {
    hotspotRadiusMeters: 1800,
    hotspotMinIncidents: 4,
    alertSurgeThresholdPct: 45,
  };

  it('loads numeric settings from PostgreSQL for all intelligence consumers', async () => {
    const findMany = vi.fn().mockResolvedValue([
      { key: 'hotspot_radius_meters', value: 2400 },
      { key: 'hotspot_min_incidents', value: 6 },
      { key: 'alert_surge_threshold_pct', value: 55 },
    ]);

    const config = await loadDatabaseIntelligenceConfig({ systemSetting: { findMany } }, fallback);

    expect(findMany).toHaveBeenCalledWith({
      where: {
        key: {
          in: ['hotspot_radius_meters', 'hotspot_min_incidents', 'alert_surge_threshold_pct'],
        },
      },
      select: { key: true, value: true },
    });
    expect(config).toEqual({
      hotspotRadiusMeters: 2400,
      hotspotMinIncidents: 6,
      alertSurgeThresholdPct: 55,
    });
  });

  it('uses the existing fallback for missing or non-numeric settings', async () => {
    const findMany = vi.fn().mockResolvedValue([
      { key: 'hotspot_radius_meters', value: '2400' },
      { key: 'hotspot_min_incidents', value: 8 },
    ]);

    const config = await loadDatabaseIntelligenceConfig({ systemSetting: { findMany } }, fallback);

    expect(config).toEqual({
      hotspotRadiusMeters: 1800,
      hotspotMinIncidents: 8,
      alertSurgeThresholdPct: 45,
    });
  });
});
