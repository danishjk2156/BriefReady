import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { LlmAuditOutput } from '../src/schemas/audit.schema.js';
import type { StreamingTextRunner } from '../src/services/adaptionClient.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';

function createIntentMockRunner(): StreamingTextRunner {
  const initialAudit: LlmAuditOutput = {
    title: 'Bakery Website',
    detectedLanguage: 'en',
    projectType: 'PORTFOLIO_BROCHURE',
    items: [
      {
        id: 'itm_1',
        category: 'DELIVERABLE',
        label: 'Bakery Website',
        value: '5-page bakery website',
        tier: 'CONFIRMED',
        verbatimQuote: '5-page bakery website',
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
      }
    ],
    vagueTerms: [],
    unsettledDecisions: [],
    checklist: [{ id: 'chk_1', text: 'Bakery Website: 5-page bakery website', isConfirmed: true, completed: false }],
    questions: [
      {
        id: 'q_1',
        itemId: 'itm_2',
        priority: 'HIGH',
        question: 'What is your target budget?',
        quotedContext: null,
        inputType: 'option_pills',
        options: ['$1,500', '$3,000']
      }
    ],
    collisions: [],
    suggestedExclusions: ['Automated tax calculation']
  };

  return {
    async streamText(_req, onDelta) {
      const json = JSON.stringify(initialAudit);
      if (onDelta) onDelta(json);
      return json;
    },
    async generateText(req) {
      if (typeof req.input === 'string' && req.input.includes('"question"')) {
        if (req.input.includes('exclude')) {
          return 'Explicitly excluded: Automated tax calculation.';
        }
        return 'Still missing: Project Budget (To be confirmed).';
      }
      return JSON.stringify({
        classification: 'freelancer_edit',
        add_items: [],
        update_items: [],
        remove_item_ids: [],
        resolve_item_ids: [],
        add_exclusions: req.input && typeof req.input === 'string' && req.input.includes('Exclude shipping') ? ['Shipping'] : [],
        resolve_collision_ids: [],
        set_approver: null,
        chat_reply_summary: 'Updated brief.'
      });
    }
  };
}

