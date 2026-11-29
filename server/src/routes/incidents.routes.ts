import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { hasPermission } from '../config/rbac';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { incidentLabels, toIncidentRecord } from '../repositories/databaseRecords';
import { dataStore } from '../repositories/dataStore';
import { findDatabaseIncident, findDatabaseIncidents } from '../repositories/incidentsRepository';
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
  if (!canViewExact && (inc.categoryIsSensitive ?? cat?.isSensitive)) {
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

router.get('/meta/options', requirePermission('incidents:read'), asyncHandler(async (_req, res) => {
  if (dataStore.prisma) {
    const [districts, mandals, policeStations, areas, categories] = await Promise.all([
      dataStore.prisma.district.findMany({
        select: { id: true, name: true, code: true, centerLat: true, centerLng: true },
        orderBy: { name: 'asc' },
      }),
      dataStore.prisma.mandal.findMany({ orderBy: { name: 'asc' } }),
      dataStore.prisma.policeStation.findMany({ orderBy: { name: 'asc' } }),
      dataStore.prisma.area.findMany({ orderBy: { name: 'asc' } }),
      dataStore.prisma.crimeCategory.findMany({ orderBy: { name: 'asc' } }),
    ]);
    return sendSuccess(res, { districts, mandals, policeStations, areas, categories });
  }
  const state = dataStore.getState();
  return sendSuccess(res, {
    districts: state.districts.map(({ id, name, code, centerLat, centerLng }) => ({ id, name, code, centerLat, centerLng })),
    mandals: state.mandals,
    policeStations: state.policeStations,
    areas: state.areas,
    categories: state.categories,
  });
}));

router.get('/export', requirePermission('incidents:export'), asyncHandler(async (req, res) => {
  const filtered = dataStore.prisma
    ? await findDatabaseIncidents(dataStore.prisma, req.query as Record<string, unknown>)
    : applyIncidentFilters(req.query as Record<string, unknown>);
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

  if (dataStore.prisma) {
    await dataStore.prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'INCIDENTS_EXPORT_CSV',
        entityType: 'INCIDENT',
        details: { exportedCount: filtered.length },
        ipAddress: req.ip,
      },
    });
  } else {
    dataStore.addAuditLog({
      userId: req.user?.id,
      userName: req.user?.fullName,
      action: 'INCIDENTS_EXPORT_CSV',
      entityType: 'INCIDENT',
      details: { exportedCount: filtered.length },
      ipAddress: req.ip,
    });
  }

  const csv = toCsv(headers, rows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="urban-sentinel-incidents.csv"');
  return res.status(200).send(csv);
}));

router.get('/', requirePermission('incidents:read'), asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 15));
  const filtered = dataStore.prisma
    ? await findDatabaseIncidents(dataStore.prisma, req.query as Record<string, unknown>)
    : applyIncidentFilters(req.query as Record<string, unknown>);
  const canExact = req.user ? hasPermission(req.user.role, 'geo:exact_coords') : false;

  const start = (page - 1) * limit;
  const items = filtered.slice(start, start + limit).map((i) => sanitizeIncidentForRole(i, canExact));

  return sendSuccess(res, items, {
    page,
    limit,
    total: filtered.length,
    totalPages: Math.ceil(filtered.length / limit),
    datasetLabel: dataStore.prisma ? 'DATABASE' : 'DEMO_DATA',
  });
}));

router.get('/:id', requirePermission('incidents:read'), asyncHandler(async (req, res) => {
  const identifier = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const inc = dataStore.prisma
    ? identifier ? await findDatabaseIncident(dataStore.prisma, identifier) : null
    : dataStore.getState().incidents.find((i) => i.id === identifier || i.incidentCode === identifier) ?? null;
  if (!inc) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');
  const canExact = req.user ? hasPermission(req.user.role, 'geo:exact_coords') : false;
  return sendSuccess(res, sanitizeIncidentForRole(inc, canExact));
}));

