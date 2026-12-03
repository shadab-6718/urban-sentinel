import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, requirePermission } from '../middleware/auth';
import { dataStore } from '../repositories/dataStore';
import { findDatabaseIncidents } from '../repositories/incidentsRepository';
import { loadDatabaseIntelligenceConfig } from '../repositories/intelligenceConfigRepository';
import { computeTrendSummary, detectSpatialHotspots } from '../intelligence/engine';
import { fetchHyderabadWeatherContext } from '../integrations/externalServices';
import { sendSuccess } from '../utils/formatters';

const router = Router();
router.use(authenticate, requirePermission('dashboard:read'));

function filterByQuery(district?: string, days?: number, categoryId?: string) {
  const state = dataStore.getState();
  const windowDays = days && days > 0 ? days : 30;
  const cutoff = new Date(Date.now() - windowDays * 86400000);

  return state.incidents.filter((i) => {
    if (new Date(i.incidentAt) < cutoff) return false;
    if (district && district !== 'ALL') {
      const match = i.districtId === district || i.districtName?.toLowerCase() === district.toLowerCase();
      if (!match) return false;
    }
    if (categoryId && categoryId !== 'ALL' && i.categoryId !== categoryId) return false;
    return true;
  });
}

router.get('/overview', asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  const days = Number(req.query.days) || 30;
  const categoryId = req.query.categoryId as string | undefined;

  if (dataStore.prisma) {
    const now = new Date();
    const cutoff = new Date(now.getTime() - Math.max(1, days) * 86_400_000).toISOString();
    const comparisonCutoff = new Date(now.getTime() - Math.max(1, days) * 2 * 86_400_000).toISOString();
    const districtFilter = district && district !== 'ALL' ? district : undefined;
    const [filtered, trendIncidents, newsCount, warningRows, tsNewsTotal, hyderabadNewsTotal, tsClusterTotal, pendingCitizenReports, officialStatsCount] = await Promise.all([
      findDatabaseIncidents(dataStore.prisma, {
        district: districtFilter,
        category: categoryId && categoryId !== 'ALL' ? categoryId : undefined,
        from: cutoff,
      }),
      findDatabaseIncidents(dataStore.prisma, {
        district: districtFilter,
        from: comparisonCutoff,
      }),
      dataStore.prisma.newsArticle.count({ where: { isCorroborated: true } }),
      dataStore.prisma.earlyWarning.findMany({
        where: {
          status: 'ACTIVE',
          ...(districtFilter
            ? {
              OR: [
                { districtId: districtFilter },
                { district: { is: { name: { equals: districtFilter, mode: 'insensitive' } } } },
              ],
            }
            : {}),
        },
        include: { district: { select: { name: true } } },
        orderBy: { riskScore: 'desc' },
      }),
      dataStore.prisma.newsArticle.count({
        where: {
          stateCode: 'TS',
          ...(districtFilter
            ? {
              OR: [
                { districtId: districtFilter },
                { districtLabel: { equals: districtFilter, mode: 'insensitive' } },
                { district: { is: { name: { equals: districtFilter, mode: 'insensitive' } } } },
              ],
            }
            : {}),
        },
      }),
      dataStore.prisma.newsArticle.count({
        where: { stateCode: 'TS', district: { name: 'Hyderabad' } },
      }),
      dataStore.prisma.crimeEventCluster.count({
        where: {
          stateCode: 'TS',
          ...(districtFilter
            ? {
              OR: [
                { districtId: districtFilter },
                { districtLabel: { equals: districtFilter, mode: 'insensitive' } },
                { district: { is: { name: { equals: districtFilter, mode: 'insensitive' } } } },
              ],
            }
            : {}),
        },
      }),
      dataStore.prisma.citizenReport.count({
        where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
      }),
      dataStore.prisma.officialStatistic.count(),
    ]);
    const intelligenceConfig = await loadDatabaseIntelligenceConfig(
      dataStore.prisma,
      dataStore.getIntelligenceConfig()
    );
    const trend = computeTrendSummary(trendIncidents, days, now);
    const hotspots = detectSpatialHotspots(filtered, intelligenceConfig, now);
    const activeWarnings = warningRows.map((warning) => ({
      ...warning,
      districtName: warning.district.name,
      supportingIncidentIds: Array.isArray(warning.supportingIncidentIds)
        ? warning.supportingIncidentIds.filter((id): id is string => typeof id === 'string')
        : [],
      detectedAt: warning.detectedAt.toISOString(),
      updatedAt: warning.updatedAt.toISOString(),
    }));
    const weather = await fetchHyderabadWeatherContext();
    return sendSuccess(res, {
      kpis: {
        totalReported: filtered.length,
        previousPeriodDeltaPct: trend.percentageChange,
        previousPeriodDeltaCount: trend.currentCount - trend.previousCount,
        corroborated: newsCount,
        officiallyVerified: filtered.filter((incident) => incident.verificationStatus === 'VERIFIED').length,
        pendingReview: filtered.filter((incident) => incident.verificationStatus === 'PENDING' || incident.verificationStatus === 'UNDER_REVIEW').length,
        highSeverity: filtered.filter((incident) => incident.severity === 'HIGH' || incident.severity === 'CRITICAL').length,
        activeWarnings: activeWarnings.length,
        criticalWarnings: activeWarnings.filter((warning) => warning.riskLevel === 'CRITICAL').length,
        highWarnings: activeWarnings.filter((warning) => warning.riskLevel === 'HIGH').length,
        hotspotZones: hotspots.length,
        topHotspotNames: hotspots.slice(0, 2).map((hotspot) => hotspot.locality),
      },
      mediaSummary: {
        telanganaNewsCount: tsNewsTotal,
        hyderabadNewsCount: hyderabadNewsTotal,
        eventClustersCount: tsClusterTotal,
        pendingCitizenReports,
        officialStatsCount,
      },
      weatherContext: weather,
    }, { datasetLabel: 'DATABASE' });
  }

  const state = dataStore.getState();
  const filtered = filterByQuery(district, days, categoryId);
  const trend = computeTrendSummary(
    district && district !== 'ALL'
      ? state.incidents.filter((i) => i.districtId === district || i.districtName?.toLowerCase() === district.toLowerCase())
      : state.incidents,
    days
  );
  const hotspots = detectSpatialHotspots(filtered, dataStore.getIntelligenceConfig());
  const activeWarnings = state.earlyWarnings.filter(
    (w) => w.status === 'ACTIVE' && (!district || district === 'ALL' || w.districtId === district || w.districtName?.toLowerCase() === district.toLowerCase())
  );

  const weather = await fetchHyderabadWeatherContext();

  return sendSuccess(
    res,
    {
      kpis: {
        totalReported: filtered.length,
        previousPeriodDeltaPct: trend.percentageChange,
        previousPeriodDeltaCount: trend.currentCount - trend.previousCount,
        corroborated: state.newsArticles.filter((n) => n.isCorroborated).length,
        officiallyVerified: filtered.filter((i) => i.verificationStatus === 'VERIFIED').length,
        pendingReview: filtered.filter((i) => i.verificationStatus === 'PENDING' || i.verificationStatus === 'UNDER_REVIEW').length,
        highSeverity: filtered.filter((i) => i.severity === 'HIGH' || i.severity === 'CRITICAL').length,
        activeWarnings: activeWarnings.length,
        criticalWarnings: activeWarnings.filter((w) => w.riskLevel === 'CRITICAL').length,
        highWarnings: activeWarnings.filter((w) => w.riskLevel === 'HIGH').length,
        hotspotZones: hotspots.length,
        topHotspotNames: hotspots.slice(0, 2).map((h) => h.locality),
      },
      weatherContext: weather,
    },
    { datasetLabel: 'SYNTHETIC DEMONSTRATION DATA — NOT OFFICIAL CRIME STATISTICS' }
  );
}));

