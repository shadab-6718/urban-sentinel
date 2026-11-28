import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { dataStore } from '../repositories/dataStore';
import { emitRealtimeEvent } from '../sockets/socketServer';
import { sendError, sendSuccess } from '../utils/formatters';
import { alertStatusSchema } from '../validators/schemas';

const router = Router();
router.use(authenticate);

router.get('/risk-assessment', requirePermission('alerts:read'), (req, res) => {
  const district = req.query.district as string | undefined;
  const zones = dataStore.getState().riskZones.filter(
    (z) => !district || district === 'ALL' || z.districtId === district || z.districtName?.toLowerCase() === district.toLowerCase()
  );
  return sendSuccess(res, {
    zones,
    methodologyNote:
      'Risk scores (0–100) are deterministic heuristic indicators combining 30-day frequency, 7-day recency, severity weights, and 90-day baseline surge. They are not validated predictive probabilities.',
    historicalContext: {
      title: 'Published Historical Context: Telangana Narcotics & Overall Crime (2023–24 vs 2025–26)',
      summary:
        'Published state crime review figures report overall Telangana crime up 7.15% (2,65,377 to 2,84,363 cases) and narcotics cases up 46.10% statewide, with Cyberabad recording a +90.98% increase (266 to 508 cases) and Warangal recording a +142.31% increase.',
      sourceUrl: 'https://www.newkerala.com/news/a/crime-rate-telangana-up-715-pc-narcotics-cases-886.htm',
      sourceDate: '28-08-2026',
      originalAttribution: 'IANS',
      reportingPeriod: '2023–24 to 2025–26',
      dataClassification: 'PUBLISHED_HISTORICAL_STATISTICS',
      verificationState: 'SUBJECT_TO_SOURCE_VERIFICATION',
      disclaimer: 'Historical aggregate context only — not a real-time alert or individual incident feed.',
    },
  });
});

router.get('/', requirePermission('alerts:read'), (req, res) => {
  const status = req.query.status as string | undefined;
  const riskLevel = req.query.riskLevel as string | undefined;
  const district = req.query.district as string | undefined;

  const list = dataStore.getState().earlyWarnings.filter((w) => {
    if (status && status !== 'ALL' && w.status !== status) return false;
    if (riskLevel && riskLevel !== 'ALL' && w.riskLevel !== riskLevel) return false;
    if (district && district !== 'ALL' && w.districtId !== district && w.districtName?.toLowerCase() !== district.toLowerCase()) return false;
    return true;
  });

  return sendSuccess(res, list, { total: list.length });
});

router.get('/:id', requirePermission('alerts:read'), (req, res) => {
  const state = dataStore.getState();
  const alert = state.earlyWarnings.find((w) => w.id === req.params.id || w.alertCode === req.params.id);
  if (!alert) return sendError(res, 404, 'NOT_FOUND', 'Early warning alert not found');

  const supportingIncidents = state.incidents.filter((i) => alert.supportingIncidentIds.includes(i.id));
  return sendSuccess(res, { ...alert, supportingIncidents });
});

router.post('/', requirePermission('alerts:create'), (req, res) => {
  const intel = dataStore.recomputeIntelligence();

  dataStore.addAuditLog({
    userId: req.user?.id,
    userName: req.user?.fullName,
    action: 'INTELLIGENCE_ENGINE_RUN',
    entityType: 'EARLY_WARNING',
    details: { generatedWarnings: intel.earlyWarnings.length, riskZones: intel.riskZones.length },
    ipAddress: req.ip,
  });

  if (intel.earlyWarnings[0]) {
    emitRealtimeEvent('alert:generated', intel.earlyWarnings[0]);
  }
  emitRealtimeEvent('risk:updated', { count: intel.riskZones.length });

  return sendSuccess(res, {
    generatedCount: intel.earlyWarnings.length,
    alerts: intel.earlyWarnings,
  });
});

router.patch('/:id/status', requirePermission('alerts:manage'), validateBody(alertStatusSchema), (req, res) => {
  const state = dataStore.getState();
  const alert = state.earlyWarnings.find((w) => w.id === req.params.id || w.alertCode === req.params.id);
  if (!alert) return sendError(res, 404, 'NOT_FOUND', 'Early warning alert not found');

  alert.status = req.body.status;
  alert.updatedAt = new Date().toISOString();

  dataStore.addAuditLog({
    userId: req.user?.id,
    userName: req.user?.fullName,
    action: 'ALERT_STATUS_UPDATED',
    entityType: 'EARLY_WARNING',
    entityId: alert.id,
    details: { status: alert.status },
    ipAddress: req.ip,
  });

  return sendSuccess(res, alert);
});

export default router;