router.get('/:id/history', requirePermission('incidents:read'), asyncHandler(async (req, res) => {
  const state = dataStore.getState();
  const identifier = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const inc = dataStore.prisma
    ? identifier ? await findDatabaseIncident(dataStore.prisma, identifier) : null
    : state.incidents.find((i) => i.id === identifier || i.incidentCode === identifier) ?? null;
  if (!inc) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');

  if (dataStore.prisma) {
    const [verifications, audits] = await Promise.all([
      dataStore.prisma.incidentVerification.findMany({
        where: { incidentId: inc.id },
        include: { reviewer: { select: { fullName: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      dataStore.prisma.auditLog.findMany({
        where: { entityId: inc.id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return sendSuccess(res, { verifications, audits });
  }

  const verifications = state.verifications.filter((v) => v.incidentId === inc.id);
  const audits = state.auditLogs.filter((a) => a.entityId === inc.id);
  return sendSuccess(res, { verifications, audits });
}));

router.post('/', requirePermission('incidents:create'), validateBody(createIncidentSchema), asyncHandler(async (req, res) => {
  const state = dataStore.getState();
  const body = req.body;
  let dist: { id: string; name: string; code: string } | undefined;
  let cat: { id: string; name: string } | undefined;
  let ps: { id: string; name: string } | undefined;
  let area: { id: string; name: string; mandalId?: string | null } | undefined;
  let created: IncidentRecord;

  if (dataStore.prisma) {
    const [databaseDistrict, databaseCategory] = await Promise.all([
      dataStore.prisma.district.findFirst({
        where: {
          OR: [
            { id: body.districtId },
            { name: { equals: body.districtId, mode: 'insensitive' } },
          ],
        },
        select: { id: true, name: true, code: true },
      }),
      dataStore.prisma.crimeCategory.findFirst({
        where: {
          OR: [
            { id: body.categoryId },
            { name: { equals: body.categoryId, mode: 'insensitive' } },
          ],
        },
        select: { id: true, name: true },
      }),
    ]);
    dist = databaseDistrict ?? undefined;
    cat = databaseCategory ?? undefined;
    if (!dist || !cat) {
      return sendError(res, 400, 'INVALID_REFERENCE', 'Valid Telangana districtId and categoryId are required');
    }

    const [databaseArea, databaseStation] = await Promise.all([
      dataStore.prisma.area.findFirst({
        where: body.areaId
          ? { id: body.areaId, districtId: dist.id }
          : { districtId: dist.id, name: { equals: body.locality, mode: 'insensitive' } },
        select: { id: true, name: true, mandalId: true },
      }),
      body.policeStationId
        ? dataStore.prisma.policeStation.findFirst({
          where: { id: body.policeStationId, districtId: dist.id },
          select: { id: true, name: true },
        })
        : dataStore.prisma.policeStation.findFirst({
          where: { districtId: dist.id },
          select: { id: true, name: true },
        }),
    ]);
    if (body.areaId && !databaseArea) {
      return sendError(res, 400, 'INVALID_REFERENCE', 'Area does not belong to the selected district');
    }
    if (body.policeStationId && !databaseStation) {
      return sendError(res, 400, 'INVALID_REFERENCE', 'Police station does not belong to the selected district');
    }
    area = databaseArea ?? undefined;
    ps = databaseStation ?? undefined;

    let mandalId = area?.mandalId ?? null;
    if (body.mandalId) {
      const databaseMandal = await dataStore.prisma.mandal.findFirst({
        where: { id: body.mandalId, districtId: dist.id },
        select: { id: true },
      });
      if (!databaseMandal) return sendError(res, 400, 'INVALID_REFERENCE', 'Mandal does not belong to the selected district');
      mandalId = databaseMandal.id;
    }
    const creator = req.user?.id
      ? await dataStore.prisma.user.findUnique({ where: { id: req.user.id }, select: { id: true } })
      : null;
    const now = new Date();
    const incidentAt = body.incidentAt ? new Date(body.incidentAt) : now;
    const record = await dataStore.prisma.$transaction(async (transaction) => {
      const incident = await transaction.incident.create({
        data: {
          id: `inc-${crypto.randomUUID()}`,
          incidentCode: `TS-${dist!.code}-${incidentAt.getUTCFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          firNumber: body.firNumber ?? null,
          categoryId: cat!.id,
          title: body.title,
          description: body.description,
          incidentAt,
          reportedAt: now,
          districtId: dist!.id,
          mandalId,
          policeStationId: ps?.id ?? null,
          areaId: area?.id ?? null,
          locality: body.locality,
          latitude: body.latitude,
          longitude: body.longitude,
          severity: body.severity,
          verificationStatus: 'PENDING',
          dataSourceType: body.dataSourceType,
          isDemo: body.dataSourceType === 'DEMO_DATA',
          sourceName: body.sourceName,
          createdById: creator?.id ?? null,
        },
        include: incidentLabels,
      });
      await transaction.auditLog.create({
        data: {
          userId: req.user?.id,
          action: 'INCIDENT_CREATED',
          entityType: 'INCIDENT',
          entityId: incident.id,
          details: { incidentCode: incident.incidentCode, district: dist!.name, severity: incident.severity },
          ipAddress: req.ip,
        },
      });
      return incident;
    });
    created = toIncidentRecord(record);
  } else {
    dist = state.districts.find((d) => d.id === body.districtId || d.name.toLowerCase() === String(body.districtId).toLowerCase());
    cat = state.categories.find((c) => c.id === body.categoryId || c.name.toLowerCase() === String(body.categoryId).toLowerCase());
    area = state.areas.find((a) => a.id === body.areaId || a.name.toLowerCase() === body.locality.toLowerCase());
    ps = state.policeStations.find((p) => p.id === body.policeStationId) ?? state.policeStations.find((p) => p.districtId === dist?.id);
    if (!dist || !cat) {
      return sendError(res, 400, 'INVALID_REFERENCE', 'Valid Telangana districtId and categoryId are required');
    }
    const now = new Date().toISOString();
    const num = state.incidents.length + 1;
    const code = `TS-${dist.code}-2026-${String(num).padStart(4, '0')}`;
    created = {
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
      dataSourceType: body.dataSourceType,
      isDemo: body.dataSourceType === 'DEMO_DATA',
      sourceName: body.sourceName,
      createdById: req.user?.id ?? null,
      evidence: [],
      createdAt: now,
      updatedAt: now,
    };
    state.incidents.unshift(created);
  }

  if (!dist || !cat) {
    return sendError(res, 400, 'INVALID_REFERENCE', 'Valid Telangana districtId and categoryId are required');
  }
  if (dataStore.prisma) {
    if (created.severity === 'HIGH' || created.severity === 'CRITICAL') {
      const notification = await dataStore.prisma.notification.create({
        data: {
          type: 'HIGH_SEVERITY_INCIDENT',
          priority: created.severity === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
          title: `${created.severity} Incident · ${created.locality}`,
          message: `${created.incidentCode}: ${created.title}`,
          relatedEntityType: 'INCIDENT',
          relatedEntityId: created.id,
        },
      });
      emitRealtimeEvent('notification:created', notification);
    }
    emitRealtimeEvent('incident:created', created);
    return sendSuccess(res, created, { created: true }, 201);
  }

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
}));

router.patch('/:id', requirePermission('incidents:update'), validateBody(updateIncidentSchema), asyncHandler(async (req, res) => {
  const state = dataStore.getState();
  const identifier = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!identifier) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');

  if (dataStore.prisma) {
    const existing = await findDatabaseIncident(dataStore.prisma, identifier);
    if (!existing) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');
    const body = req.body as Record<string, unknown>;
    const updateData: Prisma.IncidentUncheckedUpdateInput = {};
    if ('firNumber' in body) updateData.firNumber = body.firNumber as string | null;
    if ('categoryId' in body) {
      const categoryToken = body.categoryId as string;
      const category = await dataStore.prisma.crimeCategory.findFirst({
        where: {
          OR: [
            { id: categoryToken },
            { name: { equals: categoryToken, mode: 'insensitive' } },
          ],
        },
        select: { id: true },
      });
      if (!category) return sendError(res, 400, 'INVALID_REFERENCE', 'Crime category was not found');
      updateData.categoryId = category.id;
    }
    if ('title' in body) updateData.title = body.title as string;
    if ('description' in body) updateData.description = body.description as string;
    if ('incidentAt' in body) updateData.incidentAt = new Date(body.incidentAt as string);
    const districtToken = ('districtId' in body ? body.districtId : existing.districtId) as string;
    const district = await dataStore.prisma.district.findFirst({
      where: {
        OR: [
          { id: districtToken },
          { name: { equals: districtToken, mode: 'insensitive' } },
        ],
      },
      select: { id: true },
    });
    if (!district) return sendError(res, 400, 'INVALID_REFERENCE', 'District was not found');
    if ('districtId' in body) updateData.districtId = district.id;

    const mandalId = ('mandalId' in body ? body.mandalId : existing.mandalId) as string | null;
    if (mandalId) {
      const mandal = await dataStore.prisma.mandal.findFirst({
        where: { id: mandalId, districtId: district.id },
        select: { id: true },
      });
      if (!mandal) return sendError(res, 400, 'INVALID_REFERENCE', 'Mandal does not belong to the selected district');
    }
    if ('mandalId' in body) updateData.mandalId = mandalId;

    const policeStationId = ('policeStationId' in body ? body.policeStationId : existing.policeStationId) as string | null;
    if (policeStationId) {
      const station = await dataStore.prisma.policeStation.findFirst({
        where: { id: policeStationId, districtId: district.id },
        select: { id: true },
      });
      if (!station) return sendError(res, 400, 'INVALID_REFERENCE', 'Police station does not belong to the selected district');
    }
    if ('policeStationId' in body) updateData.policeStationId = policeStationId;

    const areaId = ('areaId' in body ? body.areaId : existing.areaId) as string | null;
    if (areaId) {
      const area = await dataStore.prisma.area.findFirst({
        where: { id: areaId, districtId: district.id },
        select: { id: true },
      });
      if (!area) return sendError(res, 400, 'INVALID_REFERENCE', 'Area does not belong to the selected district');
    }
    if ('areaId' in body) updateData.areaId = areaId;
    if ('locality' in body) updateData.locality = body.locality as string;
    if ('latitude' in body) updateData.latitude = body.latitude as number;
    if ('longitude' in body) updateData.longitude = body.longitude as number;
    if ('severity' in body) updateData.severity = body.severity as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    if ('verificationStatus' in body) updateData.verificationStatus = body.verificationStatus as 'PENDING' | 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED' | 'FLAGGED';
    if ('dataSourceType' in body) {
      updateData.dataSourceType = body.dataSourceType as 'DEMO_DATA' | 'OFFICIAL_VERIFIED' | 'IMPORTED_VERIFIED' | 'UNVERIFIED_REPORT';
      updateData.isDemo = body.dataSourceType === 'DEMO_DATA';
    }
    if ('sourceName' in body) updateData.sourceName = body.sourceName as string;
    if ('assignedOfficerId' in body) updateData.assignedOfficerId = body.assignedOfficerId as string | null;

    const record = await dataStore.prisma.$transaction(async (transaction) => {
      const updatedRecord = await transaction.incident.update({
        where: { id: existing.id },
        data: updateData,
        include: incidentLabels,
      });
      await transaction.auditLog.create({
        data: {
          userId: req.user?.id,
          action: 'INCIDENT_UPDATED',
          entityType: 'INCIDENT',
          entityId: existing.id,
          details: req.body,
          ipAddress: req.ip,
        },
      });
      return updatedRecord;
    }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') return null;
      throw error;
    });
    if (!record) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');
    const updated = toIncidentRecord(record);
    emitRealtimeEvent('incident:updated', updated);
    return sendSuccess(res, updated);
  }

  const idx = state.incidents.findIndex((i) => i.id === identifier || i.incidentCode === identifier);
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
}));

router.delete('/:id', requirePermission('incidents:delete'), asyncHandler(async (req, res) => {
  const state = dataStore.getState();
  const identifier = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!identifier) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');

  if (dataStore.prisma) {
    const existing = await findDatabaseIncident(dataStore.prisma, identifier);
    if (!existing) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');
    const record = await dataStore.prisma.$transaction(async (transaction) => {
      const deleted = await transaction.incident.delete({ where: { id: existing.id } });
      await transaction.auditLog.create({
        data: {
          userId: req.user?.id,
          action: 'INCIDENT_DELETED',
          entityType: 'INCIDENT',
          entityId: deleted.id,
          details: { incidentCode: deleted.incidentCode },
          ipAddress: req.ip,
        },
      });
      return deleted;
    }).catch((error: unknown) => {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') return null;
        throw error;
      });
    if (!record) return sendError(res, 404, 'NOT_FOUND', 'Incident not found');

    return sendSuccess(res, { deleted: true, id: record.id });
  }

  const idx = state.incidents.findIndex((i) => i.id === identifier || i.incidentCode === identifier);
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
}));

export default router;
