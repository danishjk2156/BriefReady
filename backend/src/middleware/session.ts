import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

export const SESSION_COOKIE_NAME = 'br_session';
export const SESSION_HEADER_NAME = 'X-BriefReady-Session';
export const AUTH_COOKIE_NAME = 'br_auth';
export const AUTH_HEADER_NAME = 'X-BriefReady-Auth';
export const AUTH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface AuthTokenPayload {
  uid: string;
  sid: string;
  tv: number;
  exp: number;
}
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const USER_ID_REGEX = /^[a-z0-9_-]{4,64}$/i;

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

export function signAuthToken(
  payload: { uid: string; sid?: string; tv?: number; exp?: number },
  secret: string = env.SESSION_SECRET
): string {
  const fullPayload: AuthTokenPayload = {
    uid: payload.uid,
    sid: payload.sid ?? '',
    tv: payload.tv ?? 1,
    exp: payload.exp ?? Math.floor(Date.now() / 1000) + AUTH_TOKEN_TTL_SECONDS
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(`auth:${encoded}`).digest('hex');
  return `${encoded}.${signature}`;
}

export function verifyAuthTokenPayload(
  rawToken: unknown,
  secret: string = env.SESSION_SECRET
): AuthTokenPayload | null {
  if (typeof rawToken !== 'string') return null;
  const dotIndex = rawToken.indexOf('.');
  if (dotIndex <= 0) return null;

  const encoded = rawToken.slice(0, dotIndex);
  const providedSig = rawToken.slice(dotIndex + 1);
  if (!encoded || !/^[0-9a-f]{64}$/i.test(providedSig)) {
    return null;
  }

  const expectedSig = crypto.createHmac('sha256', secret).update(`auth:${encoded}`).digest('hex');
  const providedBuf = Buffer.from(providedSig, 'hex');
  const expectedBuf = Buffer.from(expectedSig, 'hex');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<AuthTokenPayload>;
    if (
      typeof parsed.uid !== 'string' ||
      !USER_ID_REGEX.test(parsed.uid) ||
      typeof parsed.sid !== 'string' ||
      typeof parsed.tv !== 'number' ||
      !Number.isInteger(parsed.tv) ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return {
      uid: parsed.uid,
      sid: parsed.sid,
      tv: parsed.tv,
      exp: parsed.exp
    };
  } catch {
    return null;
  }
}

export function signAuthUserId(userId: string, secret: string = env.SESSION_SECRET): string {
  return signAuthToken({ uid: userId, sid: '', tv: 1 }, secret);
}

export function verifySignedAuthToken(
  rawToken: unknown,
  secret: string = env.SESSION_SECRET
): string | null {
  return verifyAuthTokenPayload(rawToken, secret)?.uid ?? null;
}

export function getAuthTokenPayloadFromRequest(req: Request): AuthTokenPayload | null {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const fromCookie = verifyAuthTokenPayload(cookies?.[AUTH_COOKIE_NAME]);
  if (fromCookie) {
    return fromCookie;
  }
  return verifyAuthTokenPayload(req.header('x-briefready-auth'));
}

export function getAuthUserIdFromRequest(req: Request): string | null {
  if (req.authUser?.id) {
    return req.authUser.id;
  }
  return getAuthTokenPayloadFromRequest(req)?.uid ?? null;
}

export function setAuthTransport(
  res: Response,
  input: string | { uid: string; sid: string; tv: number; exp?: number }
): string {
  const signedToken =
    typeof input === 'string'
      ? signAuthUserId(input, env.SESSION_SECRET)
      : signAuthToken(input, env.SESSION_SECRET);
  const isProd = env.NODE_ENV === 'production';
  res.cookie(AUTH_COOKIE_NAME, signedToken, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: AUTH_TOKEN_TTL_SECONDS * 1000,
    path: '/'
  });
  res.setHeader(AUTH_HEADER_NAME, signedToken);
  return signedToken;
}

export function clearAuthTransport(res: Response): void {
  const isProd = env.NODE_ENV === 'production';
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/'
  });
  res.setHeader(AUTH_HEADER_NAME, '');
}

export function clearSessionTransport(res: Response): void {
  const isProd = env.NODE_ENV === 'production';
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/'
  });
  res.setHeader(SESSION_HEADER_NAME, '');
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

export function assertSessionOwner(
  req: Request,
  briefSessionId: string,
  briefUserId?: string | null,
  collaboratorUserIds?: string[]
): string {
  const authUserId = getAuthUserIdFromRequest(req);
  if (briefUserId) {
    if (!authUserId) {
      throw new AppError(
        401,
        'AUTH_REQUIRED',
        'Please sign in to access this shared workspace.'
      );
    }
    if (authUserId === briefUserId || collaboratorUserIds?.includes(authUserId)) {
      return getSessionIdFromRequest(req) ?? authUserId;
    }
    throw new AppError(
      403,
      'FORBIDDEN_COLLABORATOR',
      'You do not have collaborator access to this workspace.'
    );
  }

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
