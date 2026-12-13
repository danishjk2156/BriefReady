import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { AdaptionResponsesClient, type StreamingTextRunner } from '../src/services/adaptionClient.js';
import { InMemoryUserRepository } from '../src/services/auth.service.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';
import { projectSseHub, type ProjectSseEvent } from '../src/services/sseHub.service.js';
import { inspectReferenceUrls } from '../src/services/urlReference.service.js';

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

describe('Phase 16: Production upgrades (collaborators, 409 conflict + SSE, vision fallback, SSRF)', () => {
  it('creates 7-day collaborator invite, blocks unauthenticated join with 401, and grants collaborator access', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const userRepo = new InMemoryUserRepository();
    const app = createApp({ projectRepo, userRepo, streamingRunner: createStubRunner() });

    const ownerAgent = request.agent(app);
    const regOwner = await ownerAgent.post('/api/auth/register').send({
      name: 'Owner',
      email: 'owner@briefready.test',
      password: 'password123'
    });
    expect(regOwner.status).toBe(201);

    const created = await ownerAgent.post('/api/projects').send({ title: 'Shared Brief' });
    expect(created.status).toBe(201);
    const projectId = created.body.id as string;

    const inviteRes = await ownerAgent.post(`/api/projects/${projectId}/collaborators/invite`);
    expect(inviteRes.status).toBe(201);
    const inviteToken = inviteRes.body.token as string;
    expect(inviteRes.body.url).toContain(`/workspace/join/${inviteToken}`);

    // Unauthenticated join must return 401
    const unauthJoin = await request(app).post(`/api/projects/join/${inviteToken}`);
    expect(unauthJoin.status).toBe(401);

    // Teammate registers on a different device and joins via invite token
    const teammateRes = await request(app).post('/api/auth/register').send({
      name: 'Teammate',
      email: 'teammate@briefready.test',
      password: 'password123'
    });
    expect(teammateRes.status).toBe(201);
    const teammateAuth = teammateRes.headers['x-briefready-auth'] as string;

    const joinRes = await request(app)
      .post(`/api/projects/join/${inviteToken}`)
      .set('X-BriefReady-Auth', teammateAuth);
    expect(joinRes.status).toBe(200);
    expect(joinRes.body.project.id).toBe(projectId);

    // Teammate can now read and patch the shared project
    const getShared = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('X-BriefReady-Auth', teammateAuth);
    expect(getShared.status).toBe(200);

    // Emit SSE brief_updated on PATCH and enforce 409 VERSION_CONFLICT
    const sseEvents: ProjectSseEvent[] = [];
    const unsub = projectSseHub.onEvent((e) => sseEvents.push(e));
    const patchRes = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('X-BriefReady-Auth', teammateAuth)
      .send({ expectedVersion: 1, title: 'Shared Brief Updated' });
    unsub();
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.version).toBe(2);
    expect(sseEvents.some((e) => e.event === 'brief_updated' && e.projectId === projectId)).toBe(true);

    const conflictRes = await ownerAgent
      .patch(`/api/projects/${projectId}`)
      .send({ expectedVersion: 1, title: 'Stale Write' });
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.error.code).toBe('VERSION_CONFLICT');
    expect(conflictRes.body.error.details.latestProject.version).toBe(2);
  });

  it('invokes ADAPTION_VISION_FALLBACK_MODEL when primary vision model fails with 503', async () => {
    const prevFallback = env.ADAPTION_VISION_FALLBACK_MODEL;
    env.ADAPTION_VISION_FALLBACK_MODEL = 'fallback-vision-model';

    const calledModels: string[] = [];
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { model?: string };
      calledModels.push(parsed.model ?? '');
      if (parsed.model === 'gemma-4-31b-it') {
        return new Response('Upstream unavailable', { status: 503 });
      }
      return new Response(
        JSON.stringify({
          output_text:
            '[Extracted Text]\nFallback OCR text\n\n[Visual Style Summary]\nClean dark theme\n\n[Observed UI & Actions]\nNavbar'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    try {
      const client = new AdaptionResponsesClient({
        apiKey: 'test-key',
        baseUrl: 'https://api.example.test/api/v1',
        visionModel: 'gemma-4-31b-it',
        fetchImpl: fetchMock as unknown as typeof fetch
      });
      const out = await client.extractTextFromImage({
        buffer: Buffer.from('fake-img'),
        mimeType: 'image/jpeg'
      });
      expect(out.extractedText).toContain('Fallback OCR text');
      expect(calledModels).toContain('gemma-4-31b-it');
      expect(calledModels).toContain('fallback-vision-model');
    } finally {
      env.ADAPTION_VISION_FALLBACK_MODEL = prevFallback;
    }
  });

  it('rejects SSRF loopback and metadata URLs safely', async () => {
    const results = await inspectReferenceUrls(
      'Check http://127.0.0.1:8080/admin and http://169.254.169.254/latest/meta-data/'
    );
    expect(results.every((r) => Boolean(r.error))).toBe(true);
    expect(results.every((r) => r.observedSections.length === 0 && r.observedFeatures.length === 0)).toBe(
      true
    );
  });
});
