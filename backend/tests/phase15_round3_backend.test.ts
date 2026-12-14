import mammoth from 'mammoth';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { type StreamingTextRunner } from '../src/services/adaptionClient.js';
import { InMemoryUserRepository } from '../src/services/auth.service.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';
import { projectSseHub, type ProjectSseEvent } from '../src/services/sseHub.service.js';

function createStubRunner(): StreamingTextRunner {
  return {
    async generateText() {
      return '{}';
    },
    async *streamText() {
      yield '{}';
    }
  };
}

function makeConfirmedItem(id: string, label: string, value: string, quote: string) {
  return {
    id,
    category: 'DELIVERABLE' as const,
    label,
    value,
    tier: 'CONFIRMED' as const,
    confirmationState: 'CLIENT_CONFIRMED' as const,
    verbatimQuote: quote,
    verifiedOffset: { start: 0, end: quote.length },
    matchStatus: 'exact' as const,
    translatedGloss: null,
    provenance: {
      source: 'Freelancer Draft' as const,
      timestamp: new Date().toISOString()
    }
  };
}

describe('Phase 15: Round 3 backend features (versions, change orders, auth + migration, SSE)', () => {
  it('records version snapshots, computes diffs, rolls back drafts, and blocks rollback when locked', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const userRepo = new InMemoryUserRepository();
    const app = createApp({ projectRepo, userRepo, streamingRunner: createStubRunner() });
    const agent = request.agent(app);

    const createRes = await agent.post('/api/projects').send({ title: 'Versioned App' });
    expect(createRes.status).toBe(201);
    const projectId = createRes.body.id as string;
    expect(createRes.body.version).toBe(1);

    const patchV2 = await agent.patch(`/api/projects/${projectId}`).send({
      items: [makeConfirmedItem('deliv_1', 'Landing Page', 'Responsive 1-page site', '1-page site')],
      explicitExclusions: [{ id: 'exc_1', text: 'No mobile app', origin: 'Manual Edit', locked: false }]
    });
    expect(patchV2.status, JSON.stringify(patchV2.body)).toBe(200);
    expect(patchV2.body.version).toBe(2);

    const patchV3 = await agent.patch(`/api/projects/${projectId}`).send({
      items: [
        makeConfirmedItem('deliv_1', 'Landing Page', 'Responsive 3-page site', '3-page site'),
        makeConfirmedItem('deliv_2', 'Blog CMS', 'Markdown blog', 'Markdown blog')
      ]
    });
    expect(patchV3.status).toBe(200);
    expect(patchV3.body.version).toBe(3);

    const versionsRes = await agent.get(`/api/projects/${projectId}/versions`);
    expect(versionsRes.status).toBe(200);
    expect(versionsRes.body.versions.map((v: { version: number }) => v.version)).toEqual([3, 2, 1]);

    const diffRes = await agent.get(`/api/projects/${projectId}/versions/compare?from=v1&to=v2`);
    expect(diffRes.status).toBe(200);
    expect(diffRes.body.addedItems).toHaveLength(1);
    expect(diffRes.body.addedItems[0].id).toBe('deliv_1');
    expect(diffRes.body.addedExclusions).toContain('No mobile app');

    const rollbackEvents: ProjectSseEvent[] = [];
    const unsub = projectSseHub.onEvent((evt) => rollbackEvents.push(evt));

    const rollbackRes = await agent.post(`/api/projects/${projectId}/versions/1/rollback`);
    unsub();
    expect(rollbackRes.status).toBe(200);
    expect(rollbackRes.body.version).toBe(4);
    expect(rollbackRes.body.briefData.items).toHaveLength(0);
    expect(rollbackEvents.some((e) => e.event === 'version_rolled_back' && e.projectId === projectId)).toBe(
      true
    );

    const lockRes = await agent.post(`/api/projects/${projectId}/lock`).send({ waiveCritical: true });
    expect(lockRes.status).toBe(200);

    const lockedRollback = await agent.post(`/api/projects/${projectId}/versions/1/rollback`);
    expect(lockedRollback.status).toBe(409);
    expect(lockedRollback.body.error.code).toBe('BASELINE_LOCKED');
  });

  it('publishes Change-Order link, appends CO-1 on client sign-off, emits SSE, and includes addendum in .docx', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const userRepo = new InMemoryUserRepository();
    const app = createApp({ projectRepo, userRepo, streamingRunner: createStubRunner() });
    const agent = request.agent(app);

    const createRes = await agent.post('/api/projects').send({ title: 'Locked Storefront' });
    const projectId = createRes.body.id as string;
    await agent.patch(`/api/projects/${projectId}`).send({
      items: [makeConfirmedItem('deliv_store', 'Storefront', '12 product pages', '12 product pages')]
    });
    await agent.post(`/api/projects/${projectId}/lock`).send({ waiveCritical: true });

    const coPublishRes = await agent.post(`/api/projects/${projectId}/change-orders/publish`).send({
      title: 'Automated GST & Loyalty App',
      scopeItems: ['Automated GST calculation API', 'Native iOS/Android loyalty app'],
      costDelta: '+₹45,000',
      timelineDelta: '+3 weeks'
    });
    expect(coPublishRes.status).toBe(201);
    const token = coPublishRes.body.token as string;
    expect(token).toBeTruthy();

    const publicGet = await request(app).get(`/api/clarity/${token}`);
    expect(publicGet.status).toBe(200);
    expect(publicGet.body.linkType).toBe('change_order');
    expect(publicGet.body.changeOrderPayload.title).toBe('Automated GST & Loyalty App');

    const sseEvents: ProjectSseEvent[] = [];
    const unsub = projectSseHub.onEvent((evt) => sseEvents.push(evt));

    const submitRes = await request(app).post(`/api/clarity/${token}/submit`).send({
      signerName: 'Arjun Mehta',
      signerRole: 'Founder',
      acknowledged: true,
      decision: 'approved',
      answers: []
    });
    unsub();

    expect(submitRes.status).toBe(200);
    expect(submitRes.body.status).toBe('SUBMITTED');
    expect(submitRes.body.changeOrder.code).toBe('CO-1');
    expect(submitRes.body.changeOrder.decision).toBe('approved');
    expect(
      sseEvents.some((e) => e.event === 'change_order_submitted' && e.projectId === projectId)
    ).toBe(true);

    const updatedProjRes = await agent.get(`/api/projects/${projectId}`);
    expect(updatedProjRes.status).toBe(200);
    expect(updatedProjRes.body.briefData.changeOrders).toHaveLength(1);
    expect(updatedProjRes.body.lockedSnapshot.changeOrders).toHaveLength(1);
    expect(updatedProjRes.body.lockedSnapshot.changeOrders[0].code).toBe('CO-1');

    const docxRes = await agent
      .get(`/api/projects/${projectId}/export/docx`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(docxRes.status).toBe(200);
    const extracted = await mammoth.extractRawText({ buffer: docxRes.body as Buffer });
    expect(extracted.value).toContain('Approved Change-Order Addendum');
    expect(extracted.value).toContain('CO-1');
    expect(extracted.value).toContain('Automated GST & Loyalty App');
  });

  it('registers user, migrates guest projects, and unlocks cross-device access via X-BriefReady-Auth', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const userRepo = new InMemoryUserRepository();
    const app = createApp({ projectRepo, userRepo, streamingRunner: createStubRunner() });

    const deviceAAgent = request.agent(app);
    const guestProj = await deviceAAgent.post('/api/projects').send({ title: 'Laptop Brief' });
    expect(guestProj.status).toBe(201);
    const projectId = guestProj.body.id as string;

    const regRes = await deviceAAgent.post('/api/auth/register').send({
      name: 'Danish',
      email: 'danish@briefready.dev',
      password: 'supersecretpassword'
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.email).toBe('danish@briefready.dev');
    expect(regRes.body.migratedCount).toBe(1);
    const authToken = regRes.headers['x-briefready-auth'] as string;
    expect(authToken).toBeTruthy();

    // Fresh Device B (no auth cookie/header) gets 401 AUTH_REQUIRED on an owned project
    const unauthDeviceB = await request(app).get(`/api/projects/${projectId}`);
    expect(unauthDeviceB.status).toBe(401);

    // Device B with X-BriefReady-Auth header CAN access the migrated project
    const authedDeviceB = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('X-BriefReady-Auth', authToken);
    expect(authedDeviceB.status).toBe(200);
    expect(authedDeviceB.body.title).toBe('Laptop Brief');

    // Wrong password rejected; correct password succeeds
    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'danish@briefready.dev',
      password: 'wrongpassword'
    });
    expect(badLogin.status).toBe(401);

    const goodLogin = await request(app).post('/api/auth/login').send({
      email: 'danish@briefready.dev',
      password: 'supersecretpassword'
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.headers['x-briefready-auth']).toBeTruthy();

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('X-BriefReady-Auth', goodLogin.headers['x-briefready-auth'] as string);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.name).toBe('Danish');
  });

  it('isolates projects across logout and switching to a different account in the same browser', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const userRepo = new InMemoryUserRepository();
    const app = createApp({ projectRepo, userRepo, streamingRunner: createStubRunner() });

    const browser = request.agent(app);

    // 1. User A registers and creates a project in Browser Session S
    const regA = await browser.post('/api/auth/register').send({
      email: 'usera@briefready.dev',
      password: 'password123',
      name: 'User A'
    });
    expect(regA.status).toBe(201);

    const createA = await browser.post('/api/projects').send({ title: 'User A Secret Brief' });
    expect(createA.status).toBe(201);

    const listA = await browser.get('/api/projects');
    expect(listA.status).toBe(200);
    expect(listA.body.projects).toHaveLength(1);
    expect(listA.body.projects[0].title).toBe('User A Secret Brief');

    // 2. User A logs out -> GET /api/projects returns [] and clears session transport
    const logoutRes = await browser.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers['x-briefready-auth']).toBe('');
    expect(logoutRes.headers['x-briefready-session']).toBe('');

    const listAfterLogout = await browser.get('/api/projects');
    expect(listAfterLogout.status).toBe(200);
    expect(listAfterLogout.body.projects).toEqual([]);

    // 3. User B registers on the same browser -> GET /api/projects returns []
    const regB = await browser.post('/api/auth/register').send({
      email: 'userb@briefready.dev',
      password: 'password123',
      name: 'User B'
    });
    expect(regB.status).toBe(201);

    const listB = await browser.get('/api/projects');
    expect(listB.status).toBe(200);
    expect(listB.body.projects).toEqual([]);
  });
});
