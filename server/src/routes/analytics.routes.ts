import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, requirePermission } from '../middleware/auth';
import { dataStore } from '../repositories/dataStore';
import { findDatabaseIncidents } from '../repositories/incidentsRepository';
import { loadDatabaseIntelligenceConfig } from '../repositories/intelligenceConfigRepository';
import { computeTrendSummary, detectSpatialHotspots } from '../intelligence/engine';
import { sendSuccess } from '../utils/formatters';

const router = Router();
router.use(authenticate, requirePermission('analytics:read'));

async function getScopedIncidents(district?: string) {
  if (dataStore.prisma) {
    return findDatabaseIncidents(dataStore.prisma, {
      district: district && district !== 'ALL' ? district : undefined,
    });
  }
  const all = dataStore.getState().incidents;
  if (!district || district === 'ALL') return all;
  return all.filter((i) => i.districtId === district || i.districtName?.toLowerCase() === district.toLowerCase());
}

async function getIntelligenceConfig() {
  if (!dataStore.prisma) return dataStore.getIntelligenceConfig();
  return loadDatabaseIntelligenceConfig(dataStore.prisma, dataStore.getIntelligenceConfig());
}

router.get('/crime-trends', asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  const granularity = (req.query.granularity as string) || 'monthly';
  const incidents = await getScopedIncidents(district);

  if (granularity === 'daily') {
    return sendSuccess(res, computeTrendSummary(incidents, 30));
  }

  // Monthly 12-month trajectory
  const monthMap = new Map<string, number>();
  const now = new Date();
  for (let m = 11; m >= 0; m--) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 1));
    monthMap.set(dt.toISOString().slice(0, 7), 0);
  }
  for (const inc of incidents) {
    const key = inc.incidentAt.slice(0, 7);
    if (monthMap.has(key)) {
      monthMap.set(key, (monthMap.get(key) ?? 0) + 1);
    }
  }
  return sendSuccess(res, {
    granularity: 'monthly',
    series: Array.from(monthMap.entries()).map(([month, count]) => ({ month, count })),
  });
}));

router.get('/category-distribution', asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  const [incidents, categories] = await Promise.all([
    getScopedIncidents(district),
    dataStore.prisma
      ? dataStore.prisma.crimeCategory.findMany({ orderBy: { name: 'asc' } })
      : Promise.resolve(dataStore.getState().categories),
  ]);

  const dist = categories
    .map((cat) => {
      const list = incidents.filter((i) => i.categoryId === cat.id);
      return {
        categoryId: cat.id,
        categoryName: cat.name,
        code: cat.code,
        count: list.length,
        verifiedCount: list.filter((i) => i.verificationStatus === 'VERIFIED').length,
        highCriticalCount: list.filter((i) => i.severity === 'HIGH' || i.severity === 'CRITICAL').length,
      };
    })
    .sort((a, b) => b.count - a.count);

  return sendSuccess(res, dist);
}));

router.get('/district-comparison', asyncHandler(async (_req, res) => {
  if (dataStore.prisma) {
    const [districts, incidents] = await Promise.all([
      dataStore.prisma.district.findMany({ orderBy: { name: 'asc' } }),
      findDatabaseIncidents(dataStore.prisma, {}),
    ]);
    const rows = districts.map((district) => {
      const list = incidents.filter((incident) => incident.districtId === district.id);
      return {
        districtId: district.id,
        districtName: district.name,
        code: district.code,
        total: list.length,
        verified: list.filter((incident) => incident.verificationStatus === 'VERIFIED').length,
        pending: list.filter((incident) => incident.verificationStatus === 'PENDING' || incident.verificationStatus === 'UNDER_REVIEW').length,
        criticalOrHigh: list.filter((incident) => incident.severity === 'HIGH' || incident.severity === 'CRITICAL').length,
      };
    }).sort((a, b) => b.total - a.total);
    return sendSuccess(res, rows);
  }
  const state = dataStore.getState();
  const rows = state.districts
    .map((d) => {
      const list = state.incidents.filter((i) => i.districtId === d.id);
      return {
        districtId: d.id,
        districtName: d.name,
        code: d.code,
        total: list.length,
        verified: list.filter((i) => i.verificationStatus === 'VERIFIED').length,
        pending: list.filter((i) => i.verificationStatus === 'PENDING' || i.verificationStatus === 'UNDER_REVIEW').length,
        criticalOrHigh: list.filter((i) => i.severity === 'HIGH' || i.severity === 'CRITICAL').length,
      };
    })
    .sort((a, b) => b.total - a.total);
  return sendSuccess(res, rows);
}));

