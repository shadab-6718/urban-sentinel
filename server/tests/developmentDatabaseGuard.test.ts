import { describe, expect, it } from 'vitest';
import { assertDevelopmentDatabaseUrl } from '../src/integrations/developmentDatabaseGuard';

describe('cleaned dataset import database safety', () => {
  it.each([
    'postgresql://localhost:5432/urban_sentinel_dev',
    'postgres://127.0.0.1:5432/urban_sentinel_dev',
    'postgresql://[::1]:5432/urban_sentinel_dev',
  ])('allows loopback development database URLs (%s)', (url) => {
    expect(() => assertDevelopmentDatabaseUrl(url)).not.toThrow();
  });

  it.each([
    undefined,
    'not a URL',
    'mysql://localhost:3306/urban_sentinel_dev',
    'postgresql://localhost:5432/urban_sentinel_prod',
    'postgresql://db.example.com:5432/urban_sentinel_dev',
  ])('rejects unsafe import targets (%s)', (url) => {
    expect(() => assertDevelopmentDatabaseUrl(url)).toThrow();
  });
});
