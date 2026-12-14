import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { signAuthToken } from '../src/middleware/session.js';
import type { StreamingTextRunner } from '../src/services/adaptionClient.js';
import { InMemoryUserRepository } from '../src/services/auth.service.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';

const mockRunner: StreamingTextRunner = {
  async generateText(params) {
    if (params.systemInstruction.includes('Tamil') || params.systemInstruction.includes('Hindi')) {
      const parsed = JSON.parse(params.input) as {
        questions: Array<{ id: string; itemId: string; question: string; options: string[] | null }>;
      };
      return JSON.stringify({ en: parsed.questions, ta: parsed.questions, hi: parsed.questions });
    }
    return JSON.stringify({ intent: 'chat_qa' });
  },
  async streamText() {
    return JSON.stringify({
      title: 'RBAC Project',
      detectedLanguage: 'en',
      projectType: 'GENERAL',
      referenceIntent: 'none',
      items: [
        {
          id: 'itm_1',
          category: 'DELIVERABLE',
          label: 'Website',
          value: 'Portfolio website',
          tier: 'CONFIRMED',
          verbatimQuote: 'Portfolio website',
          translatedGloss: null,
          vagueTerm: null
        }
      ],
      vagueTerms: [],
      unsettledDecisions: [],
      checklist: [],
      questions: []
    });
  }
};

