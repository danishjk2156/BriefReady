import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { getPool } from '../db/pool.js';

interface IdempotencyRecord {
  requestHash: string;
  status: 'IN_PROGRESS' | 'COMPLETED';
  responseCode: number | null;
  responseBody: unknown;
  expiresAtMs: number;
}

const inMemoryStore = new Map<string, IdempotencyRecord>();
let pgUnavailableFallback = false;

function isPgConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  if (
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'ETIMEDOUT' ||
    code === 'ECONNRESET' ||
    code === '57P03'
  ) {
    return true;
  }
  const nested = (err as { errors?: unknown[] }).errors;
  return Array.isArray(nested) && nested.some((e) => isPgConnectionError(e));
}

function shouldUsePostgresIdempotency(): boolean {
  return (
    !pgUnavailableFallback &&
    process.env.NODE_ENV !== 'test' &&
    Boolean(process.env.DATABASE_URL || process.env.PGDATABASE)
  );
}

function handleInMemoryIdempotency(
  res: Response,
  next: NextFunction,
  params: { idempotencyKey: string; scope: string; requestHash: string }
): void {
  const { idempotencyKey, scope, requestHash } = params;
  const mapKey = `${scope}::${idempotencyKey}`;
  const existing = inMemoryStore.get(mapKey);
  const now = Date.now();
  if (existing && existing.expiresAtMs > now) {
    if (existing.requestHash !== requestHash) {
      res.status(422).json({
        error: {
          code: 'IDEMPOTENCY_KEY_REUSED',
          message: 'Idempotency-Key was reused with a different request payload.',
          details: null
        }
      });
      return;
    }
    if (existing.status === 'IN_PROGRESS') {
      res.status(409).json({
        error: {
          code: 'REQUEST_IN_PROGRESS',
          message: 'A request with this Idempotency-Key is currently in progress.',
          details: null
        }
      });
      return;
    }
    res.status(existing.responseCode ?? 200).json(existing.responseBody);
    return;
  }

  inMemoryStore.set(mapKey, {
    requestHash,
    status: 'IN_PROGRESS',
    responseCode: null,
    responseBody: null,
    expiresAtMs: now + 24 * 60 * 60 * 1000
  });

  const originalJson = res.json.bind(res);
  let finalized = false;
  res.json = ((body: unknown) => {
    if (!finalized) {
      finalized = true;
      if (res.statusCode < 500) {
        inMemoryStore.set(mapKey, {
          requestHash,
          status: 'COMPLETED',
          responseCode: res.statusCode,
          responseBody: body,
          expiresAtMs: Date.now() + 24 * 60 * 60 * 1000
        });
      } else {
        inMemoryStore.delete(mapKey);
      }
    }
    return originalJson(body);
  }) as Response['json'];

  res.on('close', () => {
    if (!finalized) {
      inMemoryStore.delete(mapKey);
    }
  });

  next();
}

function stableHash(body: unknown): string {
  const json = JSON.stringify(body ?? {});
  return crypto.createHash('sha256').update(json).digest('hex');
}

export function clearInMemoryIdempotencyStore(): void {
  inMemoryStore.clear();
}

export function createIdempotencyMiddleware(scopePrefix?: string): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const rawKey = req.header('idempotency-key');
    const idempotencyKey = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!idempotencyKey) {
      next();
      return;
    }

    const scope = `${scopePrefix ?? req.method}:${req.originalUrl.split('?')[0]}`;
    const requestHash = stableHash(req.body);
    const usePg = shouldUsePostgresIdempotency();

    if (!usePg) {
      handleInMemoryIdempotency(res, next, { idempotencyKey, scope, requestHash });
      return;
    }

    const pool = getPool();
    const ensureIdempotencyTable = async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS idempotency_keys (
          idempotency_key TEXT NOT NULL,
          scope           TEXT NOT NULL,
          request_hash    TEXT NOT NULL,
          status          TEXT NOT NULL CHECK (status IN ('IN_PROGRESS', 'COMPLETED')),
          response_code   INTEGER,
          response_body   JSONB,
          created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at      TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
          PRIMARY KEY (idempotency_key, scope)
        );
      `);
    };

    try {
      // Purge expired row for this key+scope if any, then try atomic insert
      try {
        await pool.query(
          `DELETE FROM idempotency_keys
           WHERE idempotency_key = $1 AND scope = $2 AND expires_at <= NOW()`,
          [idempotencyKey, scope]
        );
      } catch (err) {
        if ((err as { code?: string })?.code === '42P01') {
          await ensureIdempotencyTable();
        } else {
          throw err;
        }
      }

      const ins = await pool.query<{
        request_hash: string;
        status: 'IN_PROGRESS' | 'COMPLETED';
        response_code: number | null;
        response_body: unknown;
      }>(
        `INSERT INTO idempotency_keys (idempotency_key, scope, request_hash, status)
         VALUES ($1, $2, $3, 'IN_PROGRESS')
         ON CONFLICT (idempotency_key, scope) DO NOTHING
         RETURNING request_hash, status, response_code, response_body`,
        [idempotencyKey, scope, requestHash]
      );

      if (ins.rowCount === 0) {
        const existingRes = await pool.query<{
          request_hash: string;
          status: 'IN_PROGRESS' | 'COMPLETED';
          response_code: number | null;
          response_body: unknown;
        }>(
          `SELECT request_hash, status, response_code, response_body
           FROM idempotency_keys
           WHERE idempotency_key = $1 AND scope = $2`,
          [idempotencyKey, scope]
        );
        const existing = existingRes.rows[0];
        if (existing) {
          if (existing.request_hash !== requestHash) {
            res.status(422).json({
              error: {
                code: 'IDEMPOTENCY_KEY_REUSED',
                message: 'Idempotency-Key was reused with a different request payload.',
                details: null
              }
            });
            return;
          }
          if (existing.status === 'IN_PROGRESS') {
            res.status(409).json({
              error: {
                code: 'REQUEST_IN_PROGRESS',
                message: 'A request with this Idempotency-Key is currently in progress.',
                details: null
              }
            });
            return;
          }
          res.status(existing.response_code ?? 200).json(existing.response_body);
          return;
        }
      }

      const originalJson = res.json.bind(res);
      let finalized = false;
      res.json = ((body: unknown) => {
        if (!finalized) {
          finalized = true;
          const code = res.statusCode;
          if (code < 500) {
            void pool
              .query(
                `UPDATE idempotency_keys
                 SET status = 'COMPLETED', response_code = $3, response_body = $4::jsonb
                 WHERE idempotency_key = $1 AND scope = $2`,
                [idempotencyKey, scope, code, JSON.stringify(body ?? null)]
              )
              .catch(() => {});
          } else {
            void pool
              .query(
                `DELETE FROM idempotency_keys WHERE idempotency_key = $1 AND scope = $2`,
                [idempotencyKey, scope]
              )
              .catch(() => {});
          }
        }
        return originalJson(body);
      }) as Response['json'];

      res.on('close', () => {
        if (!finalized) {
          void pool
            .query(
              `DELETE FROM idempotency_keys WHERE idempotency_key = $1 AND scope = $2`,
              [idempotencyKey, scope]
            )
            .catch(() => {});
        }
      });

      next();
    } catch (err) {
      if (isPgConnectionError(err)) {
        if (!pgUnavailableFallback) {
          pgUnavailableFallback = true;
          console.warn(
            '[Idempotency] PostgreSQL unavailable, falling back to in-memory idempotency store.'
          );
        }
        handleInMemoryIdempotency(res, next, { idempotencyKey, scope, requestHash });
        return;
      }
      next(err);
    }
  };
}
