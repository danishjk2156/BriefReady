import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

export const SESSION_COOKIE_NAME = 'br_session';
export const SESSION_HEADER_NAME = 'X-BriefReady-Session';
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function signSessionId(sessionId: string, secret: string): string {
  const signature = crypto.createHmac('sha256', secret).update(sessionId).digest('hex');
  return `${sessionId}.${signature}`;
}

export function verifySignedSessionCookie(
  rawCookie: unknown,
  secret: string = env.SESSION_SECRET
): string | null {
  if (typeof rawCookie !== 'string') return null;
  const dotIndex = rawCookie.indexOf('.');
  if (dotIndex <= 0) return null;

  const sessionId = rawCookie.slice(0, dotIndex);
  const providedSig = rawCookie.slice(dotIndex + 1);
  if (!UUID_V4_REGEX.test(sessionId) || !/^[0-9a-f]{64}$/i.test(providedSig)) {
    return null;
  }

  const expectedSig = crypto.createHmac('sha256', secret).update(sessionId).digest('hex');
  const providedBuf = Buffer.from(providedSig, 'hex');
  const expectedBuf = Buffer.from(expectedSig, 'hex');
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }

  return crypto.timingSafeEqual(providedBuf, expectedBuf) ? sessionId : null;
}

function setSessionTransport(res: Response, signedToken: string): void {
  const isProd = env.NODE_ENV === 'production';
  res.cookie(SESSION_COOKIE_NAME, signedToken, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: '/'
  });
  res.setHeader(SESSION_HEADER_NAME, signedToken);
}

export function getSessionIdFromRequest(req: Request): string | null {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const fromCookie = verifySignedSessionCookie(cookies?.[SESSION_COOKIE_NAME]);
  if (fromCookie) {
    return fromCookie;
  }

  return verifySignedSessionCookie(req.header('x-briefready-session'));
}

export function getOrCreateSessionId(req: Request, res: Response): string {
  const existing = getSessionIdFromRequest(req);
  if (existing) {
    setSessionTransport(res, signSessionId(existing, env.SESSION_SECRET));
    return existing;
  }

  const sessionId = crypto.randomUUID();
  const signedToken = signSessionId(sessionId, env.SESSION_SECRET);
  setSessionTransport(res, signedToken);
  return sessionId;
}

export function assertSessionOwner(req: Request, briefSessionId: string): string {
  const sessionId = getSessionIdFromRequest(req);
  if (!sessionId || sessionId !== briefSessionId) {
    throw new AppError(
      403,
      'FORBIDDEN_SESSION',
      'Session cookie does not own this brief.'
    );
  }
  return sessionId;
}