describe('Phase 20: Auth Hardening, Session Revocation & RBAC', () => {
  it('enforces password min 8, rejects expired/revoked tokens, and invalidates via logout-all & change-password', async () => {
    const userRepo = new InMemoryUserRepository();
    const projectRepo = new InMemoryProjectRepository();
    const app = createApp({ userRepo, projectRepo, streamingRunner: mockRunner });

    const shortPw = await request(app).post('/api/auth/register').send({
      email: 'alice@test.com',
      password: 'short',
      name: 'Alice'
    });
    expect(shortPw.status).toBe(400);

    const reg = await request(app).post('/api/auth/register').send({
      email: 'alice@test.com',
      password: 'password123',
      name: 'Alice'
    });
    expect(reg.status).toBe(201);
    const token1 = reg.headers['x-briefready-auth'] as string;
    expect(token1).toBeTruthy();

    // Active sessions endpoint lists 1 session
    const sessRes = await request(app).get('/api/auth/sessions').set('X-BriefReady-Auth', token1);
    expect(sessRes.status).toBe(200);
    expect(sessRes.body.sessions).toHaveLength(1);

    // Expired token rejected
    const expiredToken = signAuthToken({
      uid: reg.body.user.id as string,
      sid: sessRes.body.sessions[0].id as string,
      tv: 1,
      exp: Math.floor(Date.now() / 1000) - 60
    });
    const expiredMe = await request(app).get('/api/auth/me').set('X-BriefReady-Auth', expiredToken);
    expect(expiredMe.body.user).toBeNull();

    const ownedProj = await request(app)
      .post('/api/projects')
      .set('X-BriefReady-Auth', token1)
      .send({ title: 'Alice Brief' });
    expect(ownedProj.status).toBe(201);
    const projectId = ownedProj.body.id as string;

    const expiredProj = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('X-BriefReady-Auth', expiredToken);
    expect(expiredProj.status).toBe(401);

    // Logout revokes token1
    await request(app).post('/api/auth/logout').set('X-BriefReady-Auth', token1);
    const afterLogout = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('X-BriefReady-Auth', token1);
    expect(afterLogout.status).toBe(401);

    // Login again -> change-password bumps token_version and invalidates old token
    const login2 = await request(app).post('/api/auth/login').send({
      email: 'alice@test.com',
      password: 'password123'
    });
    expect(login2.status).toBe(200);
    const token2 = login2.headers['x-briefready-auth'] as string;

    const cpRes = await request(app)
      .post('/api/auth/change-password')
      .set('X-BriefReady-Auth', token2)
      .send({ currentPassword: 'password123', newPassword: 'newpassword456' });
    expect(cpRes.status).toBe(200);
    const token3 = cpRes.headers['x-briefready-auth'] as string;
    expect(token3).toBeTruthy();

    expect(
      (await request(app).get(`/api/projects/${projectId}`).set('X-BriefReady-Auth', token2)).status
    ).toBe(401);
    expect(
      (await request(app).get(`/api/projects/${projectId}`).set('X-BriefReady-Auth', token3)).status
    ).toBe(200);

    // logout-all revokes token3
    const laRes = await request(app).post('/api/auth/logout-all').set('X-BriefReady-Auth', token3);
    expect(laRes.status).toBe(200);
    expect(
      (await request(app).get(`/api/projects/${projectId}`).set('X-BriefReady-Auth', token3)).status
    ).toBe(401);
  });

  it('enforces full RBAC permission matrix across owner, editor, viewer, and non-members + zero-login Clarity', async () => {
    const userRepo = new InMemoryUserRepository();
    const projectRepo = new InMemoryProjectRepository();
    const app = createApp({ userRepo, projectRepo, streamingRunner: mockRunner });

    const ownerReg = await request(app).post('/api/auth/register').send({
      email: 'owner@test.com',
      password: 'password123',
      name: 'Owner'
    });
    const editorReg = await request(app).post('/api/auth/register').send({
      email: 'editor@test.com',
      password: 'password123',
      name: 'Editor'
    });
    const viewerReg = await request(app).post('/api/auth/register').send({
      email: 'viewer@test.com',
      password: 'password123',
      name: 'Viewer'
    });
    const outsiderReg = await request(app).post('/api/auth/register').send({
      email: 'outsider@test.com',
      password: 'password123',
      name: 'Outsider'
    });

    const ownerTok = ownerReg.headers['x-briefready-auth'] as string;
    const editorTok = editorReg.headers['x-briefready-auth'] as string;
    const viewerTok = viewerReg.headers['x-briefready-auth'] as string;
    const outsiderTok = outsiderReg.headers['x-briefready-auth'] as string;

    const projRes = await request(app)
      .post('/api/projects')
      .set('X-BriefReady-Auth', ownerTok)
      .send({ title: 'RBAC Matrix' });
    const projectId = projRes.body.id as string;
    const chatId = projRes.body.chats[0].id as string;

    // Seed an item so lock/clarity/export work
    const seedPatch = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('X-BriefReady-Auth', ownerTok)
      .send({
        title: 'RBAC Matrix',
        expectedVersion: 1,
        items: [
          {
            id: 'itm_1',
            category: 'DELIVERABLE',
            label: 'Website',
            value: 'Portfolio site',
            tier: 'CONFIRMED',
            verbatimQuote: 'Portfolio site',
            translatedGloss: null,
            vagueTerm: null,
            verifiedOffset: { start: 0, end: 14 },
            provenance: { source: 'Original Request', timestamp: '2026-12-14T00:00:00Z' }
          }
        ],
        questions: [
          {
            id: 'q_1',
            itemId: 'itm_1',
            priority: 'LOW',
            question: 'Confirm domain?',
            quotedContext: null,
            inputType: 'text',
            whyItMatters: 'Required for domain.'
          }
        ]
      });
    expect(seedPatch.status).toBe(200);

    // Invite editor and viewer
    const edInv = await request(app)
      .post(`/api/projects/${projectId}/collaborators/invite`)
      .set('X-BriefReady-Auth', ownerTok)
      .send({ role: 'editor' });
    expect(edInv.status).toBe(201);
    expect((await request(app).post(`/api/projects/join/${edInv.body.token}`).set('X-BriefReady-Auth', editorTok)).status).toBe(200);

    const vwInv = await request(app)
      .post(`/api/projects/${projectId}/collaborators/invite`)
      .set('X-BriefReady-Auth', ownerTok)
      .send({ role: 'viewer' });
    expect(vwInv.status).toBe(201);
    expect((await request(app).post(`/api/projects/join/${vwInv.body.token}`).set('X-BriefReady-Auth', viewerTok)).status).toBe(200);

    // Unauthenticated -> 401 AUTH_REQUIRED
    expect((await request(app).get(`/api/projects/${projectId}`)).status).toBe(401);
    // Outsider -> 403 FORBIDDEN_COLLABORATOR
    expect((await request(app).get(`/api/projects/${projectId}`).set('X-BriefReady-Auth', outsiderTok)).status).toBe(403);

    // Viewer: project:read allowed + currentUserRole === 'viewer'
    const vwGet = await request(app).get(`/api/projects/${projectId}`).set('X-BriefReady-Auth', viewerTok);
    expect(vwGet.status).toBe(200);
    expect(vwGet.body.currentUserRole).toBe('viewer');
    expect((await request(app).get(`/api/projects/${projectId}/export/docx`).set('X-BriefReady-Auth', viewerTok)).status).toBe(200);

    // Viewer: brief:edit, clarity:manage, project:lock, collaborators:manage, project:delete -> 403 FORBIDDEN_ROLE
    const vwPatch = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('X-BriefReady-Auth', viewerTok)
      .send({ title: 'Hacked' });
    expect(vwPatch.status).toBe(403);
    expect(vwPatch.body.error.code).toBe('FORBIDDEN_ROLE');

    expect((await request(app).post(`/api/projects/${projectId}/chats`).set('X-BriefReady-Auth', viewerTok).send({ title: 'No' })).status).toBe(403);
    expect((await request(app).post(`/api/projects/${projectId}/chats/${chatId}/message`).set('X-BriefReady-Auth', viewerTok).send({ content: 'Hi' })).status).toBe(403);
    expect((await request(app).post(`/api/projects/${projectId}/clarity/publish`).set('X-BriefReady-Auth', viewerTok).send({ questions: [] })).status).toBe(403);
    expect((await request(app).post(`/api/projects/${projectId}/lock`).set('X-BriefReady-Auth', viewerTok).send({})).status).toBe(403);
    expect((await request(app).post(`/api/projects/${projectId}/collaborators/invite`).set('X-BriefReady-Auth', viewerTok).send({ role: 'editor' })).status).toBe(403);
    expect((await request(app).delete(`/api/projects/${projectId}`).set('X-BriefReady-Auth', viewerTok)).status).toBe(403);

    // Editor: brief:edit & clarity:manage allowed; project:lock, collaborators:manage, project:delete -> 403 FORBIDDEN_ROLE
    const edGet = await request(app).get(`/api/projects/${projectId}`).set('X-BriefReady-Auth', editorTok);
    expect(edGet.status).toBe(200);
    expect(edGet.body.currentUserRole).toBe('editor');
    expect((await request(app).post(`/api/projects/${projectId}/chats`).set('X-BriefReady-Auth', editorTok).send({ title: 'Ed Chat' })).status).toBe(201);

    const edClarity = await request(app)
      .post(`/api/projects/${projectId}/clarity/publish`)
      .set('X-BriefReady-Auth', editorTok)
      .send({
        questions: [
          {
            id: 'q_1',
            itemId: 'itm_1',
            priority: 'LOW',
            question: 'Confirm domain?',
            quotedContext: null,
            inputType: 'text',
            whyItMatters: 'Required for domain.'
          }
        ]
      });
    expect(edClarity.status, JSON.stringify(edClarity.body)).toBe(201);

    expect((await request(app).post(`/api/projects/${projectId}/lock`).set('X-BriefReady-Auth', editorTok).send({})).status).toBe(403);
    expect((await request(app).post(`/api/projects/${projectId}/collaborators/invite`).set('X-BriefReady-Auth', editorTok).send({ role: 'viewer' })).status).toBe(403);
    expect((await request(app).delete(`/api/projects/${projectId}`).set('X-BriefReady-Auth', editorTok)).status).toBe(403);

    // Zero-login Clarity Link still works without auth
    const pubClarityGet = await request(app).get(`/api/clarity/${edClarity.body.token}`);
    expect(pubClarityGet.status).toBe(200);

    // Owner: lock & delete allowed
    expect((await request(app).post(`/api/projects/${projectId}/lock`).set('X-BriefReady-Auth', ownerTok).send({})).status).toBe(200);
    expect((await request(app).delete(`/api/projects/${projectId}`).set('X-BriefReady-Auth', ownerTok)).status).toBe(204);
  });

  it('protects /api/speech/transcribe and /api/attachments/extract with requireSessionOrAuth', async () => {
    const app = createApp({
      userRepo: new InMemoryUserRepository(),
      projectRepo: new InMemoryProjectRepository(),
      streamingRunner: mockRunner
    });

    const unauthSpeech = await request(app).post('/api/speech/transcribe');
    expect(unauthSpeech.status).toBe(401);
    expect(unauthSpeech.body.error.code).toBe('SESSION_REQUIRED');

    const unauthAttach = await request(app).post('/api/attachments/extract');
    expect(unauthAttach.status).toBe(401);
    expect(unauthAttach.body.error.code).toBe('SESSION_REQUIRED');

    // With valid guest session cookie (from creating a project), request passes session gate
    const agent = request.agent(app);
    await agent.post('/api/projects').send({ title: 'Guest' });
    const withSession = await agent.post('/api/attachments/extract');
    expect(withSession.status).not.toBe(401);
  });
});