router.get('/crime-trends', asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  const days = Number(req.query.days) || 20;
  if (dataStore.prisma) {
    const since = new Date(Date.now() - Math.max(1, days) * 2 * 86_400_000).toISOString();
    const incidents = await findDatabaseIncidents(dataStore.prisma, {
      district: district && district !== 'ALL' ? district : undefined,
      from: since,
    });
    return sendSuccess(res, computeTrendSummary(incidents, days));
  }
  const incidents = dataStore.getState().incidents.filter((i) => {
    if (!district || district === 'ALL') return true;
    return i.districtId === district || i.districtName?.toLowerCase() === district.toLowerCase();
  });
  return sendSuccess(res, computeTrendSummary(incidents, days));
}));

router.get('/severity-distribution', asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  const days = Number(req.query.days) || 30;
  if (dataStore.prisma) {
    const since = new Date(Date.now() - Math.max(1, days) * 86_400_000).toISOString();
    const filtered = await findDatabaseIncidents(dataStore.prisma, {
      district: district && district !== 'ALL' ? district : undefined,
      from: since,
    });
    const counts = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
    filtered.forEach((incident) => { counts[incident.severity] += 1; });
    return sendSuccess(res, counts);
  }
  const filtered = filterByQuery(district, days);
  const counts = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
  filtered.forEach((i) => {
    counts[i.severity] += 1;
  });
  return sendSuccess(res, counts);
}));

