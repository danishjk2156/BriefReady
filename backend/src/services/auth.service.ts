import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getPool } from '../db/pool.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  AUTH_TOKEN_TTL_SECONDS,
  clearAuthTransport,
  clearSessionTransport,
  getAuthTokenPayloadFromRequest,
  getOrCreateSessionId,
  getSessionIdFromRequest,
  setAuthTransport
} from '../middleware/session.js';
import {
  defaultProjectRepository,
  type ProjectRepository
} from './project.repository.js';

const scryptAsync = promisify(crypto.scrypt);

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  tokenVersion?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface AuthSessionRecord {
  id: string;
  userId: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

interface StoredUserRecord extends AuthUser {
  passwordHash: string;
  tokenVersion: number;
  updatedAt: string;
}

export interface UserRepository {
  createUser(input: { email: string; passwordHash: string; name: string }): Promise<AuthUser>;
  findByEmail(email: string): Promise<StoredUserRecord | null>;
  findById(id: string): Promise<AuthUser | null>;
  bumpTokenVersion?(userId: string): Promise<number>;
  updatePasswordAndBumpTokenVersion?(userId: string, newPasswordHash: string): Promise<number>;
  createAuthSession?(input: {
    userId: string;
    userAgent?: string | null;
    ipAddress?: string | null;
    expiresAt: string;
  }): Promise<AuthSessionRecord>;
  findAuthSessionById?(sessionId: string): Promise<AuthSessionRecord | null>;
  revokeAuthSession?(sessionId: string): Promise<void>;
  revokeAllAuthSessions?(userId: string): Promise<void>;
  listActiveAuthSessions?(userId: string): Promise<AuthSessionRecord[]>;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt, hex] = storedHash.split(':');
  if (!salt || !hex) return false;
  const expectedBuf = Buffer.from(hex, 'hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  if (expectedBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(expectedBuf, derived);
}

export class InMemoryUserRepository implements UserRepository {
  private readonly byId = new Map<string, StoredUserRecord>();
  private readonly idByEmail = new Map<string, string>();
  private readonly sessions = new Map<string, AuthSessionRecord>();

  public async createUser(input: {
    email: string;
    passwordHash: string;
    name: string;
  }): Promise<AuthUser> {
    const normalizedEmail = input.email.trim().toLowerCase();
    if (this.idByEmail.has(normalizedEmail)) {
      throw new AppError(409, 'EMAIL_ALREADY_EXISTS', 'An account with this email already exists.');
    }
    const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const record: StoredUserRecord = {
      id,
      email: normalizedEmail,
      name: input.name.trim(),
      passwordHash: input.passwordHash,
      tokenVersion: 1,
      createdAt: now,
      updatedAt: now
    };
    this.byId.set(id, record);
    this.idByEmail.set(normalizedEmail, id);
    return {
      id: record.id,
      email: record.email,
      name: record.name,
      tokenVersion: record.tokenVersion,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt
    };
  }

  public async findByEmail(email: string): Promise<StoredUserRecord | null> {
    const id = this.idByEmail.get(email.trim().toLowerCase());
    if (!id) return null;
    return this.byId.get(id) ?? null;
  }

  public async findById(id: string): Promise<AuthUser | null> {
    const rec = this.byId.get(id);
    if (!rec) return null;
    return {
      id: rec.id,
      email: rec.email,
      name: rec.name,
      tokenVersion: rec.tokenVersion,
      createdAt: rec.createdAt,
      updatedAt: rec.updatedAt
    };
  }

  public async bumpTokenVersion(userId: string): Promise<number> {
    const rec = this.byId.get(userId);
    if (!rec) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    rec.tokenVersion += 1;
    rec.updatedAt = new Date().toISOString();
    return rec.tokenVersion;
  }

  public async updatePasswordAndBumpTokenVersion(userId: string, newPasswordHash: string): Promise<number> {
    const rec = this.byId.get(userId);
    if (!rec) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    rec.passwordHash = newPasswordHash;
    rec.tokenVersion += 1;
    rec.updatedAt = new Date().toISOString();
    return rec.tokenVersion;
  }

  public async createAuthSession(input: {
    userId: string;
    userAgent?: string | null;
    ipAddress?: string | null;
    expiresAt: string;
  }): Promise<AuthSessionRecord> {
    const rec: AuthSessionRecord = {
      id: `as_${crypto.randomBytes(10).toString('hex')}`,
      userId: input.userId,
      userAgent: input.userAgent ?? null,
      ipAddress: input.ipAddress ?? null,
      expiresAt: input.expiresAt,
      revokedAt: null,
      createdAt: new Date().toISOString()
    };
    this.sessions.set(rec.id, rec);
    return rec;
  }

  public async findAuthSessionById(sessionId: string): Promise<AuthSessionRecord | null> {
    return this.sessions.get(sessionId) ?? null;
  }

  public async revokeAuthSession(sessionId: string): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (s && !s.revokedAt) s.revokedAt = new Date().toISOString();
  }

  public async revokeAllAuthSessions(userId: string): Promise<void> {
    const now = new Date().toISOString();
    for (const s of this.sessions.values()) {
      if (s.userId === userId && !s.revokedAt) s.revokedAt = now;
    }
  }

  public async listActiveAuthSessions(userId: string): Promise<AuthSessionRecord[]> {
    const nowMs = Date.now();
    return [...this.sessions.values()].filter(
      (s) => s.userId === userId && !s.revokedAt && new Date(s.expiresAt).getTime() > nowMs
    );
  }
}

