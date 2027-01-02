import 'dotenv/config';
import { z } from 'zod';

const envSchema = z
  .object({
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    JWT_SECRET: z.string().min(1, 'JWT_SECRET is required'),
    COOKIE_SECRET: z.string().min(1, 'COOKIE_SECRET is required'),
    PROXY_SECRET: z.string().optional(),
    FRONTEND_ORIGIN: z.string().url('FRONTEND_ORIGIN must be a valid URL'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    TRUST_PROXY: z.coerce.number().int().min(0).optional(),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60_000),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
    PG_POOL_MAX: z.coerce.number().int().positive().default(20),
    PG_IDLE_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
    PG_CONNECTION_TIMEOUT_MS: z.coerce.number().int().positive().default(5_000),
    PG_STATEMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
    /** Without a key, photo reading is reported as unavailable and manual entry still works. */
    GEMINI_API_KEY: z.string().trim().optional(),
    GEMINI_MODEL: z.string().trim().min(1).default('gemini-flash-latest'),
    GEMINI_FALLBACK_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
    RESTOCK_NIGHTLY_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    RESTOCK_NIGHTLY_HOUR: z.coerce.number().int().min(0).max(23).default(2),
    /** Under 90, the legal limit; 60 also lets the 30 days of backups run out in time. */
    CLOSED_BUSINESS_RETENTION_DAYS: z.coerce.number().int().min(1).max(89).default(60),
    APP_ENV: z.enum(['local', 'staging', 'production']).default('local'),
    /** Git commit of the running build. Render sets RENDER_GIT_COMMIT by itself. */
    APP_VERSION: z
      .string()
      .trim()
      .default(process.env.RENDER_GIT_COMMIT || 'dev'),
    SENTRY_DSN: z.union([z.literal(''), z.string().url()]).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (data.JWT_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message: 'JWT_SECRET must be at least 32 characters in production',
        });
      }
      if (data.COOKIE_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['COOKIE_SECRET'],
          message: 'COOKIE_SECRET must be at least 32 characters in production',
        });
      }
      if (!data.PROXY_SECRET || data.PROXY_SECRET.trim().length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['PROXY_SECRET'],
          message: 'PROXY_SECRET must be at least 32 characters in production',
        });
      }
    }
  })
  .transform((data) => ({
    ...data,
    TRUST_PROXY: data.TRUST_PROXY ?? (data.NODE_ENV === 'production' ? 2 : 0),
  }));

export type Env = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(rawEnv);

  if (!parsed.success) {
    const formatted = parsed.error.flatten().fieldErrors;
    throw new Error(`Invalid environment variables: ${JSON.stringify(formatted)}`);
  }

  return parsed.data;
}

export const env: Env = parseEnv();
