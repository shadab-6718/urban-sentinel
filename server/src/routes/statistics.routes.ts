import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { toOfficialStatisticRecord, officialStatisticLabels } from '../repositories/databaseRecords';
import { dataStore } from '../repositories/dataStore';
import {
  OfficialStatisticsCsvError,
  officialStatisticNaturalKey,
  parseOfficialStatisticsCsv,
} from '../integrations/externalServices';
import { sendError, sendSuccess } from '../utils/formatters';
import { importStatsSchema } from '../validators/schemas';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('statistics:read'), asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  const geographyLevel = typeof req.query.geographyLevel === 'string' ? req.query.geographyLevel.trim().toUpperCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const requestedYear = req.query.year ? Number(req.query.year) : null;
  const year = requestedYear !== null && Number.isInteger(requestedYear) ? requestedYear : null;
  if (dataStore.prisma) {
    const records = await dataStore.prisma.officialStatistic.findMany({
      where: {
        ...(year ? { publicationYear: year } : {}),
        ...(geographyLevel && geographyLevel !== 'ALL' && ['STATE', 'DISTRICT', 'CITY'].includes(geographyLevel)
          ? { geographyLevel: geographyLevel as 'STATE' | 'DISTRICT' | 'CITY' }
          : {}),
        ...(category && category !== 'ALL'
          ? {
            OR: [
              { categoryId: category },
              { categoryLabel: { equals: category, mode: 'insensitive' } },
              { category: { is: { name: { equals: category, mode: 'insensitive' } } } },
            ],
          }
          : {}),
        ...(district && district !== 'ALL'
          ? {
            OR: [
              { districtId: district },
              { jurisdictionLabel: { equals: district, mode: 'insensitive' } },
              { district: { is: { name: { equals: district, mode: 'insensitive' } } } },
              { geography: { is: { name: { equals: district, mode: 'insensitive' } } } },
            ],
          }
          : {}),
      },
      include: officialStatisticLabels,
      orderBy: [{ publicationYear: 'desc' }, { jurisdictionLabel: 'asc' }],
    });
    return sendSuccess(res, records.map(toOfficialStatisticRecord), {
      provenanceNotice: 'Source-attributed official reference statistics (NCRB State & Metropolitan City aggregates) kept strictly separate from incidents and unverified media reports.',
    });
  }
  const stats = dataStore.getState().officialStatistics.filter((s) => {
    if (district && district !== 'ALL' && s.districtId !== district && s.districtName?.toLowerCase() !== district.toLowerCase()) return false;
    if (year && s.publicationYear !== year) return false;
    return true;
  });
  return sendSuccess(res, stats, {
    provenanceNotice: 'Source-attributed official reference statistics are kept strictly separate from synthetic demonstration incidents.',
  });
}));

router.get('/districts', requirePermission('statistics:read'), asyncHandler(async (_req, res) => {
  const stats = dataStore.prisma
    ? (await dataStore.prisma.officialStatistic.findMany({ include: officialStatisticLabels })).map(toOfficialStatisticRecord)
    : dataStore.getState().officialStatistics;
  const grouped = new Map<string, { districtName: string; reportedCount: number; chargeSheetedCount: number }>();
  for (const s of stats) {
    const name = s.districtName ?? 'Unknown';
    const cur = grouped.get(name) ?? { districtName: name, reportedCount: 0, chargeSheetedCount: 0 };
    cur.reportedCount += s.reportedCount;
    cur.chargeSheetedCount += s.chargeSheetedCount ?? 0;
    grouped.set(name, cur);
  }
  return sendSuccess(res, Array.from(grouped.values()));
}));

router.get('/categories', requirePermission('statistics:read'), asyncHandler(async (_req, res) => {
  const stats = dataStore.prisma
    ? (await dataStore.prisma.officialStatistic.findMany({ include: officialStatisticLabels })).map(toOfficialStatisticRecord)
    : dataStore.getState().officialStatistics;
  const grouped = new Map<string, { categoryName: string; reportedCount: number }>();
  for (const s of stats) {
    const name = s.categoryName ?? 'Other';
    const cur = grouped.get(name) ?? { categoryName: name, reportedCount: 0 };
    cur.reportedCount += s.reportedCount;
    grouped.set(name, cur);
  }
  return sendSuccess(res, Array.from(grouped.values()));
}));

router.get('/sources', requirePermission('statistics:read'), asyncHandler(async (_req, res) => {
  if (dataStore.prisma) {
    const records = await dataStore.prisma.officialStatistic.findMany({
      select: { sourceName: true },
      distinct: ['sourceName'],
    });
    return sendSuccess(res, records.map((record) => record.sourceName));
  }
  const sources = Array.from(new Set(dataStore.getState().officialStatistics.map((s) => s.sourceName)));
  return sendSuccess(res, sources);
}));

