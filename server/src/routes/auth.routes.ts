import crypto from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { ROLE_PERMISSIONS } from '../config/rbac';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, signAuthToken } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { dataStore } from '../repositories/dataStore';
import { sendError, sendSuccess } from '../utils/formatters';
import { loginSchema, recoverSchema, registerCitizenSchema, updateProfileSchema } from '../validators/schemas';

const router = Router();

router.post('/register', validateBody(registerCitizenSchema), asyncHandler(async (req, res) => {
  const body = req.body as {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    assignedDistrictId?: string | null;
  };
  const normalizedEmail = body.email.trim().toLowerCase();
  const normalizedPhone = body.phone?.trim() || null;

  if (dataStore.prisma) {
    const existing = await dataStore.prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) {
      return sendError(res, 409, 'DUPLICATE_EMAIL', 'An account with this email already exists');
    }

    const citizenRole = await dataStore.prisma.role.upsert({
      where: { name: 'CITIZEN' },
      update: { permissions: ROLE_PERMISSIONS.CITIZEN },
      create: {
        name: 'CITIZEN',
        description: 'CITIZEN role for URBAN SENTINEL public safety portal',
        permissions: ROLE_PERMISSIONS.CITIZEN,
      },
    });

    let validDistrictId: string | null = null;
    if (body.assignedDistrictId) {
      const dist = await dataStore.prisma.district.findUnique({
        where: { id: body.assignedDistrictId },
        select: { id: true },
      });
      validDistrictId = dist?.id ?? null;
    }

    const user = await dataStore.prisma.user.create({
      data: {
        email: normalizedEmail,
        fullName: body.fullName.trim(),
        passwordHash: await bcrypt.hash(body.password, 10),
        phone: normalizedPhone,
        roleId: citizenRole.id,
        assignedDistrictId: validDistrictId,
        isActive: true,
        themePreference: 'light',
      },
      include: { role: { select: { name: true } } },
    });

    const authUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      badgeNumber: user.badgeNumber,
      phone: user.phone,
      role: user.role.name,
      assignedDistrictId: user.assignedDistrictId,
      isActive: user.isActive,
      themePreference: user.themePreference,
    };
    const token = signAuthToken(authUser);

    await dataStore.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'CITIZEN_REGISTERED',
        entityType: 'AUTH',
        entityId: user.id,
        details: { role: 'CITIZEN' },
        ipAddress: req.ip,
      },
    });

    return sendSuccess(
      res,
      {
        token,
        user: authUser,
        permissions: ROLE_PERMISSIONS.CITIZEN,
      },
      {},
      201
    );
  }

  const state = dataStore.getState();
  if (state.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    return sendError(res, 409, 'DUPLICATE_EMAIL', 'An account with this email already exists');
  }
  const now = new Date().toISOString();
  const created = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    email: normalizedEmail,
    fullName: body.fullName.trim(),
    badgeNumber: null,
    phone: normalizedPhone,
    role: 'CITIZEN' as const,
    assignedDistrictId: body.assignedDistrictId ?? null,
    isActive: true,
    themePreference: 'light',
    passwordHash: bcrypt.hashSync(body.password, 8),
    createdAt: now,
    updatedAt: now,
  };
  state.users.push(created);

  const authUser = {
    id: created.id,
    email: created.email,
    fullName: created.fullName,
    badgeNumber: created.badgeNumber,
    phone: created.phone,
    role: created.role,
    assignedDistrictId: created.assignedDistrictId,
    isActive: created.isActive,
    themePreference: created.themePreference,
  };
  const token = signAuthToken(authUser);
  dataStore.addAuditLog({
    userId: created.id,
    userName: created.fullName,
    action: 'CITIZEN_REGISTERED',
    entityType: 'AUTH',
    entityId: created.id,
    details: { role: 'CITIZEN' },
    ipAddress: req.ip,
  });

  return sendSuccess(
    res,
    {
      token,
      user: authUser,
      permissions: ROLE_PERMISSIONS.CITIZEN,
    },
    {},
    201
  );
}));

