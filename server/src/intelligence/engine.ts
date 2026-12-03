import {
  AreaRecord,
  CrimeCategoryRecord,
  DistrictRecord,
  EarlyWarningRecord,
  IncidentRecord,
  RiskLevel,
  RiskZoneRecord,
} from '../types';

export interface IntelligenceConfig {
  hotspotRadiusMeters: number;
  hotspotMinIncidents: number;
  alertSurgeThresholdPct: number;
}

export type RiskZoneSource = 'DATABASE' | 'DEMO_DATA';

const SEVERITY_WEIGHT: Record<string, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3.5,
  CRITICAL: 5,
};

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function classifyRiskLevel(score: number): RiskLevel {
  if (score >= 75) return 'CRITICAL';
  if (score >= 50) return 'HIGH';
  if (score >= 25) return 'MODERATE';
  return 'LOW';
}

export function computeTrendSummary(incidents: IncidentRecord[], days = 30, now = new Date()) {
  const msDay = 86400000;
  const currentStart = new Date(now.getTime() - days * msDay);
  const prevStart = new Date(now.getTime() - days * 2 * msDay);

  const current = incidents.filter((i) => new Date(i.incidentAt) >= currentStart);
  const previous = incidents.filter(
    (i) => new Date(i.incidentAt) >= prevStart && new Date(i.incidentAt) < currentStart
  );

  const pctChange =
    previous.length === 0
      ? current.length > 0
        ? 100
        : 0
      : Number((((current.length - previous.length) / previous.length) * 100).toFixed(1));

  // Daily series
  const dailyMap = new Map<string, number>();
  for (let d = days - 1; d >= 0; d--) {
    const dt = new Date(now.getTime() - d * msDay);
    const key = dt.toISOString().slice(0, 10);
    dailyMap.set(key, 0);
  }
  for (const inc of current) {
    const key = inc.incidentAt.slice(0, 10);
    if (dailyMap.has(key)) {
      dailyMap.set(key, (dailyMap.get(key) ?? 0) + 1);
    }
  }

  return {
    windowDays: days,
    currentCount: current.length,
    previousCount: previous.length,
    percentageChange: pctChange,
    dailySeries: Array.from(dailyMap.entries()).map(([date, count]) => ({ date, count })),
  };
}

