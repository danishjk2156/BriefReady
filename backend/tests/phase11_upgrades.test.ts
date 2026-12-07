import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { LlmAuditOutput } from '../src/schemas/audit.schema.js';
import type { StreamingTextRunner } from '../src/services/adaptionClient.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';
import { evaluateRubricAndLint } from '../src/services/readinessAndLinter.js';

function createStubRunner(): StreamingTextRunner {
  const auditOutput: LlmAuditOutput = {
    title: 'Boutique Bakery Site',
    detectedLanguage: 'en',
    projectType: 'ECOMMERCE',
    items: [
      {
        id: 'itm_1',
        category: 'DELIVERABLE',
        label: 'Online Bakery Website',
        value: 'Online bakery website with Stripe checkout',
        tier: 'CONFIRMED',
        verbatimQuote: 'online bakery website',
        translatedGloss: null,
        vagueTerm: null
      },
      {
        id: 'itm_tech_1',
        category: 'TECHNICAL',
        label: 'Tech Stack & Payments',
        value: 'Next.js and Stripe checkout',
        tier: 'CONFIRMED',
        verbatimQuote: 'Next.js and Stripe checkout',
        translatedGloss: null,
        vagueTerm: null
      },
      {
        id: 'itm_date_1',
        category: 'DATE',
        label: 'Launch Timeline',
        value: 'To be confirmed',
        tier: 'UNCLEAR',
        verbatimQuote: 'ASAP',
        translatedGloss: null,
        vagueTerm: 'ASAP'
      }
    ],
    vagueTerms: [{ term: 'ASAP', quote: 'ASAP', risk: 'No concrete launch date.' }],
    unsettledDecisions: [],
    checklist: [
      { id: 'chk_1', text: 'Online bakery website with Stripe checkout', isConfirmed: true, completed: false },
      { id: 'chk_2', text: 'Launch Timeline: To be confirmed', isConfirmed: false, completed: false }
    ],
    questions: [
      {
        id: 'q_1',
        itemId: 'itm_date_1',
        priority: 'HIGH',
        question: 'What is your target launch date?',
        quotedContext: 'ASAP',
        inputType: 'date_picker',
        options: null
      }
    ],
    collisions: [],
    suggestedExclusions: []
  };

  return {
    async streamText(_req, onChunk) {
      const json = JSON.stringify(auditOutput);
      onChunk(json);
      return json;
    },
    async generateText(req) {
      if (req.systemInstruction.includes('Classify')) {
        return JSON.stringify({ intent: 'brief_update' });
      }
      return JSON.stringify({
        en: [
          {
            id: 'q_1',
            itemId: 'itm_date_1',
            question: 'What is your target launch date?',
            options: null
          }
        ],
        ta: [
          {
            id: 'q_1',
            itemId: 'itm_date_1',
            question: 'உங்கள் இலக்கு வெளியீட்டு தேதி என்ன?',
            options: null
          }
        ],
        hi: [
          {
            id: 'q_1',
            itemId: 'itm_date_1',
            question: 'आपकी लक्षित लॉन्च तिथि क्या है?',
            options: null
          }
        ]
      });
    }
  };
}