router.get('/time-analysis', asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  const incidents = await getScopedIncidents(district);

  const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, label: `${String(hour).padStart(2, '0')}:00 IST`, count: 0 }));
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayOfWeek = dayNames.map((day) => ({ day, count: 0 }));

  for (const inc of incidents) {
    const dt = new Date(inc.incidentAt);
    // Shift UTC to IST (+5:30)
    const ist = new Date(dt.getTime() + 330 * 60000);
    hourly[ist.getUTCHours()].count += 1;
    dayOfWeek[ist.getUTCDay()].count += 1;
  }

  return sendSuccess(res, { hourly, dayOfWeek });
}));

router.get('/hotspots', asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  const incidents = await getScopedIncidents(district);
  const hotspots = detectSpatialHotspots(incidents, await getIntelligenceConfig());
  return sendSuccess(res, hotspots);
}));

router.get('/seasonal-patterns', asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  const incidents = await getScopedIncidents(district);
  const seasons = {
    'Winter (Dec-Feb)': 0,
    'Summer (Mar-May)': 0,
    'Monsoon (Jun-Sep)': 0,
    'Post-Monsoon (Oct-Nov)': 0,
  };
  for (const inc of incidents) {
    const m = new Date(inc.incidentAt).getUTCMonth() + 1;
    if (m === 12 || m <= 2) seasons['Winter (Dec-Feb)'] += 1;
    else if (m >= 3 && m <= 5) seasons['Summer (Mar-May)'] += 1;
    else if (m >= 6 && m <= 9) seasons['Monsoon (Jun-Sep)'] += 1;
    else seasons['Post-Monsoon (Oct-Nov)'] += 1;
  }
  return sendSuccess(
    res,
    Object.entries(seasons).map(([season, count]) => ({ season, count }))
  );
}));

router.get('/crime-growth', asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  const [incidents, categories] = await Promise.all([
    getScopedIncidents(district),
    dataStore.prisma
      ? dataStore.prisma.crimeCategory.findMany({ orderBy: { name: 'asc' } })
      : Promise.resolve(dataStore.getState().categories),
  ]);
  const now = Date.now();
  const cutoff30 = now - 30 * 86400000;
  const cutoff60 = now - 60 * 86400000;

  const byCategory = categories.map((cat) => {
    const cur = incidents.filter((i) => i.categoryId === cat.id && new Date(i.incidentAt).getTime() >= cutoff30).length;
    const prev = incidents.filter((i) => i.categoryId === cat.id && new Date(i.incidentAt).getTime() >= cutoff60 && new Date(i.incidentAt).getTime() < cutoff30).length;
    const growthPct = prev === 0 ? (cur > 0 ? 100 : 0) : Number((((cur - prev) / prev) * 100).toFixed(1));
    return { categoryId: cat.id, categoryName: cat.name, current30d: cur, previous30d: prev, growthPct };
  });

  return sendSuccess(res, byCategory.sort((a, b) => b.growthPct - a.growthPct));
}));

