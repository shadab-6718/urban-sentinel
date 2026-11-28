export type RoleName =
  | 'SUPER_ADMIN'
  | 'POLICE_ADMIN'
  | 'INTELLIGENCE_ANALYST'
  | 'VERIFICATION_OFFICER'
  | 'READ_ONLY_VIEWER';

export type Permission =
  | 'dashboard:read'
  | 'incidents:read'
  | 'incidents:create'
  | 'incidents:update'
  | 'incidents:delete'
  | 'incidents:export'
  | 'incidents:verify'
  | 'geo:read'
  | 'geo:exact_coords'
  | 'analytics:read'
  | 'news:read'
  | 'news:sync'
  | 'alerts:read'
  | 'alerts:create'
  | 'alerts:manage'
  | 'statistics:read'
  | 'statistics:import'
  | 'notifications:read'
  | 'users:read'
  | 'users:manage'
  | 'settings:read'
  | 'settings:manage'
  | 'audit:read';

export const ROLE_PERMISSIONS: Record<RoleName, Permission[]> = {
  SUPER_ADMIN: [
    'dashboard:read',
    'incidents:read',
    'incidents:create',
    'incidents:update',
    'incidents:delete',
    'incidents:export',
    'incidents:verify',
    'geo:read',
    'geo:exact_coords',
    'analytics:read',
    'news:read',
    'news:sync',
    'alerts:read',
    'alerts:create',
    'alerts:manage',
    'statistics:read',
    'statistics:import',
    'notifications:read',
    'users:read',
    'users:manage',
    'settings:read',
    'settings:manage',
    'audit:read',
  ],
  POLICE_ADMIN: [
    'dashboard:read',
    'incidents:read',
    'incidents:create',
    'incidents:update',
    'incidents:export',
    'incidents:verify',
    'geo:read',
    'geo:exact_coords',
    'analytics:read',
    'news:read',
    'news:sync',
    'alerts:read',
    'alerts:create',
    'alerts:manage',
    'statistics:read',
    'statistics:import',
    'notifications:read',
    'users:read',
    'settings:read',
    'audit:read',
  ],
  INTELLIGENCE_ANALYST: [
    'dashboard:read',
    'incidents:read',
    'incidents:create',
    'incidents:update',
    'incidents:export',
    'geo:read',
    'geo:exact_coords',
    'analytics:read',
    'news:read',
    'news:sync',
    'alerts:read',
    'alerts:create',
    'alerts:manage',
    'statistics:read',
    'notifications:read',
    'settings:read',
  ],
  VERIFICATION_OFFICER: [
    'dashboard:read',
    'incidents:read',
    'incidents:update',
    'incidents:verify',
    'geo:read',
    'geo:exact_coords',
    'analytics:read',
    'news:read',
    'alerts:read',
    'statistics:read',
    'notifications:read',
    'settings:read',
  ],
  READ_ONLY_VIEWER: [
    'dashboard:read',
    'incidents:read',
    'geo:read',
    'analytics:read',
    'news:read',
    'alerts:read',
    'statistics:read',
    'notifications:read',
    'settings:read',
  ],
};

export function hasPermission(role: RoleName, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
