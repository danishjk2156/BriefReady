import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { type StreamingTextRunner } from '../src/services/adaptionClient.js';
import { InMemoryUserRepository } from '../src/services/auth.service.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';
import { projectSseHub, type ProjectSseEvent } from '../src/services/sseHub.service.js';

function createStubRunner(): StreamingTextRunner {
  const validAudit = JSON.stringify({
    title: 'Shared Chat Brief',
    detectedLanguage: 'en',
    projectType: 'GENERAL',
    referenceIntent: 'none',
    items: [
      {
        id: 'itm_date_1',
        category: 'DATE',
        label: 'Deadline',
        value: 'Dec 25, 2026',
        tier: 'CONFIRMED',
        verbatimQuote: 'Dec 25, 2026'
      }
    ],
    vagueTerms: [],
    unsettledDecisions: [],
    checklist: [],
    questions: [],
    collisions: [],
    suggestedExclusions: []
  });
  return {
    async generateText() {
      return validAudit;
    },
    async streamText(_req, onChunk) {
      onChunk(validAudit);
      return validAudit;
    }
  } as unknown as StreamingTextRunner;
}

describe('Phase 16: Shared Chat Attribution, Auth Gate & Real-Time SSE Sync', () => {
  it('enforces 401/403 auth gate on owned projects, attributes shared chat messages, emits chat_created/message_created/brief_updated, and syncs across owner & editor', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const userRepo = new InMemoryUserRepository();
    const app = createApp({ projectRepo, userRepo, streamingRunner: createStubRunner() });

    // Owner registers & creates project
    const ownerReg = await request(app).post('/api/auth/register').send({
      name: 'Danish',
      email: 'danish-shared@briefready.test',
      password: 'password123'
    });
    expect(ownerReg.status).toBe(201);
    const ownerAuth = ownerReg.headers['x-briefready-auth'] as string;
    const ownerId = ownerReg.body.user.id as string;

    const createProj = await request(app)
      .post('/api/projects')
      .set('X-BriefReady-Auth', ownerAuth)
      .send({ title: 'Shared Chat Brief' });
    expect(createProj.status).toBe(201);
    const projectId = createProj.body.id as string;
    const chatId = createProj.body.chats[0].id as string;

    // 1. Unauthenticated requests to owned project or chat messages return 401 AUTH_REQUIRED
    const unauthProj = await request(app).get(`/api/projects/${projectId}`);
    expect(unauthProj.status).toBe(401);
    expect(unauthProj.body.error.code).toBe('AUTH_REQUIRED');

    const unauthMsgs = await request(app).get(`/api/projects/${projectId}/chats/${chatId}/messages`);
    expect(unauthMsgs.status).toBe(401);
    expect(unauthMsgs.body.error.code).toBe('AUTH_REQUIRED');

    // 2. Non-invited signed-up user gets 403 FORBIDDEN_COLLABORATOR
    const strangerReg = await request(app).post('/api/auth/register').send({
      name: 'Sayeedur',
      email: 'sayeedur-collab@briefready.test',
      password: 'password123'
    });
    expect(strangerReg.status).toBe(201);
    const editorAuth = strangerReg.headers['x-briefready-auth'] as string;
    const editorId = strangerReg.body.user.id as string;

    const deniedProj = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('X-BriefReady-Auth', editorAuth);
    expect(deniedProj.status).toBe(403);
    expect(deniedProj.body.error.code).toBe('FORBIDDEN_COLLABORATOR');

    const deniedMsgs = await request(app)
      .get(`/api/projects/${projectId}/chats/${chatId}/messages`)
      .set('X-BriefReady-Auth', editorAuth);
    expect(deniedMsgs.status).toBe(403);
    expect(deniedMsgs.body.error.code).toBe('FORBIDDEN_COLLABORATOR');

    // Owner posts a message first
    const ownerMsg = await request(app)
      .post(`/api/projects/${projectId}/chats/${chatId}/message`)
      .set('X-BriefReady-Auth', ownerAuth)
      .send({ content: 'hi' });
    expect(ownerMsg.status).toBe(200);
    expect(ownerMsg.body.userMessage.senderUserId).toBe(ownerId);
    expect(ownerMsg.body.userMessage.senderName).toBe('Danish');

    // Invite & join -> editor immediately sees full chat history
    const invRes = await request(app)
      .post(`/api/projects/${projectId}/collaborators/invite`)
      .set('X-BriefReady-Auth', ownerAuth);
    expect(invRes.status).toBe(201);

    const joinRes = await request(app)
      .post(`/api/projects/join/${invRes.body.token}`)
      .set('X-BriefReady-Auth', editorAuth);
    expect(joinRes.status).toBe(200);
    expect(joinRes.body.projectId).toBe(projectId);

    const editorHistory = await request(app)
      .get(`/api/projects/${projectId}/chats/${chatId}/messages`)
      .set('X-BriefReady-Auth', editorAuth);
    expect(editorHistory.status).toBe(200);
    expect(editorHistory.body.messages.length).toBeGreaterThanOrEqual(2);
    expect(editorHistory.body.messages[0].senderUserId).toBe(ownerId);
    expect(editorHistory.body.messages[0].senderName).toBe('Danish');

    // 3 & 4. Capture SSE events for chat_created, message_created, and brief_updated
    const events: ProjectSseEvent[] = [];
    const unsub = projectSseHub.onEvent((e) => events.push(e));

    const newChatRes = await request(app)
      .post(`/api/projects/${projectId}/chats`)
      .set('X-BriefReady-Auth', editorAuth)
      .send({ title: 'Design Review' });
    expect(newChatRes.status).toBe(201);
    const secondChatId = newChatRes.body.id as string;

    const editorMsgRes = await request(app)
      .post(`/api/projects/${projectId}/chats/${secondChatId}/message`)
      .set('X-BriefReady-Auth', editorAuth)
      .send({ content: 'Set deadline to Dec 25, 2026' });
    expect(editorMsgRes.status, JSON.stringify(editorMsgRes.body)).toBe(200);
    expect(editorMsgRes.body.userMessage.senderUserId).toBe(editorId);
    expect(editorMsgRes.body.userMessage.senderName).toBe('Sayeedur');

    const editorPatchRes = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('X-BriefReady-Auth', editorAuth)
      .send({ title: 'Shared Chat Brief vNext' });
    expect(editorPatchRes.status).toBe(200);
    unsub();

    expect(
      events.some(
        (e) =>
          e.event === 'chat_created' &&
          e.chatId === secondChatId &&
          e.actorName === 'Sayeedur'
      )
    ).toBe(true);
    expect(
      events.some(
        (e) =>
          e.event === 'message_created' &&
          e.chatId === secondChatId &&
          e.role === 'user' &&
          e.actorName === 'Sayeedur'
      )
    ).toBe(true);
    expect(
      events.some(
        (e) =>
          e.event === 'brief_updated' &&
          e.projectId === projectId &&
          e.version === editorPatchRes.body.version &&
          e.actorName === 'Sayeedur'
      )
    ).toBe(true);

    // 5. Owner immediately sees Editor's chat, message, and brief title update
    const ownerProjAfter = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('X-BriefReady-Auth', ownerAuth);
    expect(ownerProjAfter.status).toBe(200);
    expect(ownerProjAfter.body.title).toBe('Shared Chat Brief vNext');
    expect(ownerProjAfter.body.chats.some((c: { id: string }) => c.id === secondChatId)).toBe(true);

    const ownerSecondMsgs = await request(app)
      .get(`/api/projects/${projectId}/chats/${secondChatId}/messages`)
      .set('X-BriefReady-Auth', ownerAuth);
    expect(ownerSecondMsgs.status).toBe(200);
    expect(ownerSecondMsgs.body.messages[0].senderName).toBe('Sayeedur');
  });
});
