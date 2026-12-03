import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { ROLE_PERMISSIONS, RoleName } from '../config/rbac';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, requirePermission } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { dataStore } from '../repositories/dataStore';
import { sendError, sendSuccess } from '../utils/formatters';
import {
  createSavedFilterSchema,
  createUserSchema,
  updateSettingsSchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
} from '../validators/schemas';

const router = Router();
router.use(authenticate);

type DatabaseUser = Prisma.UserGetPayload<{
  include: { role: { select: { name: true } } };
}> & { assignedDistrict?: { name: string } | null };

function toUserResponse(user: DatabaseUser) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    badgeNumber: user.badgeNumber,
    phone: user.phone,
    role: user.role.name,
    assignedDistrictId: user.assignedDistrictId,
    assignedDistrictName: user.assignedDistrict?.name ?? 'All Telangana',
    isActive: user.isActive,
    themePreference: user.themePreference,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

function routeId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] ?? '' : value;
}

// --- Notifications ---
router.get('/notifications', requirePermission('notifications:read'), asyncHandler(async (req, res) => {
  const typeFilter = typeof req.query.type === 'string' ? req.query.type : '';
  if (dataStore.prisma) {
    const all = await dataStore.prisma.notification.findMany({
      where: { OR: [{ userId: null }, { userId: req.user!.id }] },
      orderBy: { createdAt: 'desc' },
    });
    const filtered =
      !typeFilter || typeFilter === 'ALL'
        ? all
        : all.filter((n) => n.type.toUpperCase().includes(typeFilter.toUpperCase()));
    return sendSuccess(res, filtered, { unreadCount: all.filter((n) => !n.isRead).length });
  }
  const all = dataStore
    .getState()
    .notifications.filter((n) => n.userId === null || n.userId === req.user!.id);
  const filtered =
    !typeFilter || typeFilter === 'ALL'
      ? all
      : all.filter((n) => n.type.toUpperCase().includes(typeFilter.toUpperCase()));
  return sendSuccess(res, filtered, { unreadCount: all.filter((n) => !n.isRead).length });
}));

router.patch('/notifications/:id/read', requirePermission('notifications:read'), asyncHandler(async (req, res) => {
  const identifier = routeId(req.params.id);
  if (dataStore.prisma) {
    const existing = await dataStore.prisma.notification.findFirst({
      where: {
        id: identifier,
        OR: [{ userId: null }, { userId: req.user!.id }],
      },
    });
    if (!existing) return sendError(res, 404, 'NOT_FOUND', 'Notification not found');
    const updated = await dataStore.prisma.notification.update({
      where: { id: existing.id },
      data: { isRead: true },
    });
    return sendSuccess(res, updated);
  }
  const n = dataStore.getState().notifications.find((item) => item.id === identifier);
  if (!n) return sendError(res, 404, 'NOT_FOUND', 'Notification not found');
  n.isRead = true;
  return sendSuccess(res, n);
}));

router.patch('/notifications/read-all', requirePermission('notifications:read'), asyncHandler(async (req, res) => {
  if (dataStore.prisma) {
    await dataStore.prisma.notification.updateMany({
      where: { OR: [{ userId: null }, { userId: req.user!.id }] },
      data: { isRead: true },
    });
    return sendSuccess(res, { allRead: true });
  }
  dataStore.getState().notifications.forEach((n) => {
    n.isRead = true;
  });
  return sendSuccess(res, { allRead: true });
}));

// --- Users & Roles ---
router.get('/users/roles', requirePermission('users:read'), (_req, res) => {
  const roles = (Object.keys(ROLE_PERMISSIONS) as RoleName[]).map((name) => ({
    name,
    permissions: ROLE_PERMISSIONS[name],
  }));
  return sendSuccess(res, roles);
});