router.post('/login', validateBody(loginSchema), asyncHandler(async (req, res) => {
  const { email, password } = req.body as { email: string; password: string };
  if (dataStore.prisma) {
    const user = await dataStore.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      include: { role: { select: { name: true } } },
    });
    if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
      return sendError(res, 401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }
    if (!user.isActive) {
      return sendError(res, 403, 'ACCOUNT_DISABLED', 'Your account has been deactivated by an administrator');
    }

    const authUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      badgeNumber: user.badgeNumber,
      phone: user.phone,
      role: user.role.name,
      assignedDistrictId: user.assignedDistrictId,
      isActive: user.isActive,
      themePreference: user.themePreference,
    };
    const token = signAuthToken(authUser);
    await dataStore.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'USER_LOGIN',
        entityType: 'AUTH',
        entityId: user.id,
        details: { role: user.role.name },
        ipAddress: req.ip,
      },
    });

    return sendSuccess(res, {
      token,
      user: authUser,
      permissions: ROLE_PERMISSIONS[user.role.name],
    });
  }

  const user = dataStore.getState().users.find((u) => u.email.toLowerCase() === email.toLowerCase());

  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    return sendError(res, 401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }
  if (!user.isActive) {
    return sendError(res, 403, 'ACCOUNT_DISABLED', 'Your account has been deactivated by an administrator');
  }

  const authUser = {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    badgeNumber: user.badgeNumber,
    phone: user.phone,
    role: user.role,
    assignedDistrictId: user.assignedDistrictId,
    isActive: user.isActive,
    themePreference: user.themePreference,
  };
  const token = signAuthToken(authUser);

  dataStore.addAuditLog({
    userId: user.id,
    userName: user.fullName,
    action: 'USER_LOGIN',
    entityType: 'AUTH',
    entityId: user.id,
    details: { role: user.role },
    ipAddress: req.ip,
  });

  return sendSuccess(res, {
    token,
    user: authUser,
    permissions: ROLE_PERMISSIONS[user.role],
  });
}));

router.post('/logout', authenticate, asyncHandler(async (req, res) => {
  if (req.user) {
    if (dataStore.prisma) {
      await dataStore.prisma.auditLog.create({
        data: {
          userId: req.user.id,
          action: 'USER_LOGOUT',
          entityType: 'AUTH',
          entityId: req.user.id,
          ipAddress: req.ip,
        },
      });
    }
    dataStore.addAuditLog({
      userId: req.user.id,
      userName: req.user.fullName,
      action: 'USER_LOGOUT',
      entityType: 'AUTH',
      entityId: req.user.id,
      ipAddress: req.ip,
    });
  }
  return sendSuccess(res, { loggedOut: true });
}));

router.post('/recover', validateBody(recoverSchema), (_req, res) => {
  return sendSuccess(res, {
    message: 'Password recovery is not configured. Contact your administrator for assistance.',
  });
});

router.get('/me', authenticate, (req, res) => {
  return sendSuccess(res, {
    user: req.user,
    permissions: req.user ? ROLE_PERMISSIONS[req.user.role] : [],
  });
});

router.patch('/me', authenticate, validateBody(updateProfileSchema), asyncHandler(async (req, res) => {
  if (dataStore.prisma) {
    const { fullName, phone, themePreference } = req.body as {
      fullName?: string;
      phone?: string;
      themePreference?: string;
    };
    const user = await dataStore.prisma.user.update({
      where: { id: req.user!.id },
      data: {
        ...(fullName !== undefined ? { fullName } : {}),
        ...(phone !== undefined ? { phone: phone ? phone : null } : {}),
        ...(themePreference !== undefined ? { themePreference } : {}),
      },
      include: { role: { select: { name: true } } },
    });
    return sendSuccess(res, {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      badgeNumber: user.badgeNumber,
      phone: user.phone,
      role: user.role.name,
      assignedDistrictId: user.assignedDistrictId,
      isActive: user.isActive,
      themePreference: user.themePreference,
    });
  }

  const user = dataStore.getState().users.find((u) => u.id === req.user!.id);
  if (!user) return sendError(res, 404, 'NOT_FOUND', 'User not found');

  const { fullName, phone, themePreference } = req.body as {
    fullName?: string;
    phone?: string;
    themePreference?: string;
  };
  if (fullName) user.fullName = fullName;
  if (phone) user.phone = phone;
  if (themePreference) user.themePreference = themePreference;
  user.updatedAt = new Date().toISOString();

  return sendSuccess(res, {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    badgeNumber: user.badgeNumber,
    phone: user.phone,
    role: user.role,
    assignedDistrictId: user.assignedDistrictId,
    isActive: user.isActive,
    themePreference: user.themePreference,
  });
}));

export default router;