router.get('/media-intelligence', asyncHandler(async (req, res) => {
  const district = typeof req.query.district === 'string' ? req.query.district.trim() : '';
  if (!dataStore.prisma) {
    return sendSuccess(res, {
      dataClassification: 'UNVERIFIED_MEDIA_REPORTS',
      totalArticles: 0,
      totalEventClusters: 0,
      monthlySeries: [],
      byCategory: [],
      byDistrict: [],
      byPublisher: [],
      byGeoScope: [],
    });
  }

  const districtFilter = district && district !== 'ALL' ? district : undefined;
  const newsWhere = {
    stateCode: 'TS',
    ...(districtFilter
      ? {
        OR: [
          { districtId: districtFilter },
          { districtLabel: { equals: districtFilter, mode: 'insensitive' as const } },
          { district: { is: { name: { equals: districtFilter, mode: 'insensitive' as const } } } },
        ],
      }
      : {}),
  };
  const clusterWhere = {
    stateCode: 'TS',
    ...(districtFilter
      ? {
        OR: [
          { districtId: districtFilter },
          { districtLabel: { equals: districtFilter, mode: 'insensitive' as const } },
          { district: { is: { name: { equals: districtFilter, mode: 'insensitive' as const } } } },
        ],
      }
      : {}),
  };

  const [articles, clusterCount] = await Promise.all([
    dataStore.prisma.newsArticle.findMany({
      where: newsWhere,
      select: {
        publishedAt: true,
        sourceName: true,
        geoScope: true,
        categoryLabel: true,
        category: { select: { name: true } },
        districtLabel: true,
        district: { select: { name: true } },
      },
    }),
    dataStore.prisma.crimeEventCluster.count({ where: clusterWhere }),
  ]);

  const monthMap = new Map<string, number>();
  const categoryMap = new Map<string, number>();
  const districtMap = new Map<string, number>();
  const publisherMap = new Map<string, number>();
  const geoScopeMap = new Map<string, number>();

  for (const a of articles) {
    const monthKey = a.publishedAt.toISOString().slice(0, 7);
    monthMap.set(monthKey, (monthMap.get(monthKey) ?? 0) + 1);

    const cat = a.category?.name ?? a.categoryLabel ?? 'Uncategorized';
    categoryMap.set(cat, (categoryMap.get(cat) ?? 0) + 1);

    const dist = a.district?.name ?? (a.geoScope === 'HYDERABAD_METRO' ? 'Cyberabad Metro' : 'Telangana (District Unresolved)');
    districtMap.set(dist, (districtMap.get(dist) ?? 0) + 1);

    publisherMap.set(a.sourceName, (publisherMap.get(a.sourceName) ?? 0) + 1);

    const scope = a.geoScope ?? 'TELANGANA_UNRESOLVED';
    geoScopeMap.set(scope, (geoScopeMap.get(scope) ?? 0) + 1);
  }

  return sendSuccess(res, {
    dataClassification: 'UNVERIFIED_MEDIA_REPORTS',
    disclaimer: 'Aggregated from published Telangana crime news reports (UNVERIFIED_REPORT). Not police-verified incident counts.',
    totalArticles: articles.length,
    totalEventClusters: clusterCount,
    monthlySeries: Array.from(monthMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, count]) => ({ month, count })),
    byCategory: Array.from(categoryMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    byDistrict: Array.from(districtMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    byPublisher: Array.from(publisherMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    byGeoScope: Array.from(geoScopeMap.entries())
      .map(([scope, count]) => ({ scope, count }))
      .sort((a, b) => b.count - a.count),
  });
}));

router.get('/narcotics-trends', (_req, res) => {
  return sendSuccess(res, {
    sourceUrl: 'https://www.newkerala.com/news/a/crime-rate-telangana-up-715-pc-narcotics-cases-886.htm',
    sourceDate: '28-08-2026',
    originalAttribution: 'IANS',
    reportingPeriod: '2023–24 vs 2025–26',
    dataClassification: 'PUBLISHED_HISTORICAL_STATISTICS',
    verificationState: 'SUBJECT_TO_SOURCE_VERIFICATION',
    disclaimer:
      'Published historical narcotics statistics (2023–24 to 2025–26). Separate from live/demonstration incident feeds.',
    highlights: [
      {
        jurisdiction: 'Cyberabad Commissionerate',
        cases2023_24: 266,
        cases2025_26: 508,
        percentageIncrease: 90.98,
      },
      {
        jurisdiction: 'Warangal Commissionerate',
        cases2023_24: null,
        cases2025_26: null,
        percentageIncrease: 142.31,
      },
      {
        jurisdiction: 'Telangana State (Total)',
        cases2023_24: 2026,
        cases2025_26: 2960,
        percentageIncrease: 46.1,
      },
    ],
  });
});

export default router;