router.get('/users', requirePermission('users:read'), asyncHandler(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const role = typeof req.query.role === 'string' ? req.query.role : '';
  const state = dataStore.getState();

  if (dataStore.prisma) {
    const dbUsers = await dataStore.prisma.user.findMany({
      include: { role: { select: { name: true } }, assignedDistrict: { select: { name: true } } },
      orderBy: { email: 'asc' },
    });
    const mapped = dbUsers
      .map(toUserResponse)
      .filter((u) => {
        if (role && role !== 'ALL' && u.role !== role) return false;
        if (search) {
          const hay = `${u.fullName} ${u.email} ${u.badgeNumber ?? ''} ${u.assignedDistrictName}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });
    return sendSuccess(res, mapped);
  }

  const users = state.users
    .filter((u) => {
      if (role && role !== 'ALL' && u.role !== role) return false;
      if (search) {
        const distName = state.districts.find((d) => d.id === u.assignedDistrictId)?.name ?? 'Telangana';
        const hay = `${u.fullName} ${u.email} ${u.badgeNumber ?? ''} ${distName}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    })
    .map(({ passwordHash: _ph, ...u }) => ({
      ...u,
      assignedDistrictName:
        state.districts.find((d) => d.id === u.assignedDistrictId)?.name ?? 'All Telangana',
    }));
  return sendSuccess(res, users);
}));

router.post('/users', requirePermission('users:manage'), validateBody(createUserSchema), asyncHandler(async (req, res) => {
  if (dataStore.prisma) {
    const role = await dataStore.prisma.role.findUnique({ where: { name: req.body.role } });
    if (!role) return sendError(res, 400, 'INVALID_REFERENCE', 'The selected role is not available in the database');
    const existing = await dataStore.prisma.user.findUnique({
      where: { email: String(req.body.email).toLowerCase() },
      select: { id: true },
    });
    if (existing) return sendError(res, 409, 'DUPLICATE_EMAIL', 'A user with this email already exists');
    const created = await dataStore.prisma.user.create({
      data: {
        email: String(req.body.email).toLowerCase(),
        fullName: req.body.fullName,
        passwordHash: await bcrypt.hash(req.body.password, 10),
        badgeNumber: req.body.badgeNumber ?? null,
        phone: req.body.phone ?? null,
        roleId: role.id,
        assignedDistrictId: req.body.assignedDistrictId ?? null,
      },
      include: { role: { select: { name: true } } },
    });
    await dataStore.prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        action: 'USER_CREATED',
        entityType: 'USER',
        entityId: created.id,
        details: { email: created.email, role: created.role.name },
        ipAddress: req.ip,
      },
    });
    return sendSuccess(res, toUserResponse(created), {}, 201);
  }
  const state = dataStore.getState();
  if (state.users.some((u) => u.email.toLowerCase() === req.body.email.toLowerCase())) {
    return sendError(res, 409, 'DUPLICATE_EMAIL', 'A user with this email already exists');
  }
  const now = new Date().toISOString();
  const created = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    email: req.body.email,
    fullName: req.body.fullName,
    badgeNumber: req.body.badgeNumber ?? null,
    phone: req.body.phone ?? null,
    role: req.body.role as RoleName,
    assignedDistrictId: req.body.assignedDistrictId ?? null,
    isActive: true,
    themePreference: 'dark',
    passwordHash: bcrypt.hashSync(req.body.password, 8),
    createdAt: now,
    updatedAt: now,
  };
  state.users.push(created);

  dataStore.addAuditLog({
    userId: req.user?.id,
    userName: req.user?.fullName,
    action: 'USER_CREATED',
    entityType: 'USER',
    entityId: created.id,
    details: { email: created.email, role: created.role },
    ipAddress: req.ip,
  });

  const { passwordHash: _ph, ...safe } = created;
  return sendSuccess(res, safe, {}, 201);
}));

