import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { ROLE_PERMISSIONS, RoleName } from '../config/rbac';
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

// --- Notifications ---
router.get('/notifications', requirePermission('notifications:read'), (req, res) => {
  const list = dataStore
    .getState()
    .notifications.filter((n) => n.userId === null || n.userId === req.user!.id);
  return sendSuccess(res, list, { unreadCount: list.filter((n) => !n.isRead).length });
});

router.patch('/notifications/:id/read', requirePermission('notifications:read'), (req, res) => {
  const n = dataStore.getState().notifications.find((item) => item.id === req.params.id);
  if (!n) return sendError(res, 404, 'NOT_FOUND', 'Notification not found');
  n.isRead = true;
  return sendSuccess(res, n);
});

router.patch('/notifications/read-all', requirePermission('notifications:read'), (_req, res) => {
  dataStore.getState().notifications.forEach((n) => {
    n.isRead = true;
  });
  return sendSuccess(res, { allRead: true });
});

// --- Users & Roles ---
router.get('/users/roles', requirePermission('users:read'), (_req, res) => {
  const roles = (Object.keys(ROLE_PERMISSIONS) as RoleName[]).map((name) => ({
    name,
    permissions: ROLE_PERMISSIONS[name],
  }));
  return sendSuccess(res, roles);
});

router.get('/users', requirePermission('users:read'), (_req, res) => {
  const users = dataStore.getState().users.map(({ passwordHash: _ph, ...u }) => u);
  return sendSuccess(res, users);
});

router.post('/users', requirePermission('users:manage'), validateBody(createUserSchema), (req, res) => {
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
});

router.patch('/users/:id/role', requirePermission('users:manage'), validateBody(updateUserRoleSchema), (req, res) => {
  const user = dataStore.getState().users.find((u) => u.id === req.params.id);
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
});

router.patch('/users/:id', requirePermission('users:manage'), validateBody(updateUserStatusSchema), (req, res) => {
  const user = dataStore.getState().users.find((u) => u.id === req.params.id);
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
});

// --- Settings & Saved Filters ---
router.get('/settings', requirePermission('settings:read'), (req, res) => {
  const state = dataStore.getState();
  return sendSuccess(res, {
    systemSettings: state.settings,
    savedFilters: state.savedFilters.filter((f) => f.userId === req.user!.id),
  });
});

router.patch('/settings', requirePermission('settings:manage'), validateBody(updateSettingsSchema), (req, res) => {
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
});

router.post('/settings/saved-filters', requirePermission('settings:read'), validateBody(createSavedFilterSchema), (req, res) => {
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
});

router.delete('/settings/saved-filters/:id', requirePermission('settings:read'), (req, res) => {
  const state = dataStore.getState();
  const idx = state.savedFilters.findIndex((f) => f.id === req.params.id && f.userId === req.user!.id);
  if (idx === -1) return sendError(res, 404, 'NOT_FOUND', 'Saved filter not found');
  state.savedFilters.splice(idx, 1);
  return sendSuccess(res, { deleted: true });
});

// --- Audit Logs ---
router.get('/audit-logs', requirePermission('audit:read'), (_req, res) => {
  return sendSuccess(res, dataStore.getState().auditLogs.slice(0, 100));
});

export default router;
