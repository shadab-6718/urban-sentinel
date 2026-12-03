import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { dataStore } from '../repositories/dataStore';
import {
  newsArticleLabels,
  officialStatisticLabels,
  toNewsArticleRecord,
  toOfficialStatisticRecord,
} from '../repositories/databaseRecords';
import { fetchHyderabadWeatherContext } from '../integrations/externalServices';
import { generalizeCoordinate, sendError, sendSuccess } from '../utils/formatters';

const router = Router();

const VERIFIED_SAFETY_RESOURCES = {
  emergencyHelplines: [
    {
      name: 'National Emergency Response (ERSS)',
      number: '112',
      description: 'Unified 24x7 emergency helpline across Telangana & India for police, fire, and medical assistance.',
      category: 'EMERGENCY',
      verifiedSource: 'Ministry of Home Affairs / Telangana Police',
    },
    {
      name: 'Telangana Police Control Room',
      number: '100',
      description: 'Direct police emergency dispatch across Hyderabad, Cyberabad, Rachakonda, and Telangana districts.',
      category: 'POLICE',
      verifiedSource: 'Telangana State Police',
    },
    {
      name: 'National Cybercrime Helpline',
      number: '1930',
      description: 'Report UPI, banking, impersonation, or online financial fraud immediately to freeze fraudulent transfers.',
      category: 'CYBERCRIME',
      url: 'https://cybercrime.gov.in',
      verifiedSource: 'I4C / Ministry of Home Affairs',
    },
    {
      name: 'Women Helpline / Telangana SHE Teams',
      number: '181',
      description: '24x7 support for women safety, harassment, stalking, and domestic violence assistance.',
      category: 'WOMEN_SAFETY',
      verifiedSource: 'Women Development & Child Welfare Dept / Telangana Police',
    },
    {
      name: 'Childline India Helpline',
      number: '1098',
      description: '24x7 emergency outreach service for children in distress or needing protection.',
      category: 'CHILD_PROTECTION',
      verifiedSource: 'Ministry of Women & Child Development',
    },
    {
      name: 'Emergency Medical / Ambulance (EMRI)',
      number: '108',
      description: 'Free 24x7 emergency ambulance and trauma care across Telangana.',
      category: 'MEDICAL',
      verifiedSource: 'Telangana Health & Family Welfare',
    },
    {
      name: 'Fire & Rescue Services',
      number: '101',
      description: 'Telangana State Disaster Response and Fire Services emergency dispatch.',
      category: 'FIRE',
      verifiedSource: 'Telangana Fire & Emergency Services',
    },
  ],
  officialPortals: [
    {
      name: 'Telangana State Police Portal',
      url: 'https://tspolice.gov.in',
      description: 'Official Telangana Police citizen services, FIR verification, and commissionerates directory.',
    },
    {
      name: 'Hyderabad City Police',
      url: 'https://hyderabadpolice.gov.in',
      description: 'Hyderabad Commissionerate public advisories, traffic updates, and safety initiatives.',
    },
    {
      name: 'National Cyber Crime Reporting Portal',
      url: 'https://cybercrime.gov.in',
      description: 'Official Government of India portal to file online cybercrime and financial fraud complaints.',
    },
    {
      name: 'Telangana Cyber Security Bureau (TGCSB)',
      url: 'https://cybersecurity.telangana.gov.in',
      description: 'Telangana cyber fraud advisories, digital arrest scam alerts, and citizen awareness.',
    },
  ],
  safetyGuidelines: [
    {
      title: 'Digital Arrest & Financial Fraud Prevention',
      points: [
        'Police, CBI, ED, or courts never conduct video-call "digital arrests" or demand transfers to "verification accounts".',
        'Call 1930 within the "golden hour" and file a report at cybercrime.gov.in if money is debited fraudulently.',
        'Never share OTPs, UPI PINs, or remote screen-sharing access (AnyDesk/TeamViewer) with unknown callers.',
      ],
    },
    {
      title: 'Urban Street & Transit Safety',
      points: [
        'Use the T-Safe / Hawk Eye mobile features or share live trip details with trusted family during late-night travel.',
        'Avoid displaying high-value jewelry or using phones carelessly near traffic junctions prone to snatching.',
        'Report suspicious activity or abandoned bags immediately to 112 or 100.',
      ],
    },
    {
      title: 'Responsible Incident Reporting',
      points: [
        'For active life-threatening emergencies, always dial 112 or 100 first rather than waiting for online portal review.',
        'Citizen reports submitted on Urban Sentinel undergo officer review before inclusion in verified crime records.',
      ],
    },
  ],
};