router.patch('/users/:id/role', requirePermission('users:manage'), validateBody(updateUserRoleSchema), asyncHandler(async (req, res) => {
  const identifier = routeId(req.params.id);
  if (dataStore.prisma) {
    const role = await dataStore.prisma.role.findUnique({ where: { name: req.body.role } });
    if (!role) return sendError(res, 400, 'INVALID_REFERENCE', 'The selected role is not available in the database');
    const existing = await dataStore.prisma.user.findUnique({
      where: { id: identifier },
      include: { role: { select: { name: true } } },
    });
    if (!existing) return sendError(res, 404, 'NOT_FOUND', 'User not found');
    const updated = await dataStore.prisma.user.update({
      where: { id: existing.id },
      data: { roleId: role.id },
      include: { role: { select: { name: true } } },
    });
    await dataStore.prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        action: 'USER_ROLE_CHANGED',
        entityType: 'USER',
        entityId: updated.id,
        details: { previousRole: existing.role.name, newRole: updated.role.name },
        ipAddress: req.ip,
      },
    });
    return sendSuccess(res, toUserResponse(updated));
  }
  const user = dataStore.getState().users.find((u) => u.id === identifier);
  if (!user) return sendError(res, 404, 'NOT_FOUND', 'User not found');

  const previousRole = user.role;
  user.role = req.body.role;
  user.updatedAt = new Date().toISOString();

  dataStore.addAuditLog({
    userId: req.user?.id,
    userName: req.user?.fullName,
    action: 'USER_ROLE_CHANGED',
    entityType: 'USER',
    entityId: user.id,
    details: { previousRole, newRole: user.role },
    ipAddress: req.ip,
  });

  const { passwordHash: _ph, ...safe } = user;
  return sendSuccess(res, safe);
}));

router.patch('/users/:id', requirePermission('users:manage'), validateBody(updateUserStatusSchema), asyncHandler(async (req, res) => {
  const identifier = routeId(req.params.id);
  if (dataStore.prisma) {
    const existing = await dataStore.prisma.user.findUnique({ where: { id: identifier } });
    if (!existing) return sendError(res, 404, 'NOT_FOUND', 'User not found');
    const updated = await dataStore.prisma.user.update({
      where: { id: existing.id },
      data: {
        ...(typeof req.body.isActive === 'boolean' ? { isActive: req.body.isActive } : {}),
        ...(req.body.fullName ? { fullName: req.body.fullName } : {}),
        ...(req.body.assignedDistrictId !== undefined ? { assignedDistrictId: req.body.assignedDistrictId } : {}),
      },
      include: { role: { select: { name: true } } },
    });
    await dataStore.prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        action: 'USER_UPDATED',
        entityType: 'USER',
        entityId: updated.id,
        details: req.body,
        ipAddress: req.ip,
      },
    });
    return sendSuccess(res, toUserResponse(updated));
  }
  const user = dataStore.getState().users.find((u) => u.id === identifier);
  if (!user) return sendError(res, 404, 'NOT_FOUND', 'User not found');

  if (typeof req.body.isActive === 'boolean') user.isActive = req.body.isActive;
  if (req.body.fullName) user.fullName = req.body.fullName;
  if (req.body.assignedDistrictId !== undefined) user.assignedDistrictId = req.body.assignedDistrictId;
  user.updatedAt = new Date().toISOString();

  dataStore.addAuditLog({
    userId: req.user?.id,
    userName: req.user?.fullName,
    action: 'USER_UPDATED',
    entityType: 'USER',
    entityId: user.id,
    details: req.body,
    ipAddress: req.ip,
  });

  const { passwordHash: _ph, ...safe } = user;
  return sendSuccess(res, safe);
}));