router.get('/reconciliation', requirePermission('statistics:read'), asyncHandler(async (_req, res) => {
  if (dataStore.prisma) {
    const [districts, incidents, newsArticles, citizenReportsCount] = await Promise.all([
      dataStore.prisma.district.findMany({ orderBy: { name: 'asc' } }),
      dataStore.prisma.incident.findMany({
        where: { isDemo: false },
        select: { districtId: true, verificationStatus: true },
      }),
      dataStore.prisma.newsArticle.findMany({
        where: { stateCode: 'TS' },
        select: { districtId: true, isCorroborated: true },
      }),
      dataStore.prisma.citizenReport.count(),
    ]);

    const totalIncidents = incidents.length;
    const verifiedTotal = incidents.filter((i) => i.verificationStatus === 'VERIFIED').length;
    const corroboratedTotal = newsArticles.filter((n) => n.isCorroborated).length;
    const pendingTotal = incidents.filter(
      (i) => i.verificationStatus === 'PENDING' || i.verificationStatus === 'UNDER_REVIEW'
    ).length;
    const disputedTotal = incidents.filter(
      (i) => i.verificationStatus === 'FLAGGED' || i.verificationStatus === 'REJECTED'
    ).length;

    const districtRows = districts
      .map((d) => {
        const distIncidents = incidents.filter((i) => i.districtId === d.id);
        const verified = distIncidents.filter((i) => i.verificationStatus === 'VERIFIED').length;
        const openSource = newsArticles.filter((n) => n.districtId === d.id).length;
        const pendingOrDisputed = distIncidents.filter((i) => i.verificationStatus !== 'VERIFIED').length;
        const total = distIncidents.length;
        const reconciliationPct = total > 0 ? Number(((verified / total) * 100).toFixed(1)) : 0;
        return {
          districtId: d.id,
          districtName: d.name,
          verified,
          openSource,
          pendingOrDisputed,
          total,
          reconciliationPct,
        };
      })
      .filter((d) => d.total > 0 || d.openSource > 0)
      .sort((a, b) => (b.total + b.openSource) - (a.total + a.openSource));

    return sendSuccess(res, {
      dataSource: 'DATABASE',
      summary: {
        totalIncidents,
        verifiedTotal,
        verifiedPct: totalIncidents > 0 ? Number(((verifiedTotal / totalIncidents) * 100).toFixed(1)) : 0,
        corroboratedTotal,
        openSourceTotal: newsArticles.length,
        citizenReportsTotal: citizenReportsCount,
        pendingTotal,
        disputedTotal,
        varianceTotal: pendingTotal + disputedTotal,
      },
      districts: districtRows,
    });
  }

  const state = dataStore.getState();
  const totalIncidents = state.incidents.length;
  const verifiedTotal = state.incidents.filter((i) => i.verificationStatus === 'VERIFIED').length;
  const corroboratedTotal = state.newsArticles.filter((n) => n.isCorroborated).length;
  const pendingTotal = state.incidents.filter(
    (i) => i.verificationStatus === 'PENDING' || i.verificationStatus === 'UNDER_REVIEW'
  ).length;
  const disputedTotal = state.incidents.filter(
    (i) => i.verificationStatus === 'FLAGGED' || i.verificationStatus === 'REJECTED'
  ).length;

  const districts = state.districts
    .map((d) => {
      const distIncidents = state.incidents.filter((i) => i.districtId === d.id);
      const verified = distIncidents.filter((i) => i.verificationStatus === 'VERIFIED').length;
      const openSource = state.newsArticles.filter((n) => n.districtId === d.id).length;
      const pendingOrDisputed = distIncidents.filter((i) => i.verificationStatus !== 'VERIFIED').length;
      const total = distIncidents.length;
      const reconciliationPct = total > 0 ? Number(((verified / total) * 100).toFixed(1)) : 0;
      return {
        districtId: d.id,
        districtName: d.name,
        verified,
        openSource,
        pendingOrDisputed,
        total,
        reconciliationPct,
      };
    })
    .filter((d) => d.total > 0 || d.openSource > 0)
    .sort((a, b) => b.total - a.total);

  return sendSuccess(res, {
    dataSource: 'DEMO_DATA',
    summary: {
      totalIncidents,
      verifiedTotal,
      verifiedPct: totalIncidents > 0 ? Number(((verifiedTotal / totalIncidents) * 100).toFixed(1)) : 0,
      corroboratedTotal,
      openSourceTotal: state.newsArticles.length,
      citizenReportsTotal: 0,
      pendingTotal,
      disputedTotal,
      varianceTotal: pendingTotal + disputedTotal,
    },
    districts,
  });
}));