router.get('/safety-resources', (_req, res) => {
  return sendSuccess(res, VERIFIED_SAFETY_RESOURCES);
});

router.get('/options', asyncHandler(async (_req, res) => {
  if (dataStore.prisma) {
    const [districts, categories] = await Promise.all([
      dataStore.prisma.district.findMany({
        select: { id: true, name: true, code: true, headquarters: true, centerLat: true, centerLng: true },
        orderBy: { name: 'asc' },
      }),
      dataStore.prisma.crimeCategory.findMany({
        where: { isActive: true },
        select: { id: true, name: true, code: true, description: true, isSensitive: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    return sendSuccess(res, { districts, categories });
  }
  const state = dataStore.getState();
  return sendSuccess(res, {
    districts: state.districts.map(({ id, name, code, headquarters, centerLat, centerLng }) => ({
      id,
      name,
      code,
      headquarters,
      centerLat,
      centerLng,
    })),
    categories: state.categories,
  });
}));

router.get('/overview', asyncHandler(async (req, res) => {
  const district = typeof req.query.district === 'string' ? req.query.district.trim() : 'ALL';

  if (dataStore.prisma) {
    const districtFilter = district && district !== 'ALL' ? district : undefined;
    const newsWhere: Prisma.NewsArticleWhereInput = {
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
    };
    const clusterWhere: Prisma.CrimeEventClusterWhereInput = {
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
    };

    const [
      districtsCount,
      verifiedIncidentsCount,
      newsCount,
      hyderabadNewsCount,
      eventClusterCount,
      recentNews,
      officialStats,
      activeWarnings,
      latestBatch,
      tsNewsForBreakdown,
    ] = await Promise.all([
      dataStore.prisma.district.count(),
      dataStore.prisma.incident.count({
        where: {
          verificationStatus: 'VERIFIED',
          isDemo: false,
          ...(districtFilter
            ? {
              OR: [
                { districtId: districtFilter },
                { district: { is: { name: { equals: districtFilter, mode: 'insensitive' } } } },
              ],
            }
            : {}),
        },
      }),
      dataStore.prisma.newsArticle.count({ where: newsWhere }),
      dataStore.prisma.newsArticle.count({
        where: { stateCode: 'TS', district: { name: 'Hyderabad' } },
      }),
      dataStore.prisma.crimeEventCluster.count({ where: clusterWhere }),
      dataStore.prisma.newsArticle.findMany({
        where: newsWhere,
        include: newsArticleLabels,
        orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
        take: 6,
      }),
      dataStore.prisma.officialStatistic.findMany({
        include: officialStatisticLabels,
        orderBy: [{ publicationYear: 'desc' }, { jurisdictionLabel: 'asc' }],
      }),
      dataStore.prisma.earlyWarning.findMany({
        where: { status: 'ACTIVE', isDemo: false },
        include: { district: { select: { name: true } }, category: { select: { name: true } } },
        orderBy: { riskScore: 'desc' },
        take: 6,
      }),
      dataStore.prisma.dataImportBatch.findFirst({
        orderBy: { createdAt: 'desc' },
        include: {
          files: {
            select: {
              fileName: true,
              datasetKind: true,
              publisher: true,
              geographicalCoverage: true,
              yearDateCoverage: true,
              rowCount: true,
            },
          },
        },
      }),
      dataStore.prisma.newsArticle.findMany({
        where: newsWhere,
        select: {
          categoryLabel: true,
          category: { select: { name: true } },
          districtLabel: true,
          district: { select: { name: true } },
          geoScope: true,
        },
      }),
    ]);

    const categoryMap = new Map<string, number>();
    const districtMap = new Map<string, number>();
    for (const item of tsNewsForBreakdown) {
      const cat = item.category?.name ?? item.categoryLabel ?? 'Other';
      categoryMap.set(cat, (categoryMap.get(cat) ?? 0) + 1);
      const dist = item.district?.name ?? (item.geoScope === 'HYDERABAD_METRO' ? 'Cyberabad Metro' : 'Telangana (District Unresolved)');
      districtMap.set(dist, (districtMap.get(dist) ?? 0) + 1);
    }

    const weatherContext = await fetchHyderabadWeatherContext();

    return sendSuccess(res, {
      datasetLabel: 'DATABASE',
      districtsConfigured: districtsCount,
      metrics: {
        verifiedIncidentsCount,
        telanganaNewsArticlesCount: newsCount,
        hyderabadNewsArticlesCount: hyderabadNewsCount,
        telanganaEventClustersCount: eventClusterCount,
        officialStatisticsCount: officialStats.length,
        activePublicAlertsCount: activeWarnings.length,
      },
      officialStatistics: officialStats.map(toOfficialStatisticRecord),
      recentNews: recentNews.map(toNewsArticleRecord),
      topNewsCategories: Array.from(categoryMap.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      districtNewsDistribution: Array.from(districtMap.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      activeAlerts: activeWarnings.map((w) => ({
        id: w.id,
        alertCode: w.alertCode,
        title: w.title,
        location: w.location,
        districtName: w.district.name,
        categoryName: w.category?.name ?? null,
        riskLevel: w.riskLevel,
        riskScore: w.riskScore,
        explanation: w.explanation,
        detectedAt: w.detectedAt.toISOString(),
      })),
      weatherContext,
      provenance: latestBatch
        ? {
          batchId: latestBatch.id,
          importedAt: latestBatch.finishedAt?.toISOString() ?? latestBatch.createdAt.toISOString(),
          files: latestBatch.files,
        }
        : null,
      sourceNotices: {
        officialStatistics: 'NCRB state-level (Telangana Violent Crimes & Murder 2020–2022) and city-level (Hyderabad Cognizable Crimes 2022–2024) aggregates. State totals are never presented as Hyderabad city figures.',
        mediaIntelligence: 'News articles and clustered events reflect published media reports (UNVERIFIED_REPORT), not police-verified incidents.',
        verifiedIncidents: 'Verified incident counts reflect only confirmed non-demo incident records.',
      },
    });
  }

  const state = dataStore.getState();
  const weatherContext = await fetchHyderabadWeatherContext();
  return sendSuccess(res, {
    datasetLabel: 'DEMO_DATA',
    districtsConfigured: state.districts.length,
    metrics: {
      verifiedIncidentsCount: state.incidents.filter((i) => i.verificationStatus === 'VERIFIED').length,
      telanganaNewsArticlesCount: state.newsArticles.length,
      hyderabadNewsArticlesCount: state.newsArticles.filter((n) => n.districtName === 'Hyderabad').length,
      telanganaEventClustersCount: 0,
      officialStatisticsCount: state.officialStatistics.length,
      activePublicAlertsCount: state.earlyWarnings.filter((w) => w.status === 'ACTIVE').length,
    },
    officialStatistics: state.officialStatistics.slice(0, 10),
    recentNews: state.newsArticles.slice(0, 6),
    topNewsCategories: [],
    districtNewsDistribution: [],
    activeAlerts: state.earlyWarnings.filter((w) => w.status === 'ACTIVE').slice(0, 5),
    weatherContext,
    provenance: null,
  });
}));

router.get('/map', asyncHandler(async (req, res) => {
  const district = typeof req.query.district === 'string' ? req.query.district.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const from = typeof req.query.from === 'string' ? req.query.from.trim() : '';
  const to = typeof req.query.to === 'string' ? req.query.to.trim() : '';

  if (dataStore.prisma) {
    const incidentFilters: Prisma.IncidentWhereInput[] = [
      { verificationStatus: 'VERIFIED' },
      { isDemo: false },
    ];
    if (district && district !== 'ALL') {
      incidentFilters.push({
        OR: [
          { districtId: district },
          { district: { is: { name: { equals: district, mode: 'insensitive' } } } },
        ],
      });
    }
    if (category && category !== 'ALL') {
      incidentFilters.push({
        OR: [
          { categoryId: category },
          { category: { is: { name: { equals: category, mode: 'insensitive' } } } },
        ],
      });
    }
    const incidentAt: { gte?: Date; lte?: Date } = {};
    if (from && !Number.isNaN(Date.parse(from))) incidentAt.gte = new Date(from);
    if (to && !Number.isNaN(Date.parse(to))) incidentAt.lte = new Date(to);
    if (incidentAt.gte || incidentAt.lte) incidentFilters.push({ incidentAt });

    const newsFilters: Prisma.NewsArticleWhereInput[] = [
      { stateCode: 'TS' },
      { districtId: { not: null } },
    ];
    if (district && district !== 'ALL') {
      newsFilters.push({
        OR: [
          { districtId: district },
          { district: { is: { name: { equals: district, mode: 'insensitive' } } } },
        ],
      });
    }
    if (category && category !== 'ALL') {
      newsFilters.push({
        OR: [
          { categoryId: category },
          { categoryLabel: { equals: category, mode: 'insensitive' } },
          { category: { is: { name: { equals: category, mode: 'insensitive' } } } },
        ],
      });
    }
    const publishedAt: { gte?: Date; lte?: Date } = {};
    if (from && !Number.isNaN(Date.parse(from))) publishedAt.gte = new Date(from);
    if (to && !Number.isNaN(Date.parse(to))) publishedAt.lte = new Date(to);
    if (publishedAt.gte || publishedAt.lte) newsFilters.push({ publishedAt });

    const [verifiedIncidents, districts, resolvedNews] = await Promise.all([
      dataStore.prisma.incident.findMany({
        where: { AND: incidentFilters },
        include: {
          district: { select: { name: true } },
          category: { select: { name: true, isSensitive: true } },
        },
        orderBy: { incidentAt: 'desc' },
        take: 300,
      }),
      dataStore.prisma.district.findMany({
        orderBy: { name: 'asc' },
      }),
      dataStore.prisma.newsArticle.findMany({
        where: { AND: newsFilters },
        select: {
          districtId: true,
          categoryLabel: true,
          category: { select: { name: true } },
          publishedAt: true,
        },
      }),
    ]);

    // Always generalize public citizen map coordinates for privacy protection
    const incidentFeatures = verifiedIncidents.map((inc) => {
      const gen = generalizeCoordinate(inc.latitude, inc.longitude);
      return {
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [gen.longitude, gen.latitude],
        },
        properties: {
          id: inc.id,
          incidentCode: inc.incidentCode,
          title: inc.category.isSensitive ? `${inc.category.name} Incident (Privacy Protected)` : inc.title,
          categoryName: inc.category.name,
          districtName: inc.district.name,
          locality: inc.locality,
          severity: inc.severity,
          verificationStatus: inc.verificationStatus,
          incidentAt: inc.incidentAt.toISOString(),
          sourceName: inc.sourceName,
          isDemo: inc.isDemo,
          description: inc.category.isSensitive
            ? 'Location and identifying details generalized for citizen privacy protection.'
            : inc.description,
          coordinatesGeneralized: true,
          recordClass: 'VERIFIED_INCIDENT',
        },
      };
    });

    const newsByDistrict = new Map<string, { count: number; categories: Map<string, number>; latestAt: Date }>();
    for (const n of resolvedNews) {
      if (!n.districtId) continue;
      const cur = newsByDistrict.get(n.districtId) ?? {
        count: 0,
        categories: new Map<string, number>(),
        latestAt: n.publishedAt,
      };
      cur.count += 1;
      const cat = n.category?.name ?? n.categoryLabel ?? 'Other';
      cur.categories.set(cat, (cur.categories.get(cat) ?? 0) + 1);
      if (n.publishedAt > cur.latestAt) cur.latestAt = n.publishedAt;
      newsByDistrict.set(n.districtId, cur);
    }

    const mediaDistrictFeatures = districts
      .filter((d) => newsByDistrict.has(d.id))
      .map((d) => {
        const agg = newsByDistrict.get(d.id)!;
        const topCategories = Array.from(agg.categories.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([name, count]) => `${name} (${count})`)
          .join(', ');
        return {
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [d.centerLng, d.centerLat],
          },
          properties: {
            id: `media-dist-${d.id}`,
            districtId: d.id,
            districtName: d.name,
            articleCount: agg.count,
            topCategories,
            latestPublishedAt: agg.latestAt.toISOString(),
            recordClass: 'UNVERIFIED_MEDIA_DISTRICT_CENTROID',
            disclaimer: 'District-level aggregate of unverified news reports plotted at district headquarters. Not exact incident locations.',
          },
        };
      });

    return sendSuccess(res, {
      verifiedIncidents: {
        type: 'FeatureCollection',
        features: incidentFeatures,
      },
      districtMediaActivity: {
        type: 'FeatureCollection',
        features: mediaDistrictFeatures,
      },
      privacyNotice: 'Public map coordinates are generalized (~500m) to protect individual privacy. Media district markers reflect unverified news counts by resolved district only.',
    });
  }

  return sendSuccess(res, {
    verifiedIncidents: { type: 'FeatureCollection', features: [] },
    districtMediaActivity: { type: 'FeatureCollection', features: [] },
    privacyNotice: 'Public map privacy protection active.',
  });
}));

router.get('/news', asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const district = typeof req.query.district === 'string' ? req.query.district.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const geoScope = typeof req.query.geoScope === 'string' ? req.query.geoScope.trim() : '';
  const from = typeof req.query.from === 'string' ? req.query.from.trim() : '';
  const to = typeof req.query.to === 'string' ? req.query.to.trim() : '';

  if (dataStore.prisma) {
    const filters: Prisma.NewsArticleWhereInput[] = [{ stateCode: 'TS' }];
    if (search) {
      filters.push({
        OR: [
          { title: { contains: search, mode: 'insensitive' } },
          { summary: { contains: search, mode: 'insensitive' } },
          { locality: { contains: search, mode: 'insensitive' } },
          { sourceName: { contains: search, mode: 'insensitive' } },
        ],
      });
    }
    if (district && district !== 'ALL') {
      filters.push({
        OR: [
          { districtId: district },
          { districtLabel: { equals: district, mode: 'insensitive' } },
          { district: { is: { name: { equals: district, mode: 'insensitive' } } } },
        ],
      });
    }
    if (category && category !== 'ALL') {
      filters.push({
        OR: [
          { categoryId: category },
          { categoryLabel: { equals: category, mode: 'insensitive' } },
          { category: { is: { name: { equals: category, mode: 'insensitive' } } } },
        ],
      });
    }
    if (geoScope && geoScope !== 'ALL') {
      filters.push({ geoScope });
    }
    const publishedAt: { gte?: Date; lte?: Date } = {};
    if (from && !Number.isNaN(Date.parse(from))) publishedAt.gte = new Date(from);
    if (to && !Number.isNaN(Date.parse(to))) publishedAt.lte = new Date(to);
    if (publishedAt.gte || publishedAt.lte) filters.push({ publishedAt });

    const where: Prisma.NewsArticleWhereInput = { AND: filters };
    const [records, total] = await dataStore.prisma.$transaction([
      dataStore.prisma.newsArticle.findMany({
        where,
        include: newsArticleLabels,
        orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      dataStore.prisma.newsArticle.count({ where }),
    ]);

    return sendSuccess(
      res,
      records.map(toNewsArticleRecord),
      {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        sourceNotice: 'Published media reports only (UNVERIFIED_REPORT). Not police-confirmed incidents.',
      }
    );
  }

  return sendSuccess(res, [], { page, limit, total: 0, totalPages: 1 });
}));

router.get('/statistics', asyncHandler(async (req, res) => {
  const geographyLevel = typeof req.query.geographyLevel === 'string' ? req.query.geographyLevel.trim().toUpperCase() : '';
  const year = req.query.year ? Number(req.query.year) : null;

  if (dataStore.prisma) {
    const records = await dataStore.prisma.officialStatistic.findMany({
      where: {
        ...(geographyLevel && geographyLevel !== 'ALL' && ['STATE', 'DISTRICT', 'CITY'].includes(geographyLevel)
          ? { geographyLevel: geographyLevel as 'STATE' | 'DISTRICT' | 'CITY' }
          : {}),
        ...(year && Number.isInteger(year) ? { publicationYear: year } : {}),
      },
      include: officialStatisticLabels,
      orderBy: [{ publicationYear: 'desc' }, { jurisdictionLabel: 'asc' }],
    });
    return sendSuccess(res, records.map(toOfficialStatisticRecord), {
      sourceNotice: 'Official NCRB reference aggregates. State-level Telangana figures are separated from Hyderabad city figures.',
    });
  }

  return sendSuccess(res, dataStore.getState().officialStatistics);
}));

router.use((_req, res) => sendError(res, 404, 'NOT_FOUND', 'Public resource not found'));

export default router;
