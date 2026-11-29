import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, requirePermission } from '../middleware/auth';
import { incidentLabels, toIncidentRecord } from '../repositories/databaseRecords';
import { validateBody } from '../middleware/validate';
import { dataStore } from '../repositories/dataStore';
import { computeRiskZones, detectPatternsAndWarnings } from '../intelligence/engine';
import { emitRealtimeEvent } from '../sockets/socketServer';
import { sendError, sendSuccess } from '../utils/formatters';
import { alertStatusSchema } from '../validators/schemas';

const router = Router();
router.use(authenticate);

function routeId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] ?? '' : value;
}

router.get('/risk-assessment', requirePermission('alerts:read'), asyncHandler(async (req, res) => {
  const district = req.query.district as string | undefined;
  if (dataStore.prisma) {
    const zones = await dataStore.prisma.riskZone.findMany({
      where: district && district !== 'ALL'
        ? {
          OR: [
            { districtId: district },
            { district: { is: { name: { equals: district, mode: 'insensitive' } } } },
          ],
        }
        : {},
      include: { district: { select: { name: true } } },
      orderBy: { riskScore: 'desc' },
    });
    return sendSuccess(res, {
      zones: zones.map((zone) => ({
        ...zone,
        districtName: zone.district.name,
        calculatedAt: zone.calculatedAt.toISOString(),
      })),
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
  }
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
}));

router.get('/', requirePermission('alerts:read'), asyncHandler(async (req, res) => {
  const status = req.query.status as string | undefined;
  const riskLevel = req.query.riskLevel as string | undefined;
  const district = req.query.district as string | undefined;

  if (dataStore.prisma) {
    const validStatuses = ['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'DISMISSED'];
    const validRiskLevels = ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'];
    const list = await dataStore.prisma.earlyWarning.findMany({
      where: {
        ...(status && status !== 'ALL'
          ? validStatuses.includes(status) ? { status: status as 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED' | 'DISMISSED' } : { id: '__no-match__' }
          : {}),
        ...(riskLevel && riskLevel !== 'ALL'
          ? validRiskLevels.includes(riskLevel) ? { riskLevel: riskLevel as 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' } : { id: '__no-match__' }
          : {}),
        ...(district && district !== 'ALL'
          ? {
            OR: [
              { districtId: district },
              { district: { is: { name: { equals: district, mode: 'insensitive' } } } },
            ],
          }
          : {}),
      },
      include: {
        district: { select: { name: true } },
        category: { select: { name: true } },
      },
      orderBy: { detectedAt: 'desc' },
    });
    const items = list.map((warning) => ({
      ...warning,
      districtName: warning.district.name,
      categoryName: warning.category?.name,
      supportingIncidentIds: Array.isArray(warning.supportingIncidentIds)
        ? warning.supportingIncidentIds.filter((id): id is string => typeof id === 'string')
        : [],
      detectedAt: warning.detectedAt.toISOString(),
      updatedAt: warning.updatedAt.toISOString(),
    }));
    return sendSuccess(res, items, { total: items.length });
  }

  const list = dataStore.getState().earlyWarnings.filter((w) => {
    if (status && status !== 'ALL' && w.status !== status) return false;
    if (riskLevel && riskLevel !== 'ALL' && w.riskLevel !== riskLevel) return false;
    if (district && district !== 'ALL' && w.districtId !== district && w.districtName?.toLowerCase() !== district.toLowerCase()) return false;
    return true;
  });

  return sendSuccess(res, list, { total: list.length });
}));

router.get('/:id', requirePermission('alerts:read'), asyncHandler(async (req, res) => {
  const identifier = routeId(req.params.id);
  if (dataStore.prisma) {
    const warning = await dataStore.prisma.earlyWarning.findFirst({
      where: { OR: [{ id: identifier }, { alertCode: identifier }] },
      include: {
        district: { select: { name: true } },
        category: { select: { name: true } },
      },
    });
    if (!warning) return sendError(res, 404, 'NOT_FOUND', 'Early warning alert not found');
    const supportingIncidentIds = Array.isArray(warning.supportingIncidentIds)
      ? warning.supportingIncidentIds.filter((id): id is string => typeof id === 'string')
      : [];
    const supportingIncidents = await dataStore.prisma.incident.findMany({
      where: { id: { in: supportingIncidentIds } },
      include: incidentLabels,
    });
    return sendSuccess(res, {
      ...warning,
      districtName: warning.district.name,
      categoryName: warning.category?.name,
      supportingIncidentIds,
      supportingIncidents: supportingIncidents.map(toIncidentRecord),
      detectedAt: warning.detectedAt.toISOString(),
      updatedAt: warning.updatedAt.toISOString(),
    });
  }
  const state = dataStore.getState();
  const alert = state.earlyWarnings.find((w) => w.id === identifier || w.alertCode === identifier);
  if (!alert) return sendError(res, 404, 'NOT_FOUND', 'Early warning alert not found');

  const supportingIncidents = state.incidents.filter((i) => alert.supportingIncidentIds.includes(i.id));
  return sendSuccess(res, { ...alert, supportingIncidents });
}));

router.post('/', requirePermission('alerts:create'), asyncHandler(async (req, res) => {
  if (dataStore.prisma) {
    const [databaseIncidents, areas, districts, categories, settings, existingWarnings] = await Promise.all([
      dataStore.prisma.incident.findMany({ include: incidentLabels }),
      dataStore.prisma.area.findMany(),
      dataStore.prisma.district.findMany(),
      dataStore.prisma.crimeCategory.findMany(),
      dataStore.prisma.systemSetting.findMany(),
      dataStore.prisma.earlyWarning.findMany({ select: { id: true, alertCode: true, status: true } }),
    ]);
    const incidents = databaseIncidents.map(toIncidentRecord);
    const areaRecords = areas.map((area) => ({
      id: area.id,
      name: area.name,
      districtId: area.districtId,
      mandalId: area.mandalId,
      policeStationId: area.policeStationId,
      latitude: area.latitude,
      longitude: area.longitude,
      zoneType: area.zoneType,
    }));
    const districtRecords = districts.map((district) => ({
      id: district.id,
      name: district.name,
      code: district.code,
      state: district.state,
      headquarters: district.headquarters,
      centerLat: district.centerLat,
      centerLng: district.centerLng,
      population: district.population ?? 0,
      boundaryGeoJson: district.boundaryGeoJson && typeof district.boundaryGeoJson === 'object'
        ? district.boundaryGeoJson as Record<string, unknown>
        : undefined,
    }));
    const categoryRecords = categories.map((category) => ({
      id: category.id,
      name: category.name,
      code: category.code,
      description: category.description ?? '',
      defaultSeverityWeight: category.defaultSeverityWeight,
      isSensitive: category.isSensitive,
      isActive: category.isActive,
    }));
    const getNumericSetting = (key: string, fallback: number) => {
      const value = settings.find((setting) => setting.key === key)?.value;
      return typeof value === 'number' ? value : fallback;
    };
    const config = {
      hotspotRadiusMeters: getNumericSetting('hotspot_radius_meters', 1800),
      hotspotMinIncidents: getNumericSetting('hotspot_min_incidents', 4),
      alertSurgeThresholdPct: getNumericSetting('alert_surge_threshold_pct', 45),
    };
    const now = new Date();
    const riskZones = computeRiskZones(incidents, areaRecords, districtRecords, categoryRecords, now);
    const generated = detectPatternsAndWarnings(incidents, areaRecords, districtRecords, categoryRecords, config, now);
    const warnings = generated.warnings.map((warning) => {
      const previous = existingWarnings.find((item) => item.id === warning.id);
      return {
        ...warning,
        alertCode: previous?.alertCode ?? warning.alertCode,
        status: previous?.status ?? warning.status,
        isDemo: incidents.some((incident) => warning.supportingIncidentIds.includes(incident.id) && incident.isDemo),
      };
    });
    const persisted = await dataStore.prisma.$transaction(async (transaction) => {
      for (const zone of riskZones) {
        await transaction.riskZone.upsert({
          where: { id: zone.id },
          create: {
            id: zone.id,
            name: zone.name,
            districtId: zone.districtId,
            areaId: zone.areaId,
            centerLat: zone.centerLat,
            centerLng: zone.centerLng,
            radiusMeters: zone.radiusMeters,
            riskScore: zone.riskScore,
            riskLevel: zone.riskLevel,
            contributingFactors: zone.contributingFactors as Prisma.InputJsonValue,
            confidence: zone.confidence,
            dataSource: zone.dataSource,
            calculatedAt: new Date(zone.calculatedAt),
          },
          update: {
            name: zone.name,
            districtId: zone.districtId,
            areaId: zone.areaId,
            centerLat: zone.centerLat,
            centerLng: zone.centerLng,
            radiusMeters: zone.radiusMeters,
            riskScore: zone.riskScore,
            riskLevel: zone.riskLevel,
            contributingFactors: zone.contributingFactors as Prisma.InputJsonValue,
            confidence: zone.confidence,
            dataSource: zone.dataSource,
            calculatedAt: new Date(zone.calculatedAt),
          },
        });
      }
      for (const warning of warnings) {
        await transaction.earlyWarning.upsert({
          where: { id: warning.id },
          create: {
            id: warning.id,
            alertCode: warning.alertCode,
            title: warning.title,
            location: warning.location,
            districtId: warning.districtId,
            categoryId: warning.categoryId ?? null,
            riskScore: warning.riskScore,
            riskLevel: warning.riskLevel,
            status: warning.status,
            explanation: warning.explanation,
            recommendedAction: warning.recommendedAction,
            supportingIncidentIds: warning.supportingIncidentIds as Prisma.InputJsonValue,
            baselineCount: warning.baselineCount,
            currentCount: warning.currentCount,
            percentageChange: warning.percentageChange,
            confidence: warning.confidence,
            isDemo: warning.isDemo,
            detectedAt: new Date(warning.detectedAt),
            updatedAt: new Date(warning.updatedAt),
          },
          update: {
            alertCode: warning.alertCode,
            title: warning.title,
            location: warning.location,
            districtId: warning.districtId,
            categoryId: warning.categoryId ?? null,
            riskScore: warning.riskScore,
            riskLevel: warning.riskLevel,
            explanation: warning.explanation,
            recommendedAction: warning.recommendedAction,
            supportingIncidentIds: warning.supportingIncidentIds as Prisma.InputJsonValue,
            baselineCount: warning.baselineCount,
            currentCount: warning.currentCount,
            percentageChange: warning.percentageChange,
            confidence: warning.confidence,
            isDemo: warning.isDemo,
            detectedAt: new Date(warning.detectedAt),
            updatedAt: new Date(warning.updatedAt),
          },
        });
      }
      await transaction.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'INTELLIGENCE_ENGINE_RUN',
          entityType: 'EARLY_WARNING',
          details: { generatedWarnings: warnings.length, riskZones: riskZones.length },
          ipAddress: req.ip,
        },
      });
      return warnings;
    });
    if (persisted[0]) {
      const notification = await dataStore.prisma.notification.create({
        data: {
          type: 'INTELLIGENCE_ENGINE_RUN',
          priority: 'NORMAL',
          title: 'Early warning assessment completed',
          message: `${persisted.length} active warnings were generated.`,
          relatedEntityType: 'EARLY_WARNING',
          relatedEntityId: persisted[0].id,
        },
      });
      emitRealtimeEvent('notification:created', notification);
      emitRealtimeEvent('alert:generated', persisted[0]);
    }
    emitRealtimeEvent('risk:updated', { count: riskZones.length });
    return sendSuccess(res, { generatedCount: persisted.length, alerts: persisted });
  }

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
}));

router.patch('/:id/status', requirePermission('alerts:manage'), validateBody(alertStatusSchema), asyncHandler(async (req, res) => {
  const identifier = routeId(req.params.id);
  if (dataStore.prisma) {
    const existing = await dataStore.prisma.earlyWarning.findFirst({
      where: { OR: [{ id: identifier }, { alertCode: identifier }] },
      include: { district: { select: { name: true } }, category: { select: { name: true } } },
    });
    if (!existing) return sendError(res, 404, 'NOT_FOUND', 'Early warning alert not found');
    const alert = await dataStore.prisma.earlyWarning.update({
      where: { id: existing.id },
      data: { status: req.body.status },
      include: { district: { select: { name: true } }, category: { select: { name: true } } },
    });
    await dataStore.prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        action: 'ALERT_STATUS_UPDATED',
        entityType: 'EARLY_WARNING',
        entityId: alert.id,
        details: { status: alert.status },
        ipAddress: req.ip,
      },
    });
    return sendSuccess(res, {
      ...alert,
      districtName: alert.district.name,
      categoryName: alert.category?.name,
      supportingIncidentIds: Array.isArray(alert.supportingIncidentIds)
        ? alert.supportingIncidentIds.filter((id): id is string => typeof id === 'string')
        : [],
      detectedAt: alert.detectedAt.toISOString(),
      updatedAt: alert.updatedAt.toISOString(),
    });
  }
  const state = dataStore.getState();
  const alert = state.earlyWarnings.find((w) => w.id === identifier || w.alertCode === identifier);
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
}));

export default router;