router.get('/historical-comparison', requirePermission('statistics:read'), (_req, res) => {
  return sendSuccess(res, {
    sourceUrl: 'https://www.newkerala.com/news/a/crime-rate-telangana-up-715-pc-narcotics-cases-886.htm',
    sourceDate: '28-08-2026',
    originalAttribution: 'IANS',
    reportingPeriods: ['2023–24', '2025–26'],
    dataClassification: 'PUBLISHED_HISTORICAL_STATISTICS',
    verificationState: 'SUBJECT_TO_SOURCE_VERIFICATION',
    disclaimer:
      'Published historical aggregate statistics (2023–24 vs 2025–26). Not live crime records; never mixed with synthetic demonstration incidents.',
    comparisons: [
      {
        id: 'ts-overall',
        label: 'Telangana Overall Crime',
        jurisdiction: 'Telangana State',
        category: 'Overall Crime',
        period2023_24: 265377,
        period2025_26: 284363,
        percentageChange: 7.15,
      },
      {
        id: 'ts-narcotics',
        label: 'Telangana Narcotics Cases',
        jurisdiction: 'Telangana State',
        category: 'Narcotics',
        period2023_24: 2026,
        period2025_26: 2960,
        percentageChange: 46.1,
      },
      {
        id: 'cyb-narcotics',
        label: 'Cyberabad Narcotics Cases',
        jurisdiction: 'Cyberabad Commissionerate',
        category: 'Narcotics',
        period2023_24: 266,
        period2025_26: 508,
        percentageChange: 90.98,
      },
      {
        id: 'wgl-narcotics',
        label: 'Warangal Narcotics Cases',
        jurisdiction: 'Warangal Commissionerate',
        category: 'Narcotics',
        period2023_24: null,
        period2025_26: null,
        percentageChange: 142.31,
      },
    ],
  });
});

router.post('/import', requirePermission('statistics:import'), validateBody(importStatsSchema), asyncHandler(async (req, res) => {
  const state = dataStore.getState();
  const [districts, categories] = dataStore.prisma
    ? await Promise.all([
      dataStore.prisma.district.findMany({ select: { id: true, name: true } }),
      dataStore.prisma.crimeCategory.findMany({ select: { id: true, name: true } }),
    ])
    : [state.districts, state.categories];
  let rows: ReturnType<typeof parseOfficialStatisticsCsv>;
  try {
    rows = parseOfficialStatisticsCsv(req.body.csvContent, req.body.sourceName, districts, categories);
  } catch (error) {
    if (error instanceof OfficialStatisticsCsvError) {
      return sendError(res, 400, 'INVALID_CSV', error.message);
    }
    throw error;
  }

  let insertedCount = 0;
  if (dataStore.prisma) {
    const stateGeography = await dataStore.prisma.telanganaGeography.findUnique({
      where: { canonicalKey: 'telangana' },
      select: { id: true },
    });
    insertedCount = await dataStore.prisma.$transaction(async (transaction) => {
      let createdCount = 0;
      if (rows.length > 0) {
        const created = await transaction.officialStatistic.createMany({
          data: rows.map((row) => ({
            id: row.id,
            sourceName: row.sourceName,
            publicationYear: row.publicationYear,
            districtId: row.districtId ?? null,
            geographyId: row.jurisdictionLevel === 'STATE' ? stateGeography?.id ?? null : null,
            geographyLevel: row.jurisdictionLevel ?? null,
            jurisdictionLabel: row.districtName ?? null,
            categoryId: row.categoryId ?? null,
            categoryLabel: row.categoryName ?? null,
            reportingYear: row.publicationYear,
            reportedCount: row.reportedCount,
            chargeSheetedCount: row.chargeSheetedCount ?? null,
            convictionRate: row.convictionRate ?? null,
            sourceUrl: row.sourceUrl ?? null,
            importedAt: new Date(row.importedAt),
            isOfficial: row.isOfficial,
            classification: row.dataClassification ?? 'IMPORTED_CSV',
            naturalKey: officialStatisticNaturalKey(row),
            notes: row.notes ?? null,
          })),
          skipDuplicates: true,
        });
        createdCount = created.count;
      }
      await transaction.auditLog.create({
        data: {
          userId: req.user?.id,
          action: 'OFFICIAL_STATS_IMPORTED',
          entityType: 'OFFICIAL_STATISTICS',
          details: {
            sourceName: req.body.sourceName,
            importedRows: createdCount,
            skippedRows: rows.length - createdCount,
          },
          ipAddress: req.ip,
        },
      });
      return createdCount;
    });
  } else {
    const existingImportKeys = new Set(
      state.officialStatistics
        .filter((row) => row.notes?.startsWith('Imported CSV;'))
        .map(officialStatisticNaturalKey)
    );
    const acceptedRows = rows.filter((row) => {
      const key = officialStatisticNaturalKey(row);
      if (existingImportKeys.has(key)) return false;
      existingImportKeys.add(key);
      return true;
    });
    insertedCount = acceptedRows.length;
    state.officialStatistics.unshift(...acceptedRows);
    dataStore.addAuditLog({
      userId: req.user?.id,
      userName: req.user?.fullName,
      action: 'OFFICIAL_STATS_IMPORTED',
      entityType: 'OFFICIAL_STATISTICS',
      details: {
        sourceName: req.body.sourceName,
        importedRows: insertedCount,
        skippedRows: rows.length - insertedCount,
      },
      ipAddress: req.ip,
    });
  }

  return sendSuccess(res, {
    importedCount: insertedCount,
    skippedCount: rows.length - insertedCount,
    rows,
  }, {}, 201);
}));

export default router;
