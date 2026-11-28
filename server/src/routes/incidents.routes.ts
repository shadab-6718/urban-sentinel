import crypto from 'crypto';
import { Router } from 'express';
import { hasPermission } from '../config/rbac';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { dataStore } from '../repositories/dataStore';
import { emitRealtimeEvent } from '../sockets/socketServer';
import { IncidentRecord } from '../types';
import { formatISTDateTime, generalizeCoordinate, sendError, sendSuccess, toCsv } from '../utils/formatters';
import { createIncidentSchema, updateIncidentSchema } from '../validators/schemas';

const router = Router();
router.use(authenticate);

function applyIncidentFilters(query: Record<string, unknown>) {
  const state = dataStore.getState();
  const search = typeof query.search === 'string' ? query.search.trim().toLowerCase() : '';
  const district = typeof query.district === 'string' ? query.district : '';
  const category = typeof query.category === 'string' ? query.category : '';
  const severity = typeof query.severity === 'string' ? query.severity : '';
  const status = typeof query.status === 'string' ? query.status : '';
  const from = typeof query.from === 'string' ? new Date(query.from) : null;
  const to = typeof query.to === 'string' ? new Date(query.to) : null;
  const sortBy = typeof query.sortBy === 'string' ? query.sortBy : 'incidentAt';
  const sortOrder = query.sortOrder === 'asc' ? 1 : -1;

  const filtered = state.incidents.filter((inc) => {
    if (search) {
      const hay = `${inc.incidentCode} ${inc.title} ${inc.locality} ${inc.districtName ?? ''} ${inc.categoryName ?? ''} ${inc.description}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    if (district && district !== 'ALL') {
      if (inc.districtId !== district && inc.districtName?.toLowerCase() !== district.toLowerCase()) return false;
    }
    if (category && category !== 'ALL') {
      if (inc.categoryId !== category && inc.categoryName?.toLowerCase() !== category.toLowerCase()) return false;
    }
    if (severity && severity !== 'ALL' && inc.severity !== severity) return false;
    if (status && status !== 'ALL' && inc.verificationStatus !== status) return false;
    if (from && !isNaN(from.getTime()) && new Date(inc.incidentAt) < from) return false;
    if (to && !isNaN(to.getTime()) && new Date(inc.incidentAt) > to) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (sortBy === 'severity') {
      const order = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };
      return (order[a.severity] - order[b.severity]) * sortOrder;
    }
    return (new Date(a.incidentAt).getTime() - new Date(b.incidentAt).getTime()) * sortOrder;
  });

  return filtered;
}

function sanitizeIncidentForRole(inc: IncidentRecord, canViewExact: boolean): IncidentRecord & { coordinatesGeneralized?: boolean } {
  const cat = dataStore.getState().categories.find((c) => c.id === inc.categoryId);
  if (!canViewExact && cat?.isSensitive) {
    const gen = generalizeCoordinate(inc.latitude, inc.longitude);
    return {
      ...inc,
      latitude: gen.latitude,
      longitude: gen.longitude,
      coordinatesGeneralized: true,
    };
  }
  return inc;
}

router.get('/meta/options', requirePermission('incidents:read'), (_req, res) => {
  const state = dataStore.getState();
  return sendSuccess(res, {
    districts: state.districts.map(({ id, name, code, centerLat, centerLng }) => ({ id, name, code, centerLat, centerLng })),
    mandals: state.mandals,
    policeStations: state.policeStations,
    areas: state.areas,
    categories: state.categories,
  });
});

router.get('/export', requirePermission('incidents:export'), (req, res) => {
  const filtered = applyIncidentFilters(req.query as Record<string, unknown>);
  const headers = [
    'Incident Code',
    'FIR Number',
    'Category',
    'Title',
    'District',
    'Locality',
    'Police Station',
    'Incident Time (IST)',
    'Severity',
    'Verification Status',
    'Data Source Type',
    'Is Demo',
  ];
  const rows = filtered.map((i) => [
    i.incidentCode,
    i.firNumber ?? '',
    i.categoryName ?? i.categoryId,
    i.title,
    i.districtName ?? i.districtId,
    i.locality,
    i.policeStationName ?? '',
    formatISTDateTime(i.incidentAt),
    i.severity,
    i.verificationStatus,
    i.dataSourceType,
    i.isDemo ? 'DEMO_DATA' : 'LIVE',
  ]);

  dataStore.addAuditLog({
    userId: req.user?.id,
    userName: req.user?.fullName,
    action: 'INCIDENTS_EXPORT_CSV',
    entityType: 'INCIDENT',
    details: { exportedCount: filtered.length },
    ipAddress: req.ip,
  });

  const csv = toCsv(headers, rows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="urban-sentinel-incidents.csv"');
  return res.status(200).send(csv);
});

router.get('/', requirePermission('incidents:read'), (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 15));
  const filtered = applyIncidentFilters(req.query as Record<string, unknown>);
  const canExact = req.user ? hasPermission(req.user.role, 'geo:exact_coords') : false;

  const start = (page - 1) * limit;
  const items = filtered.slice(start, start + limit).map((i) => sanitizeIncidentForRole(i, canExact));

  return sendSuccess(res, items, {
    page,
    limit,
    total: filtered.length,
    totalPages: Math.ceil(filtered.length / limit),
    datasetLabel: 'DEMO_DATA',
  });
});

router.get('/:id', requirePermission('incidents:read'), (req, res) => {
  const inc = dataStore.getState().incidents.find((i) => i.id === req.params.id || i.incidentCode === req.params.id);
  if (!inc) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');
  const canExact = req.user ? hasPermission(req.user.role, 'geo:exact_coords') : false;
  return sendSuccess(res, sanitizeIncidentForRole(inc, canExact));
});

router.get('/:id/history', requirePermission('incidents:read'), (req, res) => {
  const state = dataStore.getState();
  const inc = state.incidents.find((i) => i.id === req.params.id || i.incidentCode === req.params.id);
  if (!inc) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');

  const verifications = state.verifications.filter((v) => v.incidentId === inc.id);
  const audits = state.auditLogs.filter((a) => a.entityId === inc.id);
  return sendSuccess(res, { verifications, audits });
});

router.post('/', requirePermission('incidents:create'), validateBody(createIncidentSchema), (req, res) => {
  const state = dataStore.getState();
  const body = req.body;
  const dist = state.districts.find((d) => d.id === body.districtId || d.name.toLowerCase() === String(body.districtId).toLowerCase());
  const cat = state.categories.find((c) => c.id === body.categoryId || c.name.toLowerCase() === String(body.categoryId).toLowerCase());
  if (!dist || !cat) {
    return sendError(res, 400, 'INVALID_REFERENCE', 'Valid Telangana districtId and categoryId are required');
  }

  const ps = state.policeStations.find((p) => p.id === body.policeStationId) ?? state.policeStations.find((p) => p.districtId === dist.id);
  const area = state.areas.find((a) => a.id === body.areaId || a.name.toLowerCase() === body.locality.toLowerCase());
  const now = new Date().toISOString();
  const num = state.incidents.length + 1;
  const code = `TS-${dist.code}-2026-${String(num).padStart(4, '0')}`;

  const created: IncidentRecord = {
    id: `inc-${crypto.randomUUID().slice(0, 8)}`,
    incidentCode: code,
    firNumber: body.firNumber ?? null,
    categoryId: cat.id,
    categoryName: cat.name,
    title: body.title,
    description: body.description,
    incidentAt: body.incidentAt ?? now,
    reportedAt: now,
    districtId: dist.id,
    districtName: dist.name,
    mandalId: body.mandalId ?? area?.mandalId ?? null,
    policeStationId: ps?.id ?? null,
    policeStationName: ps?.name ?? null,
    areaId: area?.id ?? null,
    locality: body.locality,
    latitude: body.latitude,
    longitude: body.longitude,
    severity: body.severity,
    verificationStatus: 'PENDING',
    dataSourceType: body.dataSourceType ?? 'DEMO_DATA',
    isDemo: (body.dataSourceType ?? 'DEMO_DATA') === 'DEMO_DATA',
    sourceName: body.sourceName,
    createdById: req.user?.id ?? null,
    evidence: [],
    createdAt: now,
    updatedAt: now,
  };

  state.incidents.unshift(created);
  const intel = dataStore.recomputeIntelligence();

  dataStore.addAuditLog({
    userId: req.user?.id,
    userName: req.user?.fullName,
    action: 'INCIDENT_CREATED',
    entityType: 'INCIDENT',
    entityId: created.id,
    details: { incidentCode: created.incidentCode, district: dist.name, severity: created.severity },
    ipAddress: req.ip,
  });

  if (created.severity === 'HIGH' || created.severity === 'CRITICAL') {
    const notif = dataStore.addNotification({
      userId: null,
      type: 'HIGH_SEVERITY_INCIDENT',
      priority: created.severity === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
      title: `${created.severity} Incident · ${created.locality}`,
      message: `${created.incidentCode}: ${created.title}`,
      relatedEntityType: 'INCIDENT',
      relatedEntityId: created.id,
    });
    emitRealtimeEvent('notification:created', notif);
  }

  emitRealtimeEvent('incident:created', created);
  emitRealtimeEvent('risk:updated', { riskZones: intel.riskZones.slice(0, 5) });

  return sendSuccess(res, created, { created: true }, 201);
});

router.patch('/:id', requirePermission('incidents:update'), validateBody(updateIncidentSchema), (req, res) => {
  const state = dataStore.getState();
  const idx = state.incidents.findIndex((i) => i.id === req.params.id || i.incidentCode === req.params.id);
  if (idx === -1) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');

  const existing = state.incidents[idx];
  const updated: IncidentRecord = {
    ...existing,
    ...req.body,
    updatedAt: new Date().toISOString(),
  };
  state.incidents[idx] = updated;
  dataStore.recomputeIntelligence();

  dataStore.addAuditLog({
    userId: req.user?.id,
    userName: req.user?.fullName,
    action: 'INCIDENT_UPDATED',
    entityType: 'INCIDENT',
    entityId: updated.id,
    details: req.body,
    ipAddress: req.ip,
  });

  emitRealtimeEvent('incident:updated', updated);
  return sendSuccess(res, updated);
});

router.delete('/:id', requirePermission('incidents:delete'), (req, res) => {
  const state = dataStore.getState();
  const idx = state.incidents.findIndex((i) => i.id === req.params.id || i.incidentCode === req.params.id);
  if (idx === -1) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');

  const [removed] = state.incidents.splice(idx, 1);
  dataStore.recomputeIntelligence();

  dataStore.addAuditLog({
    userId: req.user?.id,
    userName: req.user?.fullName,
    action: 'INCIDENT_DELETED',
    entityType: 'INCIDENT',
    entityId: removed.id,
    details: { incidentCode: removed.incidentCode },
    ipAddress: req.ip,
  });

  return sendSuccess(res, { deleted: true, id: removed.id });
});

export default router;
