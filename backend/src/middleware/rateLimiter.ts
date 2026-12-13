import type { NextFunction, Request, RequestHandler, Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { env } from '../config/env.js';
import { getPool } from '../db/pool.js';
import { getAuthUserIdFromRequest } from './session.js';

export interface PersistentRateLimiterOptions {
  prefix: string;
  windowMinutes: number;
  max: number;
  code: string;
  message: string;
  keyGenerator?: (req: Request) => string;
}

function shouldUsePostgresLimiter(): boolean {
  return (
    process.env.NODE_ENV !== 'test' &&
    Boolean(process.env.DATABASE_URL || process.env.PGDATABASE)
  );
}

export function createPersistentRateLimiter(options: PersistentRateLimiterOptions): RequestHandler {
  const windowMs = options.windowMinutes * 60 * 1000;

  if (!shouldUsePostgresLimiter()) {
    return rateLimit({
      windowMs,
      max: options.max,
      standardHeaders: true,
      legacyHeaders: false,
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
    try {
      const rawKey = options.keyGenerator
        ? options.keyGenerator(req)
        : (() => {
            const uid = getAuthUserIdFromRequest(req);
            return uid ? `user:${uid}` : `ip:${ipKeyGenerator(req.ip ?? '127.0.0.1')}`;
          })();
      const bucketKey = `${options.prefix}:${rawKey}`;
      const pool = getPool();
      const result = await pool.query<{ hit_count: number; window_start: Date | string }>(
        `INSERT INTO rate_limit_buckets (bucket_key, window_start, hit_count)
         VALUES ($1, NOW(), 1)
         ON CONFLICT (bucket_key) DO UPDATE SET
           window_start = CASE
             WHEN rate_limit_buckets.window_start <= NOW() - ($2 * INTERVAL '1 millisecond') THEN NOW()
             ELSE rate_limit_buckets.window_start
           END,
           hit_count = CASE
             WHEN rate_limit_buckets.window_start <= NOW() - ($2 * INTERVAL '1 millisecond') THEN 1
             ELSE rate_limit_buckets.hit_count + 1
           END
         RETURNING hit_count, window_start`,
        [bucketKey, windowMs]
      );

      const hitCount = Number(result.rows[0]?.hit_count ?? 1);
      const remaining = Math.max(0, options.max - hitCount);
      res.setHeader('RateLimit-Limit', String(options.max));
      res.setHeader('RateLimit-Remaining', String(remaining));

      if (hitCount > options.max) {
        const windowStartMs = new Date(result.rows[0]!.window_start).getTime();
        const retrySec = Math.max(1, Math.ceil((windowStartMs + windowMs - Date.now()) / 1000));
        res.setHeader('Retry-After', String(retrySec));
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
