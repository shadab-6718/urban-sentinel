import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { hasPermission, Permission, ROLE_PERMISSIONS, RoleName } from '../config/rbac';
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

function isRoleName(role: string): role is RoleName {
  return Object.prototype.hasOwnProperty.call(ROLE_PERMISSIONS, role);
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
    const payload = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
    if (
      typeof payload.sub === 'string'
      && typeof payload.email === 'string'
      && typeof payload.role === 'string'
      && isRoleName(payload.role)
    ) {
      return { sub: payload.sub, email: payload.email, role: payload.role };
    }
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
  }
  return null;
}

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return sendError(res, 401, 'UNAUTHENTICATED', 'Authentication is required.');
  }

  const payload = verifyAuthToken(header.slice(7).trim());
  if (!payload) {
    return sendError(res, 401, 'INVALID_TOKEN', 'The authentication token is invalid or expired.');
  }

  try {
    if (dataStore.prisma) {
      const user = await dataStore.prisma.user.findUnique({
        where: { id: payload.sub },
        include: { role: { select: { name: true } } },
      });
      if (!user || !isRoleName(user.role.name)) {
        return sendError(res, 401, 'INVALID_TOKEN', 'The authentication token is invalid or expired.');
      }
      if (!user.isActive) {
        return sendError(res, 403, 'ACCOUNT_DISABLED', 'This account has been deactivated.');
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
    } else {
      const user = dataStore.getState().users.find((candidate) => candidate.id === payload.sub);
      if (!user || !user.isActive) {
        return sendError(res, 401, 'INVALID_TOKEN', 'The authentication token is invalid or expired.');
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
    }
  } catch (error) {
    return next(error);
  }

  return next();
}

export function requirePermission(permission: Permission) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return sendError(res, 401, 'UNAUTHENTICATED', 'Authentication is required.');
    if (!hasPermission(req.user.role, permission)) {
      return sendError(res, 403, 'FORBIDDEN', 'You do not have permission to perform this action.');
    }
    return next();
  };
}

export function requireRoles(...roles: RoleName[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return sendError(res, 401, 'UNAUTHENTICATED', 'Authentication is required.');
    if (!roles.includes(req.user.role)) {
      return sendError(res, 403, 'FORBIDDEN', 'Your role is not permitted to perform this action.');
    }
    return next();
  };
}
