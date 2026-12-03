import { randomBytes } from 'crypto';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const DEVELOPMENT_JWT_SECRET = randomBytes(32).toString('hex');

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z
    .string()
    .url()
    .refine((value) => ['postgres:', 'postgresql:'].includes(new URL(value).protocol), {
      message: 'DATABASE_URL must use PostgreSQL.',
    })
    .optional(),
  USE_LOCAL_STORE: z.enum(['true', 'false']).optional(),
  JWT_SECRET: z.string().min(16).optional(),
  SUPABASE_URL: z.string().optional(),
  SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_JWT_SECRET: z.string().optional(),
  NEWSDATA_API_KEY: z.string().optional(),
  GNEWS_API_KEY: z.string().optional(),
  NEWSAPI_KEY: z.string().optional(),
  OPEN_METEO_BASE_URL: z.string().default('https://api.open-meteo.com/v1/forecast'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
}).superRefine((configuration, context) => {
  const usesPersistentStore = configuration.NODE_ENV === 'production'
    || configuration.USE_LOCAL_STORE === 'false'
    || (Boolean(configuration.DATABASE_URL) && configuration.USE_LOCAL_STORE !== 'true');

  if (usesPersistentStore && !configuration.DATABASE_URL) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['DATABASE_URL'],
      message: 'A PostgreSQL DATABASE_URL is required when persistent storage is enabled.',
    });
  } else if (
    usesPersistentStore
    && configuration.DATABASE_URL
    && /REPLACE_WITH|YOUR_PASSWORD|CHANGE_ME/i.test(configuration.DATABASE_URL)
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['DATABASE_URL'],
      message: 'Replace all DATABASE_URL placeholders before enabling persistent storage.',
    });
  }
  if (configuration.NODE_ENV === 'production' && configuration.USE_LOCAL_STORE !== 'false') {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['USE_LOCAL_STORE'],
      message: 'USE_LOCAL_STORE must be explicitly set to false in production.',
    });
  }
  if (
    usesPersistentStore
    && (
      !configuration.JWT_SECRET
      || configuration.JWT_SECRET.length < 32
      || /REPLACE_WITH|YOUR_|CHANGE_ME/i.test(configuration.JWT_SECRET)
    )
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['JWT_SECRET'],
      message: 'Persistent storage requires an explicit JWT_SECRET of at least 32 non-placeholder characters.',
    });
  }
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  USE_LOCAL_STORE: parsed.data.USE_LOCAL_STORE === 'true',
  JWT_SECRET: parsed.data.JWT_SECRET ?? DEVELOPMENT_JWT_SECRET,
  isLocalStore: parsed.data.USE_LOCAL_STORE === 'true'
    || (!parsed.data.USE_LOCAL_STORE && !parsed.data.DATABASE_URL),
};