export function detectSpatialHotspots(
  incidents: IncidentRecord[],
  config: IntelligenceConfig,
  now = new Date()
) {
  const recentCutoff = new Date(now.getTime() - 30 * 86400000);
  const recent = incidents.filter((i) => new Date(i.incidentAt) >= recentCutoff && i.verificationStatus !== 'REJECTED');

  const visited = new Set<string>();
  const clusters: Array<{
    centerLat: number;
    centerLng: number;
    locality: string;
    districtId: string;
    districtName: string;
    incidentCount: number;
    severityScore: number;
    topCategory: string;
    incidentIds: string[];
    intensity: 'EMERGING' | 'HIGH_DENSITY' | 'CRITICAL_CLUSTER';
  }> = [];

  for (const inc of recent) {
    if (visited.has(inc.id)) continue;
    const neighbors = recent.filter(
      (other) => haversineMeters(inc.latitude, inc.longitude, other.latitude, other.longitude) <= config.hotspotRadiusMeters
    );
    if (neighbors.length < config.hotspotMinIncidents) continue;

    neighbors.forEach((n) => visited.add(n.id));
    const centerLat = Number((neighbors.reduce((s, n) => s + n.latitude, 0) / neighbors.length).toFixed(5));
    const centerLng = Number((neighbors.reduce((s, n) => s + n.longitude, 0) / neighbors.length).toFixed(5));
    const severityScore = Number(
      neighbors.reduce((s, n) => s + (SEVERITY_WEIGHT[n.severity] ?? 1), 0).toFixed(1)
    );

    const catCounts = new Map<string, number>();
    neighbors.forEach((n) => catCounts.set(n.categoryName ?? n.categoryId, (catCounts.get(n.categoryName ?? n.categoryId) ?? 0) + 1));
    const topCategory = [...catCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Mixed';

    clusters.push({
      centerLat,
      centerLng,
      locality: inc.locality,
      districtId: inc.districtId,
      districtName: inc.districtName ?? inc.districtId,
      incidentCount: neighbors.length,
      severityScore,
      topCategory,
      incidentIds: neighbors.map((n) => n.id),
      intensity: neighbors.length >= 9 ? 'CRITICAL_CLUSTER' : neighbors.length >= 6 ? 'HIGH_DENSITY' : 'EMERGING',
    });
  }

  return clusters.sort((a, b) => b.severityScore - a.severityScore);
}

export function computeRiskZones(
  incidents: IncidentRecord[],
  areas: AreaRecord[],
  districts: DistrictRecord[],
  categories: CrimeCategoryRecord[],
  now = new Date(),
  source: RiskZoneSource = 'DEMO_DATA'
): RiskZoneRecord[] {
  const cutoff7 = new Date(now.getTime() - 7 * 86400000);
  const cutoff30 = new Date(now.getTime() - 30 * 86400000);
  const cutoff90 = new Date(now.getTime() - 90 * 86400000);

  return areas
    .flatMap((area) => {
      const dist = districts.find((d) => d.id === area.districtId);
      const areaIncidents = incidents.filter(
        (i) =>
          (i.areaId === area.id || haversineMeters(i.latitude, i.longitude, area.latitude, area.longitude) <= 2200) &&
          i.verificationStatus !== 'REJECTED'
      );

      const last7 = areaIncidents.filter((i) => new Date(i.incidentAt) >= cutoff7);
      const last30 = areaIncidents.filter((i) => new Date(i.incidentAt) >= cutoff30);
      const last90 = areaIncidents.filter((i) => new Date(i.incidentAt) >= cutoff90);
      if (source === 'DATABASE' && last90.length === 0) return [];

      const avgWeekly90 = last90.length / 12.85;
      const surgeRatio = avgWeekly90 > 0 ? last7.length / avgWeekly90 : last7.length > 0 ? 2 : 0;

      const freqComponent = Math.min(35, last30.length * 3.2);
      const recencyComponent = Math.min(30, last7.length * 3.5);
      const severitySum = last30.reduce((s, i) => {
        const catWeight = categories.find((c) => c.id === i.categoryId)?.defaultSeverityWeight ?? 1;
        return s + (SEVERITY_WEIGHT[i.severity] ?? 1) * catWeight;
      }, 0);
      const severityComponent = Math.min(25, severitySum * 0.7);
      const surgeComponent = Math.min(10, Math.max(0, (surgeRatio - 1) * 5));

      const rawScore = freqComponent + recencyComponent + severityComponent + surgeComponent;
      const riskScore = Number(Math.min(100, Math.max(0, rawScore)).toFixed(1));
      const verifiedCount = last30.filter((i) => i.verificationStatus === 'VERIFIED').length;
      const confidence = Number(
        Math.min(0.95, 0.45 + (last30.length > 0 ? (verifiedCount / last30.length) * 0.35 : 0) + Math.min(0.15, last90.length * 0.01)).toFixed(2)
      );

      return [{
        id: `rz-${area.id}`,
        name: `${area.name} Zone`,
        districtId: area.districtId,
        districtName: dist?.name ?? area.districtId,
        areaId: area.id,
        centerLat: area.latitude,
        centerLng: area.longitude,
        radiusMeters: 1800,
        riskScore,
        riskLevel: classifyRiskLevel(riskScore),
        contributingFactors: [
          { factor: '30-Day Incident Frequency', weight: Number(freqComponent.toFixed(1)), detail: `${last30.length} incidents in 30 days` },
          { factor: '7-Day Recent Activity', weight: Number(recencyComponent.toFixed(1)), detail: `${last7.length} incidents in last 7 days` },
          { factor: 'Severity & Category Weight', weight: Number(severityComponent.toFixed(1)), detail: `Weighted severity index ${severitySum.toFixed(1)}` },
          { factor: 'Surge vs 90-Day Baseline', weight: Number(surgeComponent.toFixed(1)), detail: `${surgeRatio.toFixed(2)}x weekly baseline` },
        ],
        confidence,
        dataSource: `${source} (Deterministic Heuristic Model)`,
        calculatedAt: now.toISOString(),
      }];
    })
    .sort((a, b) => b.riskScore - a.riskScore);
}

export function detectPatternsAndWarnings(
  incidents: IncidentRecord[],
  areas: AreaRecord[],
  districts: DistrictRecord[],
  categories: CrimeCategoryRecord[],
  config: IntelligenceConfig,
  now = new Date()
): { warnings: EarlyWarningRecord[]; patterns: Array<{ id: string; title: string; district: string; category: string; timeWindow: string; count: number; changePct: number; description: string }> } {
  const cutoff7 = new Date(now.getTime() - 7 * 86400000);
  const cutoff90 = new Date(now.getTime() - 90 * 86400000);
  const warnings: EarlyWarningRecord[] = [];
  const patterns: Array<{ id: string; title: string; district: string; category: string; timeWindow: string; count: number; changePct: number; description: string }> = [];

  let warnIdx = 1;
  for (const area of areas) {
    const dist = districts.find((d) => d.id === area.districtId);
    for (const cat of categories) {
      const matching = incidents.filter(
        (i) => i.areaId === area.id && i.categoryId === cat.id && i.verificationStatus !== 'REJECTED'
      );
      const recent7 = matching.filter((i) => new Date(i.incidentAt) >= cutoff7);
      const last90 = matching.filter((i) => new Date(i.incidentAt) >= cutoff90);
      const weeklyBaseline = Math.max(0.5, last90.length / 12.85);
      const pctChange = Number((((recent7.length - weeklyBaseline) / weeklyBaseline) * 100).toFixed(1));

      if (recent7.length >= 3 && pctChange >= config.alertSurgeThresholdPct) {
        const riskScore = Number(Math.min(98, 45 + recent7.length * 5 + Math.min(25, pctChange * 0.15)).toFixed(1));
        const riskLevel = classifyRiskLevel(riskScore);
        const alertCode = `EWS-TS-${String(warnIdx).padStart(3, '0')}`;
        warnIdx += 1;

        warnings.push({
          id: `warn-${area.id}-${cat.id}`,
          alertCode,
          title: `${cat.name} Surge · ${area.name}, ${dist?.name ?? ''}`.trim(),
          location: `${area.name}, ${dist?.name ?? 'Telangana'}`,
          districtId: area.districtId,
          districtName: dist?.name ?? area.districtId,
          categoryId: cat.id,
          categoryName: cat.name,
          riskScore,
          riskLevel,
          status: 'ACTIVE',
          explanation: `Multiple ${cat.name.toLowerCase()} reports (${recent7.length} incidents) have been recorded in the ${area.name} area within the last 7 days, representing a +${pctChange}% increase over the 90-day weekly baseline (${weeklyBaseline.toFixed(1)}).`,
          recommendedAction: `Dispatch verification officer review for ${recent7.filter((r) => r.verificationStatus !== 'VERIFIED').length} pending reports and schedule patrol visibility assessment in ${area.name}.`,
          supportingIncidentIds: recent7.map((r) => r.id),
          baselineCount: Number(weeklyBaseline.toFixed(1)),
          currentCount: recent7.length,
          percentageChange: pctChange,
          confidence: Number(Math.min(0.92, 0.58 + recent7.length * 0.04).toFixed(2)),
          isDemo: true,
          detectedAt: now.toISOString(),
          updatedAt: now.toISOString(),
        });

        patterns.push({
          id: `pat-${area.id}-${cat.id}`,
          title: `Recurring ${cat.name} cluster in ${area.name}`,
          district: dist?.name ?? area.districtId,
          category: cat.name,
          timeWindow: 'Last 7 Days vs 90d Baseline',
          count: recent7.length,
          changePct: pctChange,
          description: `${recent7.length} ${cat.name.toLowerCase()} incidents clustered within ~1.8km of ${area.name}.`,
        });
      }
    }
  }

  warnings.sort((a, b) => b.riskScore - a.riskScore);
  return { warnings, patterns };
}
