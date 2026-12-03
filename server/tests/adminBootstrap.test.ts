import { describe, expect, it, vi } from 'vitest';
import {
  acquireAdminBootstrapLock,
  AdminBootstrapLockExecutor,
  readAdminBootstrapConfig,
} from '../src/integrations/adminBootstrap';

const validEnvironment = {
  NODE_ENV: 'development',
  USE_LOCAL_STORE: 'false',
  DATABASE_URL: 'postgresql://local_user:local_password@localhost:5432/urban_sentinel_dev',
  BOOTSTRAP_ADMIN_EMAIL: 'Admin@Example.test',
  BOOTSTRAP_ADMIN_NAME: 'Local Administrator',
  BOOTSTRAP_ADMIN_PASSWORD: 'a-local-test-password',
};

describe('admin bootstrap configuration', () => {
  it('normalizes the email and accepts only the local development target', () => {
    expect(readAdminBootstrapConfig(validEnvironment)).toMatchObject({
      databaseUrl: validEnvironment.DATABASE_URL,
      email: 'admin@example.test',
      fullName: 'Local Administrator',
      password: validEnvironment.BOOTSTRAP_ADMIN_PASSWORD,
    });
  });

  describe('admin bootstrap advisory lock', () => {
    it('executes the void-returning advisory lock through $executeRaw', async () => {
      const executeRaw = vi.fn<AdminBootstrapLockExecutor['$executeRaw']>().mockResolvedValue(1);

      await acquireAdminBootstrapLock({ $executeRaw: executeRaw });

      expect(executeRaw).toHaveBeenCalledOnce();
      expect(executeRaw.mock.calls[0][0].join('')).toBe(
        'SELECT pg_advisory_xact_lock(842017240312)',
      );
    });
  });

  it.each([
    { NODE_ENV: 'production' },
    { USE_LOCAL_STORE: 'true' },
    { DATABASE_URL: 'postgresql://localhost:5432/another_database' },
    { DATABASE_URL: 'postgresql://example.test:5432/urban_sentinel_dev' },
    { BOOTSTRAP_ADMIN_EMAIL: '' },
    { BOOTSTRAP_ADMIN_NAME: 'A' },
    { BOOTSTRAP_ADMIN_PASSWORD: 'too-short' },
  ])('rejects unsafe or incomplete configuration: %o', (overrides) => {
    expect(() => readAdminBootstrapConfig({ ...validEnvironment, ...overrides })).toThrow();
  });
});