// --- Settings & Saved Filters ---
router.get('/settings', requirePermission('settings:read'), asyncHandler(async (req, res) => {
  if (dataStore.prisma) {
    const [systemSettings, savedFilters] = await Promise.all([
      dataStore.prisma.systemSetting.findMany({ orderBy: { key: 'asc' } }),
      dataStore.prisma.savedFilter.findMany({
        where: { userId: req.user!.id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return sendSuccess(res, {
      systemSettings: systemSettings.map((setting) => ({
        id: setting.id,
        key: setting.key,
        value: setting.value,
        description: setting.description,
        updatedById: setting.updatedById,
        updatedAt: setting.updatedAt.toISOString(),
      })),
      savedFilters: savedFilters.map((filter) => ({
        id: filter.id,
        userId: filter.userId,
        name: filter.name,
        module: filter.module,
        filterConfig: filter.filterConfig,
        createdAt: filter.createdAt.toISOString(),
      })),
    });
  }
  const state = dataStore.getState();
  return sendSuccess(res, {
    systemSettings: state.settings,
    savedFilters: state.savedFilters.filter((f) => f.userId === req.user!.id),
  });
}));

router.patch('/settings', requirePermission('settings:manage'), validateBody(updateSettingsSchema), asyncHandler(async (req, res) => {
  if (dataStore.prisma) {
    const systemSettings = await dataStore.prisma.$transaction(
      req.body.settings.map((item: { key: string; value: string | number | boolean }) =>
        dataStore.prisma!.systemSetting.upsert({
          where: { key: item.key },
          update: { value: item.value, updatedById: req.user!.id },
          create: { key: item.key, value: item.value, updatedById: req.user!.id },
        })
      )
    );
    await dataStore.prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        action: 'SYSTEM_SETTINGS_UPDATED',
        entityType: 'SETTINGS',
        details: { updatedKeys: req.body.settings.map((item: { key: string }) => item.key) },
        ipAddress: req.ip,
      },
    });
    return sendSuccess(res, systemSettings.map((setting) => ({
      id: setting.id,
      key: setting.key,
      value: setting.value,
      description: setting.description,
      updatedById: setting.updatedById,
      updatedAt: setting.updatedAt.toISOString(),
    })));
  }
  const state = dataStore.getState();
  for (const item of req.body.settings) {
    const existing = state.settings.find((s) => s.key === item.key);
    if (existing) {
      existing.value = item.value;
      existing.updatedById = req.user!.id;
      existing.updatedAt = new Date().toISOString();
    } else {
      state.settings.push({
        id: `set-${crypto.randomUUID().slice(0, 6)}`,
        key: item.key,
        value: item.value,
        updatedById: req.user!.id,
        updatedAt: new Date().toISOString(),
      });
    }
  }
  dataStore.recomputeIntelligence();
  dataStore.addAuditLog({
    userId: req.user?.id,
    userName: req.user?.fullName,
    action: 'SYSTEM_SETTINGS_UPDATED',
    entityType: 'SETTINGS',
    details: { updatedKeys: req.body.settings.map((s: { key: string }) => s.key) },
    ipAddress: req.ip,
  });
  return sendSuccess(res, state.settings);
}));

router.post('/settings/saved-filters', requirePermission('settings:read'), validateBody(createSavedFilterSchema), asyncHandler(async (req, res) => {
  if (dataStore.prisma) {
    const record = await dataStore.prisma.savedFilter.create({
      data: {
        userId: req.user!.id,
        name: req.body.name,
        module: req.body.module,
        filterConfig: req.body.filterConfig,
      },
    });
    return sendSuccess(res, { ...record, createdAt: record.createdAt.toISOString() }, {}, 201);
  }
  const record = {
    id: `flt-${crypto.randomUUID().slice(0, 8)}`,
    userId: req.user!.id,
    name: req.body.name,
    module: req.body.module,
    filterConfig: req.body.filterConfig,
    createdAt: new Date().toISOString(),
  };
  dataStore.getState().savedFilters.push(record);
  return sendSuccess(res, record, {}, 201);
}));

router.delete('/settings/saved-filters/:id', requirePermission('settings:read'), asyncHandler(async (req, res) => {
  const identifier = routeId(req.params.id);
  if (dataStore.prisma) {
    const result = await dataStore.prisma.savedFilter.deleteMany({
      where: { id: identifier, userId: req.user!.id },
    });
    if (result.count === 0) return sendError(res, 404, 'NOT_FOUND', 'Saved filter not found');
    return sendSuccess(res, { deleted: true });
  }
  const state = dataStore.getState();
  const idx = state.savedFilters.findIndex((f) => f.id === identifier && f.userId === req.user!.id);
  if (idx === -1) return sendError(res, 404, 'NOT_FOUND', 'Saved filter not found');
  state.savedFilters.splice(idx, 1);
  return sendSuccess(res, { deleted: true });
}));

// --- Dataset Import Batches & Provenance ---
router.get('/datasets/batches', requirePermission('statistics:read'), asyncHandler(async (_req, res) => {
  if (!dataStore.prisma) {
    return sendSuccess(res, {
      batches: [],
      counts: { officialStatistics: 0, newsArticles: 0, eventClusters: 0, incidents: 0, citizenReports: 0 },
    });
  }

  const [batches, officialStatistics, newsArticles, eventClusters, incidents, citizenReports, hyderabadNews] = await Promise.all([
    dataStore.prisma.dataImportBatch.findMany({
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        files: {
          orderBy: { fileName: 'asc' },
        },
      },
    }),
    dataStore.prisma.officialStatistic.count(),
    dataStore.prisma.newsArticle.count({ where: { stateCode: 'TS' } }),
    dataStore.prisma.crimeEventCluster.count({ where: { stateCode: 'TS' } }),
    dataStore.prisma.incident.count({ where: { isDemo: false } }),
    dataStore.prisma.citizenReport.count(),
    dataStore.prisma.newsArticle.count({ where: { stateCode: 'TS', district: { name: 'Hyderabad' } } }),
  ]);

  const batchItems = await Promise.all(
    batches.map(async (b) => {
      const filesWithCounts = await Promise.all(
        b.files.map(async (f) => {
          const grouped = await dataStore.prisma!.dataImportRow.groupBy({
            by: ['status'],
            where: { sourceFileId: f.id },
            _count: { _all: true },
          });
          return {
            id: f.id,
            fileName: f.fileName,
            datasetKind: f.datasetKind,
            publisher: f.publisher,
            geographicalCoverage: f.geographicalCoverage,
            yearDateCoverage: f.yearDateCoverage,
            transformations: f.transformations,
            rowCount: f.rowCount,
            statusBreakdown: Object.fromEntries(grouped.map((g) => [g.status, (g._count as { _all: number })._all])),
          };
        })
      );
      return {
        id: b.id,
        status: b.status,
        startedAt: b.startedAt.toISOString(),
        finishedAt: b.finishedAt?.toISOString() ?? null,
        sourceRowCount: b.sourceRowCount,
        insertedCount: b.insertedCount,
        skippedCount: b.skippedCount,
        rejectedCount: b.rejectedCount,
        outOfScopeCount: b.outOfScopeCount,
        sourceBundleSha256: b.sourceBundleSha256,
        errorSummary: b.errorSummary,
        files: filesWithCounts,
      };
    })
  );

  return sendSuccess(res, {
    batches: batchItems,
    counts: {
      officialStatistics,
      newsArticles,
      hyderabadNews,
      eventClusters,
      incidents,
      citizenReports,
    },
  });
}));

// --- Audit Logs ---
router.get('/audit-logs', requirePermission('audit:read'), asyncHandler(async (_req, res) => {
  if (dataStore.prisma) {
    const records = await dataStore.prisma.auditLog.findMany({
      include: { user: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return sendSuccess(res, records.map((record) => ({
      id: record.id,
      userId: record.userId,
      userName: record.user?.fullName ?? null,
      action: record.action,
      entityType: record.entityType,
      entityId: record.entityId,
      details: record.details,
      ipAddress: record.ipAddress,
      createdAt: record.createdAt.toISOString(),
    })));
  }
  return sendSuccess(res, dataStore.getState().auditLogs.slice(0, 100));
}));

export default router;
