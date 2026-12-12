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
  clearAuthTransport,
  getAuthUserIdFromRequest,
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
  createdAt: string;
}

interface StoredUserRecord extends AuthUser {
  passwordHash: string;
}

export interface UserRepository {
  createUser(input: { email: string; passwordHash: string; name: string }): Promise<AuthUser>;
  findByEmail(email: string): Promise<StoredUserRecord | null>;
  findById(id: string): Promise<AuthUser | null>;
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
    const record: StoredUserRecord = {
      id,
      email: normalizedEmail,
      name: input.name.trim(),
      passwordHash: input.passwordHash,
      createdAt: new Date().toISOString()
    };
    this.byId.set(id, record);
    this.idByEmail.set(normalizedEmail, id);
    return {
      id: record.id,
      email: record.email,
      name: record.name,
      createdAt: record.createdAt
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
      createdAt: rec.createdAt
    };
  }
}

export class FileUserRepository implements UserRepository {
  private readonly storePath: string;

  constructor(storePath?: string) {
    const defaultDir = env.NODE_ENV === 'production' ? '/tmp' : process.cwd();
    this.storePath = storePath ?? path.join(defaultDir, '.briefready-users-store.json');
  }

  private loadAll(): StoredUserRecord[] {
    try {
      if (!fs.existsSync(this.storePath)) return [];
      const raw = fs.readFileSync(this.storePath, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as StoredUserRecord[]) : [];
    } catch {
      return [];
    }
  }

  private saveAll(users: StoredUserRecord[]): void {
    fs.writeFileSync(this.storePath, JSON.stringify(users, null, 2), 'utf8');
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
    const record: StoredUserRecord = {
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      email: normalizedEmail,
      name: input.name.trim(),
      passwordHash: input.passwordHash,
      createdAt: new Date().toISOString()
    };
    users.push(record);
    this.saveAll(users);
    return {
      id: record.id,
      email: record.email,
      name: record.name,
      createdAt: record.createdAt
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
      createdAt: rec.createdAt
    };
  }
}

export class PostgresUserRepository implements UserRepository {
  private schemaReady = false;

  private async ensureSchema(): Promise<void> {
    if (this.schemaReady) return;
    const pool = getPool();
    const probe = await pool.query<{ exists: string | null }>(
      `SELECT to_regclass('public.users') AS exists`
    );
    if (!probe.rows[0]?.exists) {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          name TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
      `);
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
        created_at: Date | string;
      }>(
        `INSERT INTO users (id, email, password_hash, name)
         VALUES ($1, $2, $3, $4)
         RETURNING id, email, name, created_at`,
        [id, normalizedEmail, input.passwordHash, input.name.trim()]
      );
      const row = res.rows[0]!;
      return {
        id: row.id,
        email: row.email,
        name: row.name,
        createdAt: new Date(row.created_at).toISOString()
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
      created_at: Date | string;
    }>(
      `SELECT id, email, password_hash, name, created_at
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
      createdAt: new Date(row.created_at).toISOString()
    };
  }

  public async findById(id: string): Promise<AuthUser | null> {
    await this.ensureSchema();
    const pool = getPool();
    const res = await pool.query<{
      id: string;
      email: string;
      name: string;
      created_at: Date | string;
    }>(
      `SELECT id, email, name, created_at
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
      createdAt: new Date(row.created_at).toISOString()
    };
  }
}

export const defaultUserRepository: UserRepository = env.DATABASE_URL
  ? new PostgresUserRepository()
  : new FileUserRepository();

const registerBodySchema = z.object({
  email: z.string().trim().email('Valid email is required.').max(160),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(128),
  name: z.string().trim().min(1, 'Name is required.').max(100)
});

const loginBodySchema = z.object({
  email: z.string().trim().email('Valid email is required.').max(160),
  password: z.string().min(1, 'Password is required.').max(128)
});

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
      setAuthTransport(res, user.id);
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
      setAuthTransport(res, record.id);
      res.status(200).json({
        user: {
          id: record.id,
          email: record.email,
          name: record.name,
          createdAt: record.createdAt
        },
        migratedCount
      });
    },

    logout: async (_req: Request, res: Response): Promise<void> => {
      clearAuthTransport(res);
      res.status(200).json({ ok: true });
    },

    me: async (req: Request, res: Response): Promise<void> => {
      const userId = getAuthUserIdFromRequest(req);
      if (!userId) {
        res.status(200).json({ user: null });
        return;
      }
      const user = await userRepo.findById(userId);
      res.status(200).json({ user });
    }
  };
}
