import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { dataStore } from '../repositories/dataStore';
import { parseOfficialStatisticsCsv } from '../integrations/externalServices';
import { sendSuccess } from '../utils/formatters';
import { importStatsSchema } from '../validators/schemas';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('statistics:read'), (req, res) => {
  const district = req.query.district as string | undefined;
  const year = req.query.year ? Number(req.query.year) : null;
  const stats = dataStore.getState().officialStatistics.filter((s) => {
    if (district && district !== 'ALL' && s.districtId !== district && s.districtName?.toLowerCase() !== district.toLowerCase()) return false;
    if (year && s.publicationYear !== year) return false;
    return true;
  });
  return sendSuccess(res, stats, {
    provenanceNotice: 'Source-attributed official reference statistics are kept strictly separate from synthetic demonstration incidents.',
  });
});

router.get('/districts', requirePermission('statistics:read'), (_req, res) => {
  const stats = dataStore.getState().officialStatistics;
  const grouped = new Map<string, { districtName: string; reportedCount: number; chargeSheetedCount: number }>();
  for (const s of stats) {
    const name = s.districtName ?? 'Unknown';
    const cur = grouped.get(name) ?? { districtName: name, reportedCount: 0, chargeSheetedCount: 0 };
    cur.reportedCount += s.reportedCount;
    cur.chargeSheetedCount += s.chargeSheetedCount ?? 0;
    grouped.set(name, cur);
  }
  return sendSuccess(res, Array.from(grouped.values()));
});

router.get('/categories', requirePermission('statistics:read'), (_req, res) => {
  const stats = dataStore.getState().officialStatistics;
  const grouped = new Map<string, { categoryName: string; reportedCount: number }>();
  for (const s of stats) {
    const name = s.categoryName ?? 'Other';
    const cur = grouped.get(name) ?? { categoryName: name, reportedCount: 0 };
    cur.reportedCount += s.reportedCount;
    grouped.set(name, cur);
  }
  return sendSuccess(res, Array.from(grouped.values()));
});

router.get('/sources', requirePermission('statistics:read'), (_req, res) => {
  const sources = Array.from(new Set(dataStore.getState().officialStatistics.map((s) => s.sourceName)));
  return sendSuccess(res, sources);
});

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

router.post('/import', requirePermission('statistics:import'), validateBody(importStatsSchema), (req, res) => {
  const state = dataStore.getState();
  const rows = parseOfficialStatisticsCsv(req.body.csvContent, req.body.sourceName, state.districts, state.categories);
  state.officialStatistics.unshift(...rows);

  dataStore.addAuditLog({
    userId: req.user?.id,
    userName: req.user?.fullName,
    action: 'OFFICIAL_STATS_IMPORTED',
    entityType: 'OFFICIAL_STATISTICS',
    details: { sourceName: req.body.sourceName, importedRows: rows.length },
    ipAddress: req.ip,
  });

  return sendSuccess(res, { importedCount: rows.length, rows }, {}, 201);
});

export default router;
