export type RoleName =
  | 'SUPER_ADMIN'
  | 'POLICE_ADMIN'
  | 'INTELLIGENCE_ANALYST'
  | 'VERIFICATION_OFFICER'
  | 'READ_ONLY_VIEWER'
  | 'CITIZEN';

export type Permission =
  | 'dashboard:read'
  | 'incidents:read'
  | 'incidents:create'
  | 'incidents:update'
  | 'incidents:delete'
  | 'incidents:export'
  | 'incidents:verify'
  | 'citizen_reports:read'
  | 'citizen_reports:manage'
  | 'citizen:portal'
  | 'citizen:reports:create'
  | 'citizen:reports:read_own'
  | 'public:read'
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
    'citizen_reports:read',
    'citizen_reports:manage',
    'public:read',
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
    'citizen_reports:read',
    'citizen_reports:manage',
    'public:read',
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
    'citizen_reports:read',
    'citizen_reports:manage',
    'public:read',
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
    'citizen_reports:read',
    'citizen_reports:manage',
    'public:read',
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
    'citizen_reports:read',
    'public:read',
    'geo:read',
    'analytics:read',
    'news:read',
    'alerts:read',
    'statistics:read',
    'notifications:read',
    'settings:read',
  ],
  CITIZEN: [
    'citizen:portal',
    'citizen:reports:create',
    'citizen:reports:read_own',
    'public:read',
    'notifications:read',
    'settings:read',
  ],
};

export function hasPermission(role: RoleName, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function isCitizenRole(role: string | undefined | null): boolean {
  return role === 'CITIZEN';
}

export function isAdminOrStaffRole(role: string | undefined | null): boolean {
  return Boolean(role && role !== 'CITIZEN' && Object.prototype.hasOwnProperty.call(ROLE_PERMISSIONS, role));
}
