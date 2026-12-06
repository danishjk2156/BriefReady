import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { LlmAuditOutput } from '../src/schemas/audit.schema.js';
import type { StreamingTextRunner } from '../src/services/adaptionClient.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';

function createWorkspaceMockRunner(): StreamingTextRunner {
  const initialAudit: LlmAuditOutput = {
    title: 'Bakery Website',
    detectedLanguage: 'en',
    items: [
      {
        id: 'itm_1',
        category: 'DELIVERABLE',
        label: 'Bakery Website',
        value: '5-page responsive bakery website',
        tier: 'CONFIRMED',
        verbatimQuote: '5-page responsive bakery website',
        translatedGloss: null,
        vagueTerm: null
      },
      {
        id: 'itm_2',
        category: 'CONSTRAINT',
        label: 'Project Budget',
        value: 'To be confirmed',
        tier: 'MISSING',
        verbatimQuote: null,
        translatedGloss: null,
        vagueTerm: null
      },
      {
        id: 'itm_3',
        category: 'RESPONSIBILITY',
        label: 'Content Ownership',
        value: 'To be confirmed',
        tier: 'MISSING',
        verbatimQuote: null,
        translatedGloss: null,
        vagueTerm: null
      }
    ],
    vagueTerms: [],
    unsettledDecisions: [],
    checklist: [
      { id: 'chk_1', text: '5-page responsive bakery website', isConfirmed: true, completed: false },
      { id: 'chk_2', text: 'Project Budget: To be confirmed', isConfirmed: false, completed: false }
    ],
    questions: [
      {
        id: 'q_1',
        itemId: 'itm_2',
        priority: 'HIGH',
        question: 'What is your fixed project budget?',
        quotedContext: null,
        inputType: 'text'
      },
      {
        id: 'q_2',
        itemId: 'itm_3',
        priority: 'MEDIUM',
        question: 'Who will provide final photos and copy?',
        quotedContext: null,
        inputType: 'option_pills',
        options: ['Client provides all', 'Freelancer drafts placeholders']
      }
    ],
    collisions: [],
    suggestedExclusions: []
  };

  return {
    streamText: vi.fn(async () => JSON.stringify(initialAudit)),
    generateText: vi.fn(async (req: { input: string }) => {
      if (typeof req.input === 'string' && req.input.includes('"questions"')) {
        const parsed = JSON.parse(req.input) as {
          questions: Array<{ id: string; itemId: string; question: string; options: string[] | null }>;
        };
        return JSON.stringify({
          en: parsed.questions,
          ta: parsed.questions.map((q) => ({ ...q, question: `TA: ${q.question}` })),
          hi: parsed.questions.map((q) => ({ ...q, question: `HI: ${q.question}` }))
        });
      }
      if (typeof req.input === 'string' && req.input.includes('newMessage')) {
        const parsed = JSON.parse(req.input) as { newMessage: string };
        if (parsed.newMessage.includes('Exclude automated tax calculation')) {
          return JSON.stringify({
            classification: 'freelancer_edit',
            add_items: [],
            update_items: [],
            resolve_item_ids: [],
            add_exclusions: ['Automated tax calculation'],
            resolve_collision_ids: [],
            set_approver: 'Maya Patel',
            chat_reply_summary: 'Added exclusion and assigned Maya Patel as approver.'
          });
        }
        return JSON.stringify({
          classification: 'client_followup',
          add_items: [],
          update_items: [
            {
              item_id: 'itm_2',
              new_value: '$2,500 fixed',
              verbatim_quote: '$2,500 fixed'
            }
          ],
          resolve_item_ids: [],
          add_exclusions: [],
          resolve_collision_ids: [],
          set_approver: null,
          chat_reply_summary: 'Updated Project Budget to $2,500 fixed.'
        });
      }
      return JSON.stringify({});
    })
  };
}

