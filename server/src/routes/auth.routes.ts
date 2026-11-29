import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { ROLE_PERMISSIONS } from '../config/rbac';
import { asyncHandler } from '../middleware/asyncHandler';
import { authenticate, signAuthToken } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { dataStore } from '../repositories/dataStore';
import { sendError, sendSuccess } from '../utils/formatters';
import { loginSchema, recoverSchema, updateProfileSchema } from '../validators/schemas';

const router = Router();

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

router.post('/recover', validateBody(recoverSchema), (req, res) => {
  const { email } = req.body as { email: string };
  return sendSuccess(res, {
    message: `If an account exists for ${email}, password recovery instructions have been queued (configure Supabase Auth SMTP in production).`,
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
        ...(phone !== undefined ? { phone } : {}),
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