describe('Phase 11 — Technical Requirements Zero-Penalty, Clarity Closure & Formatted Synthesis', () => {
  it('does not penalize readiness when no TECHNICAL items are present, and preserves confirmed TECHNICAL items', () => {
    const baseItems = [
      {
        id: 'itm_deliv',
        category: 'DELIVERABLE' as const,
        label: 'Marketing Website',
        value: '5-page responsive site',
        tier: 'CONFIRMED' as const,
        verbatimQuote: '5-page responsive site',
        translatedGloss: null,
        vagueTerm: null,
        verifiedOffset: { start: 0, end: 22 },
        matchStatus: 'exact' as const,
        provenance: { source: 'Original Request' as const, timestamp: new Date().toISOString() }
      }
    ];

    const acceptanceCriteria = [
      {
        deliverableId: 'itm_deliv',
        observableProperty: 'Responsive layout',
        threshold: 'All 5 pages render cleanly',
        approver: 'Client',
        reference: 'Brief v1'
      }
    ];

    const withoutTech = evaluateRubricAndLint({
      items: baseItems,
      projectType: 'PORTFOLIO_BROCHURE',
      acceptanceCriteria
    });

    const withMissingTechAttempt = evaluateRubricAndLint({
      items: [
        ...baseItems,
        {
          id: 'itm_tech_missing',
          category: 'TECHNICAL' as const,
          label: 'Hosting Stack',
          value: 'To be confirmed',
          tier: 'MISSING' as const,
          verbatimQuote: null,
          translatedGloss: null,
          vagueTerm: null,
          verifiedOffset: null,
          matchStatus: null,
          provenance: { source: 'Original Request' as const, timestamp: new Date().toISOString() }
        }
      ],
      projectType: 'PORTFOLIO_BROCHURE',
      acceptanceCriteria
    });

    expect(withMissingTechAttempt.readinessBreakdown.finalScore).toBe(
      withoutTech.readinessBreakdown.finalScore
    );
    expect(withMissingTechAttempt.readinessBreakdown.missingCount).toBe(
      withoutTech.readinessBreakdown.missingCount
    );
  });

  it('closes Clarity Link permanently with 409 LINK_ALREADY_SUBMITTED and synthesizes formattedDocument', async () => {
    const repo = new InMemoryProjectRepository();
    const app = createApp({
      projectRepo: repo,
      streamingRunner: createStubRunner()
    });
    const agent = request.agent(app);

    const createRes = await agent
      .post('/api/projects')
      .send({ title: 'Boutique Bakery Site', outputLanguage: 'en' });
    expect(createRes.status).toBe(201);
    const projectId = createRes.body.id as string;
    const chatId = createRes.body.chats[0].id as string;

    const msgRes = await agent
      .post(`/api/projects/${projectId}/chats/${chatId}/message`)
      .send({
        content: 'Need an online bakery website ASAP with Next.js and Stripe checkout.',
        sourceType: 'paste'
      });
    expect(msgRes.status).toBe(200);
    expect(msgRes.body.didUpdateBrief).toBe(true);

    const pubRes = await agent
      .post(`/api/projects/${projectId}/clarity/publish`)
      .send({});
    if (pubRes.status !== 201) {
      throw new Error(`Publish failed (${pubRes.status}): ${JSON.stringify(pubRes.body)}`);
    }
    expect(pubRes.status).toBe(201);
    const token = pubRes.body.token as string;

    const loadRes = await request(app).get(`/api/clarity/${token}`);
    expect(loadRes.status).toBe(200);
    const questions = loadRes.body.questions as Array<{ id: string; itemId: string }>;
    expect(questions.length).toBeGreaterThan(0);

    const answers = questions.map((q, idx) =>
      idx === 0
        ? {
            questionId: q.id,
            itemId: q.itemId,
            value: "Delegated to freelancer's professional discretion",
            answer: "Delegated to freelancer's professional discretion",
            isCustom: false,
            delegatedToFreelancer: true
          }
        : {
            questionId: q.id,
            itemId: q.itemId,
            value: '2026-12-20',
            answer: '2026-12-20',
            isCustom: true
          }
    );

    const submit1 = await request(app)
      .post(`/api/clarity/${token}/submit`)
      .send({
        answers,
        signerName: 'Asha Rao',
        signerRole: 'Founder',
        acknowledged: true
      });
    expect(submit1.status).toBe(200);
    expect(submit1.body.status).toBe('SUBMITTED');

    const submit2 = await request(app)
      .post(`/api/clarity/${token}/submit`)
      .send({
        answers,
        signerName: 'Asha Rao',
        signerRole: 'Founder',
        acknowledged: true
      });
    expect(submit2.status).toBe(409);
    expect(submit2.body.error.code).toBe('LINK_ALREADY_SUBMITTED');

    const projRes = await agent.get(`/api/projects/${projectId}`);
    expect(projRes.status).toBe(200);
    expect(projRes.body.briefData.formattedDocument).toBeTruthy();
    expect(projRes.body.briefData.formattedDocument.clientSignOff?.signerName).toBe('Asha Rao');

    const docxRes = await agent.get(`/api/projects/${projectId}/export/docx`);
    expect(docxRes.status).toBe(200);
    expect(docxRes.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
  });
});