describe('Phase 10 — Smart Intent Router (chat_qa vs brief_update vs scope_guard)', () => {
  it('routes greetings & brief Q&A to chat_qa without mutating brief, and routes pastes/locked asks properly', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const streamingRunner = createIntentMockRunner();
    const app = createApp({ projectRepo, streamingRunner });
    const agent = request.agent(app);

    const createRes = await agent.post('/api/projects').send({ title: 'Bakery Website' });
    expect(createRes.status).toBe(201);
    const projectId = createRes.body.id as string;
    const chatId = createRes.body.chats[0].id as string;

    // 1. Typing "hi" -> chat_qa, didUpdateBrief: false, brief untouched
    const hiRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
      content: 'hi'
    });
    expect(hiRes.status).toBe(200);
    expect(hiRes.body.intent).toBe('chat_qa');
    expect(hiRes.body.didUpdateBrief).toBe(false);
    expect(hiRes.body.version).toBe(1);
    expect(hiRes.body.briefData.items).toHaveLength(0);
    expect(hiRes.body.assistantMessage.artifactMeta.didUpdateBrief).toBe(false);

    // 2. Pasting a WhatsApp/email client message -> brief_update, didUpdateBrief: true
    const pasteRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
      content: '[10:15 AM] Client: Hi, we need a 5-page bakery website.'
    });
    expect(pasteRes.status).toBe(200);
    expect(pasteRes.body.intent).toBe('brief_update');
    expect(pasteRes.body.didUpdateBrief).toBe(true);
    expect(pasteRes.body.changedIds.length).toBeGreaterThan(0);
    expect(pasteRes.body.briefData.items.some((i: { label: string }) => i.label === 'Bakery Website')).toBe(true);

    // 3. Asking "what is still missing in this brief?" -> chat_qa, brief untouched
    const qaRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
      content: 'what is still missing in this brief?'
    });
    expect(qaRes.status).toBe(200);
    expect(qaRes.body.intent).toBe('chat_qa');
    expect(qaRes.body.didUpdateBrief).toBe(false);
    expect(qaRes.body.version).toBe(1);
    expect(qaRes.body.changedIds).toHaveLength(0);
    expect(qaRes.body.assistantMessage.content).toContain('Project Budget');

    // 3b. Explicit edit instruction -> brief_update, bumps version to v2
    const editRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
      content: 'Exclude shipping'
    });
    expect(editRes.status).toBe(200);
    expect(editRes.body.intent).toBe('brief_update');
    expect(editRes.body.didUpdateBrief).toBe(true);
    expect(editRes.body.version).toBe(2);
    expect(editRes.body.changedIds.length).toBeGreaterThan(0);

    // Add an exclusion and lock baseline
    await agent.patch(`/api/projects/${projectId}`).send({
      explicitExclusions: [
        { id: 'exc_1', text: 'Automated tax calculation', origin: 'Manual Edit', locked: false }
      ]
    });
    const lockRes = await agent.post(`/api/projects/${projectId}/lock`).send({
      waiveCritical: true,
      waiverReason: 'Approved'
    });
    expect(lockRes.status).toBe(200);

    // 4a. On locked brief, asking "what did we exclude?" -> chat_qa (no Scope Creep Guard)
    const exclQaRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
      content: 'what did we exclude?'
    });
    expect(exclQaRes.status).toBe(200);
    expect(exclQaRes.body.intent).toBe('chat_qa');
    expect(exclQaRes.body.didUpdateBrief).toBe(false);
    expect(exclQaRes.body.assistantMessage.content).toContain('Automated tax calculation');
    expect(exclQaRes.body.assistantMessage.artifactMeta.scopeCheck).toBeUndefined();

    // 4b. On locked brief, pasting new client feature ask -> scope_guard
    const creepRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
      content: 'Please also add automated tax calculation to checkout.'
    });
    expect(creepRes.status).toBe(200);
    expect(creepRes.body.intent).toBe('scope_guard');
    expect(creepRes.body.assistantMessage.artifactMeta.scopeCheck.diffs[0].matchedExclusionId).toBe('exc_1');
  });

  it('routes short/vague build prompts on an empty project to brief_update (initial_audit) while keeping greetings and meta-questions in chat_qa', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const shortPromptRunner: StreamingTextRunner = {
      async generateText() {
        return JSON.stringify({ intent: 'chat_qa' });
      },
      async streamText(params) {
        const quote = params.input;
        const payload: LlmAuditOutput = {
          title: 'Website Project',
          detectedLanguage: 'en',
          projectType: 'PORTFOLIO_BROCHURE',
          items: [
            {
              id: 'itm_1',
              category: 'DELIVERABLE',
              label: 'Website Deliverable',
              value: quote,
              tier: 'CONFIRMED',
              verbatimQuote: quote,
              translatedGloss: null,
              vagueTerm: null
            },
            {
              id: 'itm_2',
              category: 'DATE',
              label: 'Target Launch Date',
              value: 'To be confirmed',
              tier: 'MISSING',
              verbatimQuote: null,
              translatedGloss: null,
              vagueTerm: null
            }
          ],
          vagueTerms: [],
          unsettledDecisions: [],
          checklist: [{ id: 'chk_1', text: 'Website Deliverable', isConfirmed: true }],
          questions: [
            {
              id: 'q_1',
              itemId: 'itm_2',
              priority: 'HIGH',
              question: 'What is your target launch date?',
              quotedContext: null,
              inputType: 'text',
              options: null,
              whyItMatters: 'Protects schedule.'
            }
          ]
        };
        return JSON.stringify(payload);
      }
    };
    const app = createApp({ projectRepo, streamingRunner: shortPromptRunner });
    const agent = request.agent(app);

    for (const prompt of ['make a website', 'make a beautiful website', 'build me a sleek app']) {
      const createRes = await agent.post('/api/projects').send({ title: 'Untitled Scope Brief' });
      expect(createRes.status).toBe(201);
      const projectId = createRes.body.id as string;
      const chatId = createRes.body.chats[0].id as string;

      // Greetings & app meta-questions stay in chat_qa
      const metaRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
        content: 'what does BriefReady do?'
      });
      expect(metaRes.status).toBe(200);
      expect(metaRes.body.intent).toBe('chat_qa');
      expect(metaRes.body.didUpdateBrief).toBe(false);
      expect(metaRes.body.briefData.items).toHaveLength(0);

      // Short/vague build prompt runs initial_audit and populates brief + open gaps
      const buildRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
        content: prompt
      });
      expect(buildRes.status).toBe(200);
      expect(buildRes.body.intent).toBe('brief_update');
      expect(buildRes.body.didUpdateBrief).toBe(true);
      expect(buildRes.body.briefData.items.length).toBeGreaterThan(0);
      const openItems = (buildRes.body.briefData.items as Array<{ tier: string }>).filter(
        (i) => i.tier !== 'CONFIRMED'
      );
      expect(openItems.length).toBeGreaterThan(0);
    }
  });
});
