import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuditRateLimiter } from '../src/middleware/rateLimiter.js';
import { createMemoryUpload } from '../src/middleware/upload.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { verifySignedSessionCookie } from '../src/middleware/session.js';
import { env } from '../src/config/env.js';
import express from 'express';
import crypto from 'node:crypto';

describe('Phase 1 — Server, CORS, Multer, Rate Limiter & Error Envelope', () => {
  it('returns /health with CORS credentials header', async () => {
    const app = createApp();
    const res = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:3000');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'ok',
      service: 'briefready-backend'
    });
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('enforces multer max 5MB per file and max 3 files in memory', async () => {
    const testApp = express();
    const upload = createMemoryUpload({ maxFileSizeMb: 5, maxFiles: 3 });

    testApp.post('/upload', upload.array('files'), (req, res) => {
      const files = (req.files as Express.Multer.File[]) ?? [];
      res.status(200).json({ count: files.length });
    });
    testApp.use(errorHandler);

    const okRes = await request(testApp)
      .post('/upload')
      .attach('files', Buffer.from('a'), 'a.txt')
      .attach('files', Buffer.from('b'), 'b.txt')
      .attach('files', Buffer.from('c'), 'c.txt');
    expect(okRes.status).toBe(200);
    expect(okRes.body.count).toBe(3);

    const tooManyRes = await request(testApp)
      .post('/upload')
      .attach('files', Buffer.from('1'), '1.txt')
      .attach('files', Buffer.from('2'), '2.txt')
      .attach('files', Buffer.from('3'), '3.txt')
      .attach('files', Buffer.from('4'), '4.txt');
    expect(tooManyRes.status).toBe(400);
    expect(tooManyRes.body.error.code).toBe('TOO_MANY_FILES');

    const oversized = Buffer.alloc(5 * 1024 * 1024 + 1, 1);
    const tooLargeRes = await request(testApp)
      .post('/upload')
      .attach('files', oversized, 'big.bin');
    expect(tooLargeRes.status).toBe(400);
    expect(tooLargeRes.body.error.code).toBe('FILE_TOO_LARGE');
  });

  it('enforces rate limiters with standard JSON error envelope', async () => {
    const testApp = express();
    const limiter = createAuditRateLimiter({ max: 1, windowMinutes: 15 });
    testApp.post('/limited', limiter, (_req, res) => res.status(200).json({ ok: true }));

    const r1 = await request(testApp).post('/limited');
    expect(r1.status).toBe(200);

    const r2 = await request(testApp).post('/limited');
    expect(r2.status).toBe(429);
    expect(r2.body.error.code).toBe('AUDIT_RATE_LIMIT_EXCEEDED');
  });

  it('validates signed session cookies and 404/400 error responses', async () => {
    const id = crypto.randomUUID();
    const sig = crypto.createHmac('sha256', env.SESSION_SECRET).update(id).digest('hex');
    expect(verifySignedSessionCookie(`${id}.${sig}`)).toBe(id);
    expect(verifySignedSessionCookie(`${id}.${'0'.repeat(64)}`)).toBeNull();

    const app = createApp();
    const notFound = await request(app).get('/api/missing');
    expect(notFound.status).toBe(404);
    expect(notFound.body.error.code).toBe('ROUTE_NOT_FOUND');
  });
});
