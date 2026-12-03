import { describe, expect, it } from 'vitest';
import { envSchema } from '../src/config/env';

const validProductionEnvironment = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://localhost:5432/urban_sentinel_dev',
  USE_LOCAL_STORE: 'false',
  JWT_SECRET: 'x'.repeat(64),
};

const validPersistentDevelopmentEnvironment = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://localhost:5432/urban_sentinel_dev',
  USE_LOCAL_STORE: 'false',
  JWT_SECRET: 'x'.repeat(64),
};

describe('environment validation', () => {
  it('accepts explicit persistent storage and a strong JWT secret', () => {
    expect(envSchema.safeParse(validProductionEnvironment).success).toBe(true);
    expect(envSchema.safeParse(validPersistentDevelopmentEnvironment).success).toBe(true);
  });

  it('rejects missing persistence configuration, demo storage, placeholders, and weak JWT secrets', () => {
    for (const invalidEnvironment of [
      { ...validProductionEnvironment, DATABASE_URL: undefined },
      { ...validProductionEnvironment, USE_LOCAL_STORE: undefined },
      { ...validProductionEnvironment, USE_LOCAL_STORE: 'true' },
      { ...validProductionEnvironment, JWT_SECRET: undefined },
      { ...validProductionEnvironment, JWT_SECRET: 'too-short-for-production' },
      { ...validProductionEnvironment, JWT_SECRET: 'REPLACE_WITH_A_RANDOM_SECRET_OF_AT_LEAST_32_CHARACTERS' },
      { ...validProductionEnvironment, DATABASE_URL: 'postgresql://user:REPLACE_WITH_PASSWORD@localhost:5432/urban_sentinel_dev' },
    ]) {
      expect(envSchema.safeParse(invalidEnvironment).success).toBe(false);
    }
  });

  it('requires real PostgreSQL and JWT credentials when persistent storage is requested in development', () => {
    for (const invalidEnvironment of [
      { ...validPersistentDevelopmentEnvironment, DATABASE_URL: undefined },
      {
      ...validPersistentDevelopmentEnvironment,
      DATABASE_URL: 'postgresql://user:REPLACE_WITH_PASSWORD@localhost:5432/urban_sentinel_dev',
      },
      { ...validPersistentDevelopmentEnvironment, JWT_SECRET: undefined },
      { ...validPersistentDevelopmentEnvironment, JWT_SECRET: 'REPLACE_WITH_A_RANDOM_SECRET_THAT_IS_LONG_ENOUGH' },
      { ...validPersistentDevelopmentEnvironment, JWT_SECRET: 'too-short' },
    ]) {
      expect(envSchema.safeParse(invalidEnvironment).success).toBe(false);
    }
  });

  it('allows an explicit local demo store without persistent database credentials', () => {
    expect(envSchema.safeParse({
      NODE_ENV: 'development',
      USE_LOCAL_STORE: 'true',
    }).success).toBe(true);
  });
});
