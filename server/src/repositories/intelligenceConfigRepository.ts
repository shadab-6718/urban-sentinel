import { IntelligenceConfig } from '../intelligence/engine';

const INTELLIGENCE_CONFIG_KEYS = [
  'hotspot_radius_meters',
  'hotspot_min_incidents',
  'alert_surge_threshold_pct',
];

interface IntelligenceConfigSettingsReader {
  systemSetting: {
    findMany(args: {
      where: { key: { in: string[] } };
      select: { key: true; value: true };
    }): Promise<Array<{ key: string; value: unknown }>>;
  };
}

export async function loadDatabaseIntelligenceConfig(
  prisma: IntelligenceConfigSettingsReader,
  fallback: IntelligenceConfig
): Promise<IntelligenceConfig> {
  const settings = await prisma.systemSetting.findMany({
    where: { key: { in: INTELLIGENCE_CONFIG_KEYS } },
    select: { key: true, value: true },
  });
  const valueFor = (key: string, defaultValue: number) => {
    const value = settings.find((setting) => setting.key === key)?.value;
    return typeof value === 'number' && Number.isFinite(value) ? value : defaultValue;
  };

  return {
    hotspotRadiusMeters: valueFor('hotspot_radius_meters', fallback.hotspotRadiusMeters),
    hotspotMinIncidents: valueFor('hotspot_min_incidents', fallback.hotspotMinIncidents),
    alertSurgeThresholdPct: valueFor('alert_surge_threshold_pct', fallback.alertSurgeThresholdPct),
  };
}
