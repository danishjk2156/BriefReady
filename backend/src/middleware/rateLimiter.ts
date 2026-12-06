import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

function createJsonRateLimiter(options: {
  windowMinutes: number;
  max: number;
  code: string;
  message: string;
}) {
  return rateLimit({
    windowMs: options.windowMinutes * 60 * 1000,
    max: options.max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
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

export function createAuditRateLimiter(overrides?: { max?: number; windowMinutes?: number }) {
  return createJsonRateLimiter({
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
  return createJsonRateLimiter({
    windowMinutes: overrides?.windowMinutes ?? env.CLARITY_SUBMIT_RATE_LIMIT_WINDOW_MIN,
    max: overrides?.max ?? env.CLARITY_SUBMIT_RATE_LIMIT_MAX,
    code: 'CLARITY_SUBMIT_RATE_LIMIT_EXCEEDED',
    message: 'Too many Clarity Link submissions. Please wait a few minutes and try again.'
  });
}
