import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { type StreamingTextRunner } from '../src/services/adaptionClient.js';
import { InMemoryUserRepository } from '../src/services/auth.service.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';

function createStubRunner(): StreamingTextRunner {
  return {
    async generateText() {
      return JSON.stringify({ en: [], ta: [], hi: [] });
    },
    async *streamText() {
      yield '{}';
    }
  };
}

function makeQuestion(id: string, itemId: string, question: string) {
  return {
    id,
    itemId,
    priority: 'HIGH' as const,
    question,
    quotedContext: null,
    inputType: 'option_pills' as const,
    options: ['Option A', 'Option B']
  };
}

describe('Phase 14: Multi-round Clarity Link history, revoke, lock preservation & chat draft trigger', () => {
  it('supports publishing Clarity Link #1 -> submit -> Clarity Link #2, history ordering, manual revoke, and lock preservation', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const userRepo = new InMemoryUserRepository();
    const app = createApp({ projectRepo, userRepo, streamingRunner: createStubRunner() });
    const agent = request.agent(app);

    const createRes = await agent.post('/api/projects').send({ title: 'Multi-Round Clarity App' });
    expect(createRes.status).toBe(201);
    const projectId = createRes.body.id as string;

    // Publish Clarity Link #1
    const q1 = makeQuestion('q_round1', 'itm_design', 'Which visual style do you prefer?');
    const pub1 = await agent.post(`/api/projects/${projectId}/clarity/publish`).send({
      questions: [q1],
      label: 'Round 1 — Initial Scoping'
    });
    expect(pub1.status, JSON.stringify(pub1.body)).toBe(201);
    const token1 = pub1.body.token as string;

    // Client submits Clarity Link #1
    const sub1 = await request(app)
      .post(`/api/clarity/${token1}/submit`)
      .send({
        signerName: 'Asha Menon',
        signerRole: 'Founder',
        acknowledged: true,
        answers: [
          {
            questionId: 'q_round1',
            itemId: 'itm_design',
            value: 'Option A',
            isCustom: false
          }
        ]
      });
    expect(sub1.status).toBe(200);
    expect(sub1.body.status).toBe('SUBMITTED');

    // Publish Clarity Link #2 for follow-up Acceptance Criteria
    const q2 = makeQuestion('q_round2', 'itm_ac', 'Which acceptance criteria confirms launch?');
    const pub2 = await agent.post(`/api/projects/${projectId}/clarity/publish`).send({
      questions: [q2],
      label: 'Round 2 — Acceptance Criteria'
    });
    expect(pub2.status).toBe(201);
    const token2 = pub2.body.token as string;

    // Publish Clarity Link #3 concurrently (default revokePreviousActive=false)
    const q3 = makeQuestion('q_round3', 'itm_hosting', 'Who owns domain and hosting?');
    const pub3 = await agent.post(`/api/projects/${projectId}/clarity/publish`).send({
      questions: [q3],
      label: 'Round 3 — Hosting'
    });
    expect(pub3.status).toBe(201);
    const token3 = pub3.body.token as string;

    // History returns reverse chronological order with roundNumber, status, and signerName
    const histRes = await agent.get(`/api/projects/${projectId}/clarity/links`);
    expect(histRes.status).toBe(200);
    const links = histRes.body.links as Array<{
      id: string;
      token: string;
      roundNumber: number;
      label: string | null;
      status: string;
      signerName: string | null;
      signerRole: string | null;
    }>;
    expect(links).toHaveLength(3);
    expect(links.map((l) => l.roundNumber)).toEqual([3, 2, 1]);
    expect(links[0]?.status).toBe('ACTIVE');
    expect(links[1]?.status).toBe('ACTIVE');
    expect(links[2]?.status).toBe('SUBMITTED');
    expect(links[2]?.signerName).toBe('Asha Menon');
    expect(links[2]?.signerRole).toBe('Founder');

    // Manually revoke Clarity Link #2 without affecting #1 (SUBMITTED) or #3 (ACTIVE)
    const revoke2 = await agent.post(`/api/projects/${projectId}/clarity/${token2}/revoke`);
    expect(revoke2.status).toBe(200);
    expect(revoke2.body.link.status).toBe('REVOKED');

    // Revoking SUBMITTED Clarity Link #1 is rejected with 409
    const revokeSubmitted = await agent.post(`/api/projects/${projectId}/clarity/${token1}/revoke`);
    expect(revokeSubmitted.status).toBe(409);

    // Locking baseline revokes remaining ACTIVE links (#3) while preserving SUBMITTED (#1)
    const lockRes = await agent.post(`/api/projects/${projectId}/lock`).send({ waiveCritical: true });
    expect(lockRes.status).toBe(200);

    const histAfterLock = await agent.get(`/api/projects/${projectId}/clarity/links`);
    expect(histAfterLock.status).toBe(200);
    const byToken = new Map(
      (histAfterLock.body.links as typeof links).map((l) => [l.token, l])
    );
    expect(byToken.get(token1)?.status).toBe('SUBMITTED');
    expect(byToken.get(token2)?.status).toBe('REVOKED');
    expect(byToken.get(token3)?.status).toBe('REVOKED');
  });

  it('stages targeted questions and emits clarity_draft_ready when requested in chat', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const userRepo = new InMemoryUserRepository();
    const app = createApp({ projectRepo, userRepo, streamingRunner: createStubRunner() });
    const agent = request.agent(app);

    const createRes = await agent.post('/api/projects').send({ title: 'Chat Trigger Clarity' });
    const projectId = createRes.body.id as string;
    const chatId = createRes.body.chats[0].id as string;

    const msgRes = await agent
      .post(`/api/projects/${projectId}/chats/${chatId}/message`)
      .send({ content: 'create a clarity link for acceptance criteria' });
    expect(msgRes.status).toBe(200);
    expect(msgRes.body.assistantMessage.artifactMeta.type).toBe('clarity_draft_ready');
    expect(msgRes.body.assistantMessage.artifactMeta.questionIds).toContain('q_ac_done');
  });
});
