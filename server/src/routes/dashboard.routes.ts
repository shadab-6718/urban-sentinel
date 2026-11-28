import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth';
import { dataStore } from '../repositories/dataStore';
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

router.get('/overview', async (req, res) => {
  const district = req.query.district as string | undefined;
  const days = Number(req.query.days) || 30;
  const categoryId = req.query.categoryId as string | undefined;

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
});

router.get('/crime-trends', (req, res) => {
  const district = req.query.district as string | undefined;
  const days = Number(req.query.days) || 20;
  const incidents = dataStore.getState().incidents.filter((i) => {
    if (!district || district === 'ALL') return true;
    return i.districtId === district || i.districtName?.toLowerCase() === district.toLowerCase();
  });
  return sendSuccess(res, computeTrendSummary(incidents, days));
});

router.get('/severity-distribution', (req, res) => {
  const district = req.query.district as string | undefined;
  const days = Number(req.query.days) || 30;
  const filtered = filterByQuery(district, days);
  const counts = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
  filtered.forEach((i) => {
    counts[i.severity] += 1;
  });
  return sendSuccess(res, counts);
});

router.get('/district-summary', (req, res) => {
  const days = Number(req.query.days) || 30;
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
});

router.get('/recent-incidents', (req, res) => {
  const district = req.query.district as string | undefined;
  const limit = Math.min(50, Number(req.query.limit) || 8);
  const filtered = filterByQuery(district, 90).slice(0, limit);
  return sendSuccess(res, filtered);
});

router.get('/risk-summary', (req, res) => {
  const district = req.query.district as string | undefined;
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
});

export default router;
