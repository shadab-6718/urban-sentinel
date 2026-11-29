import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { hasPermission, Permission, RoleName } from '../config/rbac';
import { dataStore } from '../repositories/dataStore';
import { AuthUser } from '../types';
import { sendError } from '../utils/formatters';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export interface TokenPayload {
  sub: string;
  email: string;
  role: RoleName;
}

export function signAuthToken(user: AuthUser): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    env.JWT_SECRET,
    { expiresIn: '12h' }
  );
}

export function verifyAuthToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, env.JWT_SECRET) as TokenPayload;
  } catch {
    if (env.SUPABASE_JWT_SECRET) {
      try {
        const sb = jwt.verify(token, env.SUPABASE_JWT_SECRET) as { sub: string; email?: string };
        const matched = dataStore.getState().users.find((u) => u.email === sb.email);
        if (matched) {
          return { sub: matched.id, email: matched.email, role: matched.role };
        }
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return sendError(res, 401, 'UNAUTHORIZED', 'Authentication token is required');
  }
  const token = header.slice(7).trim();
  const payload = verifyAuthToken(token);
  if (!payload) {
    return sendError(res, 401, 'INVALID_TOKEN', 'Invalid or expired authentication token');
  }

  if (dataStore.prisma) {
    void dataStore.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { role: { select: { name: true } } },
    }).then((user) => {
      if (!user || !user.isActive) {
        sendError(res, 401, 'ACCOUNT_INACTIVE', 'User account is inactive or not found');
        return;
      }

      req.user = {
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
      next();
    }).catch(next);
    return;
  }

  const user = dataStore.getState().users.find((u) => u.id === payload.sub);
  if (!user || !user.isActive) {
    return sendError(res, 401, 'ACCOUNT_INACTIVE', 'User account is inactive or not found');
  }

  req.user = {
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
  return next();
}

export function requirePermission(permission: Permission) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return sendError(res, 401, 'UNAUTHORIZED', 'Authentication required');
    }
    if (!hasPermission(req.user.role, permission)) {
      return sendError(
        res,
        403,
        'FORBIDDEN',
        `Role ${req.user.role} lacks permission: ${permission}`
      );
    }
    return next();
  };
}

export function requireRoles(...roles: RoleName[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return sendError(res, 401, 'UNAUTHORIZED', 'Authentication required');
    }
    if (!roles.includes(req.user.role)) {
      return sendError(res, 403, 'FORBIDDEN', 'Insufficient role privileges');
    }
    return next();
  };
}