export class FileUserRepository implements UserRepository {
  private readonly storePath: string;
  private readonly sessionsPath: string;

  constructor(storePath?: string) {
    const defaultDir = env.NODE_ENV === 'production' ? '/tmp' : process.cwd();
    this.storePath = storePath ?? path.join(defaultDir, '.briefready-users-store.json');
    this.sessionsPath = `${this.storePath}.sessions.json`;
  }

  private loadAll(): StoredUserRecord[] {
    try {
      if (!fs.existsSync(this.storePath)) return [];
      const raw = fs.readFileSync(this.storePath, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? (parsed as StoredUserRecord[]).map((u) => ({
            ...u,
            tokenVersion: u.tokenVersion ?? 1,
            updatedAt: u.updatedAt ?? u.createdAt
          }))
        : [];
    } catch {
      return [];
    }
  }

  private saveAll(users: StoredUserRecord[]): void {
    fs.writeFileSync(this.storePath, JSON.stringify(users, null, 2), 'utf8');
  }

  private loadSessions(): AuthSessionRecord[] {
    try {
      if (!fs.existsSync(this.sessionsPath)) return [];
      const raw = fs.readFileSync(this.sessionsPath, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as AuthSessionRecord[]) : [];
    } catch {
      return [];
    }
  }

  private saveSessions(sessions: AuthSessionRecord[]): void {
    fs.writeFileSync(this.sessionsPath, JSON.stringify(sessions, null, 2), 'utf8');
  }

  public async createUser(input: {
    email: string;
    passwordHash: string;
    name: string;
  }): Promise<AuthUser> {
    const users = this.loadAll();
    const normalizedEmail = input.email.trim().toLowerCase();
    if (users.some((u) => u.email === normalizedEmail)) {
      throw new AppError(409, 'EMAIL_ALREADY_EXISTS', 'An account with this email already exists.');
    }
    const now = new Date().toISOString();
    const record: StoredUserRecord = {
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      email: normalizedEmail,
      name: input.name.trim(),
      passwordHash: input.passwordHash,
      tokenVersion: 1,
      createdAt: now,
      updatedAt: now
    };
    users.push(record);
    this.saveAll(users);
    return {
      id: record.id,
      email: record.email,
      name: record.name,
      tokenVersion: record.tokenVersion,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt
    };
  }

  public async findByEmail(email: string): Promise<StoredUserRecord | null> {
    const normalizedEmail = email.trim().toLowerCase();
    return this.loadAll().find((u) => u.email === normalizedEmail) ?? null;
  }

  public async findById(id: string): Promise<AuthUser | null> {
    const rec = this.loadAll().find((u) => u.id === id);
    if (!rec) return null;
    return {
      id: rec.id,
      email: rec.email,
      name: rec.name,
      tokenVersion: rec.tokenVersion ?? 1,
      createdAt: rec.createdAt,
      updatedAt: rec.updatedAt ?? rec.createdAt
    };
  }

  public async bumpTokenVersion(userId: string): Promise<number> {
    const users = this.loadAll();
    const idx = users.findIndex((u) => u.id === userId);
    if (idx < 0) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    const nextTv = (users[idx]!.tokenVersion ?? 1) + 1;
    users[idx] = { ...users[idx]!, tokenVersion: nextTv, updatedAt: new Date().toISOString() };
    this.saveAll(users);
    return nextTv;
  }

  public async updatePasswordAndBumpTokenVersion(userId: string, newPasswordHash: string): Promise<number> {
    const users = this.loadAll();
    const idx = users.findIndex((u) => u.id === userId);
    if (idx < 0) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    const nextTv = (users[idx]!.tokenVersion ?? 1) + 1;
    users[idx] = {
      ...users[idx]!,
      passwordHash: newPasswordHash,
      tokenVersion: nextTv,
      updatedAt: new Date().toISOString()
    };
    this.saveAll(users);
    return nextTv;
  }

  public async createAuthSession(input: {
    userId: string;
    userAgent?: string | null;
    ipAddress?: string | null;
    expiresAt: string;
  }): Promise<AuthSessionRecord> {
    const sessions = this.loadSessions();
    const rec: AuthSessionRecord = {
      id: `as_${crypto.randomBytes(10).toString('hex')}`,
      userId: input.userId,
      userAgent: input.userAgent ?? null,
      ipAddress: input.ipAddress ?? null,
      expiresAt: input.expiresAt,
      revokedAt: null,
      createdAt: new Date().toISOString()
    };
    sessions.push(rec);
    this.saveSessions(sessions);
    return rec;
  }

  public async findAuthSessionById(sessionId: string): Promise<AuthSessionRecord | null> {
    return this.loadSessions().find((s) => s.id === sessionId) ?? null;
  }

  public async revokeAuthSession(sessionId: string): Promise<void> {
    const sessions = this.loadSessions();
    const now = new Date().toISOString();
    let changed = false;
    for (const s of sessions) {
      if (s.id === sessionId && !s.revokedAt) {
        s.revokedAt = now;
        changed = true;
      }
    }
    if (changed) this.saveSessions(sessions);
  }

  public async revokeAllAuthSessions(userId: string): Promise<void> {
    const sessions = this.loadSessions();
    const now = new Date().toISOString();
    let changed = false;
    for (const s of sessions) {
      if (s.userId === userId && !s.revokedAt) {
        s.revokedAt = now;
        changed = true;
      }
    }
    if (changed) this.saveSessions(sessions);
  }

  public async listActiveAuthSessions(userId: string): Promise<AuthSessionRecord[]> {
    const nowMs = Date.now();
    return this.loadSessions().filter(
      (s) => s.userId === userId && !s.revokedAt && new Date(s.expiresAt).getTime() > nowMs
    );
  }
}

export class PostgresUserRepository implements UserRepository {
  private schemaReady = false;

