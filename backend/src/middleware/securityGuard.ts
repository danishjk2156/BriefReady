import type { NextFunction, Request, RequestHandler, Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';
import { getSessionIdFromRequest } from './session.js';

export const MAX_RAW_PASTE_CHARS = 8000;
export const MAX_REPLY_PASTE_CHARS = 2000;

export function enforceTextCharCap(
  fieldName: string,
  maxChars: number,
  label: string = fieldName
): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const body = req.body as Record<string, unknown> | undefined;
    const raw = body?.[fieldName];
    if (typeof raw === 'string' && raw.trim().length > maxChars) {
      next(
        new AppError(
          400,
          'INPUT_TOO_LONG',
          `${label} exceeds the ${maxChars.toLocaleString()}-character safety limit.`
        )
      );
      return;
    }
    next();
  };
}

export function createAiRouteRateLimiter(overrides?: {
  max?: number;
  windowMinutes?: number;
  code?: string;
}): RequestHandler {
  const windowMinutes = overrides?.windowMinutes ?? env.AI_RATE_LIMIT_WINDOW_MIN;
  const max = overrides?.max ?? env.AI_RATE_LIMIT_MAX;
  const code = overrides?.code ?? 'AI_RATE_LIMIT_EXCEEDED';

  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req: Request) => {
      const session = getSessionIdFromRequest(req);
      return session ? `sess:${session}` : `ip:${ipKeyGenerator(req.ip ?? '127.0.0.1')}`;
    },
    handler: (_req, res) => {
      res.setHeader('Retry-After', String(windowMinutes * 60));
      res.status(429).json({
        error: {
          code,
          message: 'Rate limit exceeded for AI/Clarity endpoints. Please wait and try again.',
          details: null
        }
      });
    }
  });
}

export function createTurnstileGuard(): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const secret = process.env.TURNSTILE_SECRET_KEY;
    if (!secret) {
      next();
      return;
    }

    const token =
      req.header('cf-turnstile-response') ??
      req.header('x-turnstile-token') ??
      (typeof (req.body as Record<string, unknown> | undefined)?.turnstileToken === 'string'
        ? String((req.body as Record<string, unknown>).turnstileToken)
        : '');

    if (!token) {
      next(
        new AppError(
          403,
          'TURNSTILE_REQUIRED',
          'Human verification token is required on this endpoint.'
        )
      );
      return;
    }

    try {
      const form = new URLSearchParams();
      form.set('secret', secret);
      form.set('response', token);
      if (req.ip) form.set('remoteip', req.ip);

      const verifyRes = await fetch(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        { method: 'POST', body: form }
      );
      const data = (await verifyRes.json()) as { success?: boolean };
      if (!data.success) {
        next(
          new AppError(
            403,
            'TURNSTILE_FAILED',
            'Human verification challenge failed. Please retry.'
          )
        );
        return;
      }
      next();
    } catch {
      next(
        new AppError(
          502,
          'TURNSTILE_UNAVAILABLE',
          'Could not verify Turnstile token with Cloudflare.'
        )
      );
    }
  };
}
