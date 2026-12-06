import dotenv from 'dotenv';
import { z } from 'zod';

// Load the root .env file for local development. Production environments should
// provide variables through the process environment instead.
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_HOST: z.string().min(1).default('127.0.0.1'),
  API_PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  DATABASE_URL: z.string().url('DATABASE_URL must be a valid PostgreSQL connection URL').default('postgresql://postgres:postgres@127.0.0.1:5432/worksphere'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  DB_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1_000).default(30_000),
  DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(1_000).default(5_000),
  DB_SSL: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  CORS_ORIGINS: z.string().default('http://localhost:3000,http://127.0.0.1:3000'),
  APP_BASE_URL: z.string().url().default('http://localhost:3000'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must contain at least 32 characters').default('local-development-only-change-this-secret-before-deploying'),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(86_400).default(900),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  ANALYTICS_SERVICE_URL: z.string().url().default('http://127.0.0.1:8000/api/v1'),
  ANALYTICS_SERVICE_TOKEN: z.string().refine((value) => value === '' || value.length >= 32, 'ANALYTICS_SERVICE_TOKEN must be empty or at least 32 characters').default(''),
  RESEND_API_KEY: z.string().default(''),
  EMAIL_FROM: z.string().default(''),
  SUPABASE_URL: z.string().url().or(z.literal('')).default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().default(''),
  SUPABASE_STORAGE_BUCKET: z.string().default('worksphere-files'),
  MAX_UPLOAD_BYTES: z.coerce.number().int().min(1024).max(52_428_800).default(25 * 1024 * 1024),
  INBOUND_WEBHOOK_SECRET: z.string().refine((value) => value === '' || value.length >= 32, 'INBOUND_WEBHOOK_SECRET must be empty or at least 32 characters').default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  throw new Error(`Invalid WorkSphere API environment:\n${issues}`);
}

if (parsed.success && parsed.data.NODE_ENV === 'production') {
  if (parsed.data.JWT_ACCESS_SECRET === 'local-development-only-change-this-secret-before-deploying' || parsed.data.JWT_ACCESS_SECRET.startsWith('replace-with-')) {
    throw new Error('JWT_ACCESS_SECRET must be explicitly configured in production.');
  }
  if (parsed.data.DATABASE_URL === 'postgresql://postgres:postgres@127.0.0.1:5432/worksphere') {
    throw new Error('DATABASE_URL must be explicitly configured in production.');
  }
  if (parsed.data.APP_BASE_URL === 'http://localhost:3000') {
    throw new Error('APP_BASE_URL must be explicitly configured in production.');
  }
}

export const env = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};

export type AppEnvironment = typeof env;
