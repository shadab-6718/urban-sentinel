import { z } from 'zod';
import { assertDevelopmentDatabaseUrl } from './developmentDatabaseGuard';

export interface AdminBootstrapConfig {
  databaseUrl: string;
  email: string;
  fullName: string;
  password: string;
}

export interface AdminBootstrapLockExecutor {
  $executeRaw(query: TemplateStringsArray): Promise<number>;
}

export async function acquireAdminBootstrapLock(
  transaction: AdminBootstrapLockExecutor,
): Promise<void> {
  await transaction.$executeRaw`SELECT pg_advisory_xact_lock(842017240312)`;
}

export function readAdminBootstrapConfig(
  source: Record<string, string | undefined>,
): AdminBootstrapConfig {
  if (source.NODE_ENV !== 'development') {
    throw new Error('Administrator bootstrap is restricted to NODE_ENV=development.');
  }
  if (source.USE_LOCAL_STORE !== 'false') {
    throw new Error('Administrator bootstrap requires USE_LOCAL_STORE=false.');
  }

  const databaseUrl = source.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required for administrator bootstrap.');
  }
  assertDevelopmentDatabaseUrl(databaseUrl);

  const email = source.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const fullName = source.BOOTSTRAP_ADMIN_NAME?.trim();
  const password = source.BOOTSTRAP_ADMIN_PASSWORD;

  if (!email || !z.string().email().safeParse(email).success) {
    throw new Error('Set BOOTSTRAP_ADMIN_EMAIL to a valid email address.');
  }
  if (!fullName || fullName.length < 2 || fullName.length > 120) {
    throw new Error('Set BOOTSTRAP_ADMIN_NAME to a name between 2 and 120 characters.');
  }
  if (!password || password.length < 12) {
    throw new Error('Set BOOTSTRAP_ADMIN_PASSWORD to a password of at least 12 characters.');
  }

  return { databaseUrl, email, fullName, password };
}
