import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:3000'),
  PUBLIC_APP_URL: z.string().min(1).default('http://localhost:3000'),
  DATABASE_URL: z.string().optional().default(''),
  ADAPTION_API_KEY: z.string().default(''),
  ADAPTION_BASE_URL: z
    .string()
    .url()
    .default('https://api.prod.adaptionlabs.ai/api/v1'),
  ADAPTION_MODEL: z.string().min(1).default('deepseek-v4-flash'),
  ADAPTION_VISION_MODEL: z.string().min(1).default('gemma-4-31b-it'),
  ADAPTION_VISION_FALLBACK_MODEL: z.string().optional().default(''),
  ADAPTION_TIMEOUT_MS: z.coerce.number().int().positive().default(60000),
  FIRECRAWL_API_KEY: z.string().optional().default(''),
  FIRECRAWL_BASE_URL: z.string().url().default('https://api.firecrawl.dev'),
  SARVAM_API_KEY: z.string().default(''),
  SARVAM_STT_MODEL: z.string().min(1).default('saaras:v4'),
  SESSION_SECRET: z
    .string()
    .min(16)
    .default('dev_only_briefready_session_secret_change_me'),
  CLARITY_LINK_TTL_DAYS: z.coerce.number().int().positive().default(7),
  AUDIT_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  AUDIT_RATE_LIMIT_WINDOW_MIN: z.coerce.number().int().positive().default(15),
  AI_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(60),
  AI_RATE_LIMIT_WINDOW_MIN: z.coerce.number().int().positive().default(10),
  CLARITY_SUBMIT_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
  CLARITY_SUBMIT_RATE_LIMIT_WINDOW_MIN: z.coerce.number().int().positive().default(10),
  MAX_UPLOAD_FILE_MB: z.coerce.number().positive().default(5),
  MAX_UPLOAD_FILES: z.coerce.number().int().positive().default(3),
  MAX_AUDIO_DURATION_SEC: z.coerce.number().positive().default(60)
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(source: Record<string, string | undefined> = process.env): AppEnv {
  const parsed = envSchema.parse(source);
  if (parsed.NODE_ENV === 'production') {
    if (!source.VERCEL && !source.DATABASE_URL && !source.PGDATABASE) {
      throw new Error('DATABASE_URL (or PG* PostgreSQL env vars) is required in production.');
    }
    if (!source.ADAPTION_API_KEY) {
      throw new Error('ADAPTION_API_KEY is required in production.');
    }
    if (
      !source.SESSION_SECRET ||
      source.SESSION_SECRET === 'dev_only_briefready_session_secret_change_me'
    ) {
      throw new Error('A strong SESSION_SECRET is required in production.');
    }
  }
  return parsed;
}

export const env = loadEnv();