  private async ensureSchema(): Promise<void> {
    if (this.schemaReady) return;
    const pool = getPool();
    const probe = await pool.query<{
      users_tbl: string | null;
      sessions_tbl: string | null;
      has_token_version: boolean;
    }>(
      `SELECT
        to_regclass('public.users') AS users_tbl,
        to_regclass('public.auth_sessions') AS sessions_tbl,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'token_version'
        ) AS has_token_version`
    );
    const row = probe.rows[0];
    if (row?.users_tbl && row?.sessions_tbl && row?.has_token_version) {
      this.schemaReady = true;
      return;
    }
    try {
      if (!row?.users_tbl) {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            name TEXT NOT NULL,
            token_version INTEGER NOT NULL DEFAULT 1,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
          CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
        `);
      }
      await pool.query(`
        ALTER TABLE users
          ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1,
          ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
        CREATE TABLE IF NOT EXISTS auth_sessions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          user_agent TEXT,
          ip_address TEXT,
          expires_at TIMESTAMPTZ NOT NULL,
          revoked_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_expires
          ON auth_sessions (user_id, expires_at);
      `);
    } catch (ddlErr) {
      if ((ddlErr as { code?: string })?.code !== '42501') {
        throw ddlErr;
      }
      console.warn(
        '[PostgresUserRepository] Skipping runtime DDL (role is not table owner); assuming migrations are applied.'
      );
    }
    this.schemaReady = true;
  }

  public async createUser(input: {
    email: string;
    passwordHash: string;
    name: string;
  }): Promise<AuthUser> {
    await this.ensureSchema();
    const pool = getPool();
    const normalizedEmail = input.email.trim().toLowerCase();
    const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
    try {
      const res = await pool.query<{
        id: string;
        email: string;
        name: string;
        token_version: number;
        created_at: Date | string;
        updated_at: Date | string;
      }>(
        `INSERT INTO users (id, email, password_hash, name)
         VALUES ($1, $2, $3, $4)
         RETURNING id, email, name, token_version, created_at, updated_at`,
        [id, normalizedEmail, input.passwordHash, input.name.trim()]
      );
      const row = res.rows[0]!;
      return {
        id: row.id,
        email: row.email,
        name: row.name,
        tokenVersion: row.token_version ?? 1,
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString()
      };
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === '23505') {
        throw new AppError(409, 'EMAIL_ALREADY_EXISTS', 'An account with this email already exists.');
      }
      throw err;
    }
  }

  public async findByEmail(email: string): Promise<StoredUserRecord | null> {
    await this.ensureSchema();
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      email: string;
      password_hash: string;
      name: string;
      token_version: number;
      created_at: Date | string;
      updated_at: Date | string;
    }>(
      `SELECT id, email, password_hash, name, token_version, created_at, updated_at
       FROM users
       WHERE email = $1
       LIMIT 1`,
      [email.trim().toLowerCase()]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      name: row.name,
      tokenVersion: row.token_version ?? 1,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString()
    };
  }

  public async findById(id: string): Promise<AuthUser | null> {
    await this.ensureSchema();
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      email: string;
      name: string;
      token_version: number;
      created_at: Date | string;
      updated_at: Date | string;
    }>(
      `SELECT id, email, name, token_version, created_at, updated_at
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [id]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      tokenVersion: row.token_version ?? 1,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString()
    };
  }

  public async bumpTokenVersion(userId: string): Promise<number> {
    await this.ensureSchema();
    const pool = getPool();
    const res = await pool.query<{ token_version: number }>(
      `UPDATE users SET token_version = token_version + 1, updated_at = NOW()
       WHERE id = $1 RETURNING token_version`,
      [userId]
    );
    if (!res.rows[0]) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    return res.rows[0].token_version;
  }

  public async updatePasswordAndBumpTokenVersion(userId: string, newPasswordHash: string): Promise<number> {
    await this.ensureSchema();
    const pool = getPool();
    const res = await pool.query<{ token_version: number }>(
      `UPDATE users SET password_hash = $2, token_version = token_version + 1, updated_at = NOW()
       WHERE id = $1 RETURNING token_version`,
      [userId, newPasswordHash]
    );
    if (!res.rows[0]) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    return res.rows[0].token_version;
  }

  public async createAuthSession(input: {
    userId: string;
    userAgent?: string | null;
    ipAddress?: string | null;
    expiresAt: string;
  }): Promise<AuthSessionRecord> {
    await this.ensureSchema();
    const pool = getPool();
    const id = `as_${crypto.randomBytes(10).toString('hex')}`;
    const res = await pool.query<{
      id: string;
      user_id: string;
      user_agent: string | null;
      ip_address: string | null;
      expires_at: Date | string;
      revoked_at: Date | string | null;
      created_at: Date | string;
    }>(
      `INSERT INTO auth_sessions (id, user_id, user_agent, ip_address, expires_at)
       VALUES ($1, $2, $3, $4, $5::timestamptz)
       RETURNING id, user_id, user_agent, ip_address, expires_at, revoked_at, created_at`,
      [id, input.userId, input.userAgent ?? null, input.ipAddress ?? null, input.expiresAt]
    );
    const row = res.rows[0]!;
    return {
      id: row.id,
      userId: row.user_id,
      userAgent: row.user_agent,
      ipAddress: row.ip_address,
      expiresAt: new Date(row.expires_at).toISOString(),
      revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
      createdAt: new Date(row.created_at).toISOString()
    };
  }

  public async findAuthSessionById(sessionId: string): Promise<AuthSessionRecord | null> {
    await this.ensureSchema();
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      user_id: string;
      user_agent: string | null;
      ip_address: string | null;
      expires_at: Date | string;
      revoked_at: Date | string | null;
      created_at: Date | string;
    }>(
      `SELECT id, user_id, user_agent, ip_address, expires_at, revoked_at, created_at
       FROM auth_sessions WHERE id = $1 LIMIT 1`,
      [sessionId]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      userId: row.user_id,
      userAgent: row.user_agent,
      ipAddress: row.ip_address,
      expiresAt: new Date(row.expires_at).toISOString(),
      revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
      createdAt: new Date(row.created_at).toISOString()
    };
  }

