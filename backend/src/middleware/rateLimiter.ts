import type { NextFunction, Request, RequestHandler, Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { env } from '../config/env.js';
import { getPool, type DbQueryClient } from '../db/pool.js';
import { getAuthUserIdFromRequest } from './session.js';

export interface PersistentRateLimiterOptions {
  prefix: string;
  windowMinutes: number;
  max: number;
  code: string;
  message: string;
  keyGenerator?: (req: Request) => string;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  hitCount: number;
  remaining: number;
  retryAfterSeconds: number;
}

function shouldUsePostgresLimiter(): boolean {
  return (
    process.env.NODE_ENV !== 'test' &&
    Boolean(process.env.DATABASE_URL || process.env.PGDATABASE)
  );
}

function isLocalDevBypass(req: Request): boolean {
  if (process.env.NODE_ENV !== 'development') return false;
  if (req.header('x-test-rate-limit') === '1') return false;
  const ip = req.ip ?? req.socket?.remoteAddress ?? '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

export const RATE_LIMIT_UPSERT_SQL = `INSERT INTO rate_limit_buckets (bucket_key, window_start, hit_count)
VALUES ($1, NOW(), 1)
ON CONFLICT (bucket_key) DO UPDATE SET
  window_start = CASE
    WHEN rate_limit_buckets.window_start <= NOW() - ($2::bigint * INTERVAL '1 millisecond') THEN NOW()
    ELSE rate_limit_buckets.window_start
  END,
  hit_count = CASE
    WHEN rate_limit_buckets.window_start <= NOW() - ($2::bigint * INTERVAL '1 millisecond') THEN 1
    ELSE rate_limit_buckets.hit_count + 1
  END
RETURNING hit_count, window_start`;

const ENSURE_RATE_LIMIT_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key   TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL,
  hit_count    INTEGER NOT NULL
);`;

export async function executePostgresRateLimitCheck(
  queryable: DbQueryClient,
  bucketKey: string,
  windowMs: number,
  max: number,
  nowMs: number = Date.now()
): Promise<RateLimitCheckResult> {
  let result;
  try {
    result = await queryable.query<{ hit_count: number; window_start: Date | string }>(
      RATE_LIMIT_UPSERT_SQL,
      [bucketKey, windowMs]
    );
  } catch (err) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === '42P01') {
      await queryable.query(ENSURE_RATE_LIMIT_TABLE_SQL);
      result = await queryable.query<{ hit_count: number; window_start: Date | string }>(
        RATE_LIMIT_UPSERT_SQL,
        [bucketKey, windowMs]
      );
    } else {
      throw err;
    }
  }

  const row = result.rows[0];
  const hitCount = Number(row?.hit_count ?? 1);
  const remaining = Math.max(0, max - hitCount);
  const windowStartMs = row?.window_start ? new Date(row.window_start).getTime() : nowMs;
  const retryAfterSeconds = Math.max(1, Math.ceil((windowStartMs + windowMs - nowMs) / 1000));

  return {
    allowed: hitCount <= max,
    hitCount,
    remaining,
    retryAfterSeconds
  };
}

export function createPersistentRateLimiter(options: PersistentRateLimiterOptions): RequestHandler {
  const windowMs = options.windowMinutes * 60 * 1000;

  if (!shouldUsePostgresLimiter()) {
    return rateLimit({
      windowMs,
      max: options.max,
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => req.method === 'OPTIONS' || isLocalDevBypass(req),
      ...(options.keyGenerator ? { keyGenerator: options.keyGenerator } : {}),
      handler: (_req, res) => {
        res.setHeader('Retry-After', String(options.windowMinutes * 60));
        res.status(429).json({
          error: {
            code: options.code,
            message: options.message,
            details: null
          }
        });
      }
    });
  }

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (req.method === 'OPTIONS' || isLocalDevBypass(req)) {
      next();
      return;
    }

    try {
      const rawKey = options.keyGenerator
        ? options.keyGenerator(req)
        : (() => {
            const uid = getAuthUserIdFromRequest(req);
            return uid ? `user:${uid}` : `ip:${ipKeyGenerator(req.ip ?? '127.0.0.1')}`;
          })();
      const bucketKey = `${options.prefix}:${rawKey}`;
      const check = await executePostgresRateLimitCheck(getPool(), bucketKey, windowMs, options.max);

      res.setHeader('RateLimit-Limit', String(options.max));
      res.setHeader('RateLimit-Remaining', String(check.remaining));

      if (!check.allowed) {
        res.setHeader('Retry-After', String(check.retryAfterSeconds));
        res.status(429).json({
          error: {
            code: options.code,
            message: options.message,
            details: null
          }
        });
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

export function createAuditRateLimiter(overrides?: { max?: number; windowMinutes?: number }) {
  return createPersistentRateLimiter({
    prefix: 'audit',
    windowMinutes: overrides?.windowMinutes ?? env.AUDIT_RATE_LIMIT_WINDOW_MIN,
    max: overrides?.max ?? env.AUDIT_RATE_LIMIT_MAX,
    code: 'AUDIT_RATE_LIMIT_EXCEEDED',
    message: 'Too many brief audit requests. Please wait a few minutes and try again.'
  });
}

export function createClaritySubmitRateLimiter(overrides?: {
  max?: number;
  windowMinutes?: number;
}) {
  return createPersistentRateLimiter({
    prefix: 'clarity_submit',
    windowMinutes: overrides?.windowMinutes ?? env.CLARITY_SUBMIT_RATE_LIMIT_WINDOW_MIN,
    max: overrides?.max ?? env.CLARITY_SUBMIT_RATE_LIMIT_MAX,
    code: 'CLARITY_SUBMIT_RATE_LIMIT_EXCEEDED',
    message: 'Too many Clarity Link submissions. Please wait a few minutes and try again.',
    keyGenerator: (req: Request) => {
      const token = String(req.params.token ?? 'unknown');
      return `${token}:${ipKeyGenerator(req.ip ?? '127.0.0.1')}`;
    }
  });
}

export function createAuthRateLimiter(overrides?: { max?: number; windowMinutes?: number }) {
  return createPersistentRateLimiter({
    prefix: 'auth',
    windowMinutes: overrides?.windowMinutes ?? 15,
    max: overrides?.max ?? 30,
    code: 'AUTH_RATE_LIMIT_EXCEEDED',
    message: 'Too many authentication attempts. Please wait a few minutes and try again.',
    keyGenerator: (req: Request) => {
      const uid = getAuthUserIdFromRequest(req);
      return uid ? `user:${uid}` : `ip:${ipKeyGenerator(req.ip ?? '127.0.0.1')}`;
    }
  });
}