describe('Phase 7 & 8 — Multi-Chat Projects, Continuous Brief Patching & .docx Export', () => {
  it('supports unlimited chats per project, continuous patching, Clarity system sync, ScopeGuard, and valid binary .docx export', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const streamingRunner = createWorkspaceMockRunner();
    const app = createApp({ projectRepo, streamingRunner });
    const agent = request.agent(app);

    // 1. Create project + initial chat
    const createRes = await agent.post('/api/projects').send({ title: 'Untitled Scope Brief' });
    expect(createRes.status).toBe(201);
    const projectId = createRes.body.id as string;
    const chat1Id = createRes.body.chats[0].id as string;
    expect(createRes.body.version).toBe(1);

    // 2. Turn 1 in Chat 1 -> Initial Audit (v1)
    const turn1 = await agent.post(`/api/projects/${projectId}/chats/${chat1Id}/message`).send({
      content: 'Need a 5-page responsive bakery website built cleanly.',
      sourceType: 'paste'
    });
    expect(turn1.status).toBe(200);
    expect(turn1.body.project.title).toBe('Bakery Website');
    expect(turn1.body.version).toBe(1);
    expect(turn1.body.briefData.items).toHaveLength(3);

    // 3. Turn 2 in Chat 1 -> Continuous Draft Patch (v2)
    const turn2 = await agent.post(`/api/projects/${projectId}/chats/${chat1Id}/message`).send({
      content: 'Exclude automated tax calculation, and Maya is the approver.',
      sourceType: 'instruction'
    });
    expect(turn2.status).toBe(200);
    expect(turn2.body.version).toBe(2);
    expect(turn2.body.briefData.explicitExclusions[0].text).toBe('Automated tax calculation');
    expect(turn2.body.briefData.acceptanceCriteria[0].approver).toBe('Maya Patel');

    // 4. Create 2nd chat thread on SAME project & patch brief to v3
    const chat2Res = await agent.post(`/api/projects/${projectId}/chats`).send({ title: 'WhatsApp Follow-ups' });
    expect(chat2Res.status).toBe(201);
    const chat2Id = chat2Res.body.id as string;

    const turn3 = await agent.post(`/api/projects/${projectId}/chats/${chat2Id}/message`).send({
      content: 'Client wrote: our budget is $2,500 fixed.',
      sourceType: 'paste'
    });
    expect(turn3.status).toBe(200);
    expect(turn3.body.version).toBe(3);
    expect(turn3.body.briefData.items.find((i: { id: string }) => i.id === 'itm_2').value).toBe('$2,500 fixed');

    // 5. Optimistic concurrency conflict guard on PATCH
    const stalePatch = await agent.patch(`/api/projects/${projectId}`).send({
      expectedVersion: 1,
      title: 'Stale Overwrite Attempt'
    });
    expect(stalePatch.status).toBe(409);
    expect(stalePatch.body.error.code).toBe('VERSION_CONFLICT');

    // 6. Publish Clarity Link from project & submit client sign-off -> syncs v4 + system msg in Chat 2
    const pubRes = await agent.post(`/api/projects/${projectId}/clarity/publish`).send({});
    expect(pubRes.status).toBe(201);
    const token = pubRes.body.token as string;
    expect(pubRes.body.whatsAppInviteText).toContain(token);

    const submitRes = await request(app)
      .post(`/api/clarity/${token}/submit`)
      .send({
        signerName: 'Maya Patel',
        signerRole: 'Founder',
        acknowledged: true,
        requireSignOff: true,
        answers: [{ questionId: 'q_2', answer: 'Client provides all', isCustom: false, language: 'en' }]
      });
    expect(submitRes.status).toBe(200);

    const msgsRes = await agent.get(`/api/projects/${projectId}/chats/${chat2Id}/messages`);
    expect(msgsRes.status).toBe(200);
    expect(msgsRes.body.messages.some((m: { role: string; sourceType: string }) => m.role === 'system' && m.sourceType === 'clarity_sync')).toBe(true);

    // 7. Export real binary .docx (zip magic bytes PK)
    const docxRes = await agent
      .get(`/api/projects/${projectId}/export/docx`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(docxRes.status).toBe(200);
    expect(docxRes.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    const buf = docxRes.body as Buffer;
    expect(buf.length).toBeGreaterThan(1500);
    expect(buf.subarray(0, 2).toString('utf8')).toBe('PK');

    // 8. Lock Baseline -> Scope Creep Guard runs inline in chat & ignores greetings
    const lockRes = await agent.post(`/api/projects/${projectId}/lock`).send({});
    expect(lockRes.status).toBe(200);
    expect(lockRes.body.status).toBe('locked');

    const greetingMsg = await agent.post(`/api/projects/${projectId}/chats/${chat2Id}/message`).send({
      content: 'Hey quick update, hope you are well! Thanks.',
      sourceType: 'paste'
    });
    expect(greetingMsg.status).toBe(200);
    expect(greetingMsg.body.assistantMessage.artifactMeta.scopeCheck.diffs).toHaveLength(0);

    const creepMsg = await agent.post(`/api/projects/${projectId}/chats/${chat2Id}/message`).send({
      content: 'Please also include automated tax calculation in checkout.',
      sourceType: 'paste'
    });
    expect(creepMsg.status).toBe(200);
    expect(creepMsg.body.assistantMessage.artifactMeta.scopeCheck.diffs[0].matchedExclusionText).toBe(
      'Automated tax calculation'
    );
  });
});