  public async revokeAuthSession(sessionId: string): Promise<void> {
    await this.ensureSchema();
    const pool = getPool();
    await pool.query(
      `UPDATE auth_sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL`,
      [sessionId]
    );
  }

  public async revokeAllAuthSessions(userId: string): Promise<void> {
    await this.ensureSchema();
    const pool = getPool();
    await pool.query(
      `UPDATE auth_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId]
    );
  }

  public async listActiveAuthSessions(userId: string): Promise<AuthSessionRecord[]> {
    await this.ensureSchema();
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      user_id: string;
      user_agent: string | null;
      ip_address: string | null;
      expires_at: Date | string;
      revoked_at: Date | string | null;
      created_at: Date | string;
    }>(
      `SELECT id, user_id, user_agent, ip_address, expires_at, revoked_at, created_at
       FROM auth_sessions
       WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
       ORDER BY created_at DESC`,
      [userId]
    );
    return res.rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      userAgent: row.user_agent,
      ipAddress: row.ip_address,
      expiresAt: new Date(row.expires_at).toISOString(),
      revokedAt: null,
      createdAt: new Date(row.created_at).toISOString()
    }));
  }
}

export const defaultUserRepository: UserRepository = env.DATABASE_URL
  ? new PostgresUserRepository()
  : new FileUserRepository();

const registerBodySchema = z.object({
  email: z.string().trim().email('Valid email is required.').max(160),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  name: z.string().trim().min(1, 'Name is required.').max(100)
});

const loginBodySchema = z.object({
  email: z.string().trim().email('Valid email is required.').max(160),
  password: z.string().min(1, 'Password is required.').max(128)
});

const changePasswordBodySchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.').max(128),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128)
});

async function issueSessionAndToken(
  req: Request,
  res: Response,
  userRepo: UserRepository,
  userId: string,
  tokenVersion: number
): Promise<string> {
  const expiresAt = new Date(Date.now() + AUTH_TOKEN_TTL_SECONDS * 1000).toISOString();
  const session = userRepo.createAuthSession
    ? await userRepo.createAuthSession({
        userId,
        userAgent: req.header('user-agent') ?? null,
        ipAddress: req.ip ?? null,
        expiresAt
      })
    : null;
  return setAuthTransport(res, {
    uid: userId,
    sid: session?.id ?? '',
    tv: tokenVersion
  });
}

export function createAuthController(deps?: {
  userRepo?: UserRepository;
  projectRepo?: ProjectRepository;
}) {
  const userRepo = deps?.userRepo ?? defaultUserRepository;
  const projectRepo = deps?.projectRepo ?? defaultProjectRepository;

  return {
    register: async (req: Request, res: Response): Promise<void> => {
      const body = registerBodySchema.parse(req.body ?? {});
      const passwordHash = await hashPassword(body.password);
      const user = await userRepo.createUser({
        email: body.email,
        passwordHash,
        name: body.name
      });

      const guestSessionId = getOrCreateSessionId(req, res);
      const migratedCount = await projectRepo.migrateGuestProjectsToUser(guestSessionId, user.id);
      await issueSessionAndToken(req, res, userRepo, user.id, user.tokenVersion ?? 1);
      res.status(201).json({ user, migratedCount });
    },

    login: async (req: Request, res: Response): Promise<void> => {
      const body = loginBodySchema.parse(req.body ?? {});
      const record = await userRepo.findByEmail(body.email);
      if (!record || !(await verifyPassword(body.password, record.passwordHash))) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      }

      const guestSessionId = getSessionIdFromRequest(req);
      const migratedCount = guestSessionId
        ? await projectRepo.migrateGuestProjectsToUser(guestSessionId, record.id)
        : 0;
      await issueSessionAndToken(req, res, userRepo, record.id, record.tokenVersion ?? 1);
      res.status(200).json({
        user: {
          id: record.id,
          email: record.email,
          name: record.name,
          tokenVersion: record.tokenVersion ?? 1,
          createdAt: record.createdAt
        },
        migratedCount
      });
    },

    logout: async (req: Request, res: Response): Promise<void> => {
      const payload = getAuthTokenPayloadFromRequest(req);
      const sid = req.authUser?.sessionId || payload?.sid;
      if (sid && userRepo.revokeAuthSession) {
        await userRepo.revokeAuthSession(sid);
      }
      clearAuthTransport(res);
      clearSessionTransport(res);
      res.status(200).json({ ok: true });
    },

    logoutAll: async (req: Request, res: Response): Promise<void> => {
      const userId = req.authUser?.id;
      if (!userId) {
        throw new AppError(401, 'AUTH_REQUIRED', 'Authentication required.');
      }
      if (userRepo.bumpTokenVersion) await userRepo.bumpTokenVersion(userId);
      if (userRepo.revokeAllAuthSessions) await userRepo.revokeAllAuthSessions(userId);
      clearAuthTransport(res);
      clearSessionTransport(res);
      res.status(200).json({ ok: true });
    },

    changePassword: async (req: Request, res: Response): Promise<void> => {
      const authUser = req.authUser;
      if (!authUser) {
        throw new AppError(401, 'AUTH_REQUIRED', 'Authentication required.');
      }
      const body = changePasswordBodySchema.parse(req.body ?? {});
      const record = await userRepo.findByEmail(authUser.email);
      if (!record || !(await verifyPassword(body.currentPassword, record.passwordHash))) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect.');
      }
      const newHash = await hashPassword(body.newPassword);
      const nextTv = userRepo.updatePasswordAndBumpTokenVersion
        ? await userRepo.updatePasswordAndBumpTokenVersion(authUser.id, newHash)
        : (record.tokenVersion ?? 1) + 1;
      if (userRepo.revokeAllAuthSessions) {
        await userRepo.revokeAllAuthSessions(authUser.id);
      }
      await issueSessionAndToken(req, res, userRepo, authUser.id, nextTv);
      res.status(200).json({ ok: true, tokenVersion: nextTv });
    },

    listSessions: async (req: Request, res: Response): Promise<void> => {
      const authUser = req.authUser;
      if (!authUser) {
        throw new AppError(401, 'AUTH_REQUIRED', 'Authentication required.');
      }
      const sessions = userRepo.listActiveAuthSessions
        ? await userRepo.listActiveAuthSessions(authUser.id)
        : [];
      res.status(200).json({
        sessions,
        currentSessionId: authUser.sessionId || null
      });
    },

    me: async (req: Request, res: Response): Promise<void> => {
      if (req.authUser) {
        res.status(200).json({
          user: {
            id: req.authUser.id,
            email: req.authUser.email,
            name: req.authUser.name,
            tokenVersion: req.authUser.tokenVersion
          }
        });
        return;
      }
      res.status(200).json({ user: null });
    }
  };
}