router.get('/district-summary', asyncHandler(async (req, res) => {
  const days = Number(req.query.days) || 30;
  if (dataStore.prisma) {
    const since = new Date(Date.now() - Math.max(1, days) * 86_400_000).toISOString();
    const [districts, incidents] = await Promise.all([
      dataStore.prisma.district.findMany({ orderBy: { name: 'asc' } }),
      findDatabaseIncidents(dataStore.prisma, { from: since }),
    ]);
    const summary = districts.map((district) => {
      const list = incidents.filter((incident) => incident.districtId === district.id);
      return {
        districtId: district.id,
        districtName: district.name,
        code: district.code,
        count: list.length,
        verifiedCount: list.filter((incident) => incident.verificationStatus === 'VERIFIED').length,
        highSeverityCount: list.filter((incident) => incident.severity === 'HIGH' || incident.severity === 'CRITICAL').length,
      };
    }).sort((a, b) => b.count - a.count);
    return sendSuccess(res, summary);
  }
  const filtered = filterByQuery('ALL', days);
  const state = dataStore.getState();

  const summary = state.districts
    .map((d) => {
      const list = filtered.filter((i) => i.districtId === d.id);
      return {
        districtId: d.id,
        districtName: d.name,
        code: d.code,
        count: list.length,
        verifiedCount: list.filter((i) => i.verificationStatus === 'VERIFIED').length,
        highSeverityCount: list.filter((i) => i.severity === 'HIGH' || i.severity === 'CRITICAL').length,
      };
    })
    .sort((a, b) => b.count - a.count);

  return sendSuccess(res, summary);
}));

router.get('/recent-incidents', asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  const limit = Math.min(50, Number(req.query.limit) || 8);
  if (dataStore.prisma) {
    const since = new Date(Date.now() - 90 * 86_400_000).toISOString();
    const filtered = await findDatabaseIncidents(dataStore.prisma, {
      district: district && district !== 'ALL' ? district : undefined,
      from: since,
    });
    return sendSuccess(res, filtered.slice(0, limit));
  }
  const filtered = filterByQuery(district, 90).slice(0, limit);
  return sendSuccess(res, filtered);
}));

router.get('/risk-summary', asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  if (dataStore.prisma) {
    const districtFilter = district && district !== 'ALL' ? district : undefined;
    const [zones, warnings] = await Promise.all([
      dataStore.prisma.riskZone.findMany({
        where: districtFilter
          ? {
            OR: [
              { districtId: districtFilter },
              { district: { is: { name: { equals: districtFilter, mode: 'insensitive' } } } },
            ],
          }
          : {},
        include: { district: { select: { name: true } } },
        orderBy: { riskScore: 'desc' },
        take: 6,
      }),
      dataStore.prisma.earlyWarning.findMany({
        where: {
          status: 'ACTIVE',
          ...(districtFilter
            ? {
              OR: [
                { districtId: districtFilter },
                { district: { is: { name: { equals: districtFilter, mode: 'insensitive' } } } },
              ],
            }
            : {}),
        },
        include: { district: { select: { name: true } } },
        orderBy: { riskScore: 'desc' },
        take: 8,
      }),
    ]);
    return sendSuccess(res, {
      topRiskZones: zones.map((zone) => ({ ...zone, districtName: zone.district.name, calculatedAt: zone.calculatedAt.toISOString() })),
      activeWarnings: warnings.map((warning) => ({
        ...warning,
        districtName: warning.district.name,
        supportingIncidentIds: Array.isArray(warning.supportingIncidentIds)
          ? warning.supportingIncidentIds.filter((id): id is string => typeof id === 'string')
          : [],
        detectedAt: warning.detectedAt.toISOString(),
        updatedAt: warning.updatedAt.toISOString(),
      })),
    });
  }
  const state = dataStore.getState();
  const zones = state.riskZones.filter(
    (z) => !district || district === 'ALL' || z.districtId === district || z.districtName?.toLowerCase() === district.toLowerCase()
  );
  const warnings = state.earlyWarnings.filter(
    (w) => w.status === 'ACTIVE' && (!district || district === 'ALL' || w.districtId === district || w.districtName?.toLowerCase() === district.toLowerCase())
  );
  return sendSuccess(res, {
    topRiskZones: zones.slice(0, 6),
    activeWarnings: warnings.slice(0, 8),
  });
}));

export default router;
