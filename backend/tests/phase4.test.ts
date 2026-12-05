import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createClaritySubmitRateLimiter } from '../src/middleware/rateLimiter.js';
import type { LlmAuditOutput } from '../src/schemas/audit.schema.js';
import type { StreamingTextRunner } from '../src/services/adaptionClient.js';
import { InMemoryBriefRepository } from './helpers/inMemoryRepo.js';

function createClarityMockRunner(): {
  runner: StreamingTextRunner;
  generateTextSpy: ReturnType<typeof vi.fn>;
} {
  const auditPayload: LlmAuditOutput = {
    title: 'E-commerce Storefront',
    detectedLanguage: 'en',
    items: [
      {
        id: 'itm_1',
        category: 'DELIVERABLE',
        label: 'Shopify storefront',
        value: 'Shopify storefront',
        tier: 'CONFIRMED',
        verbatimQuote: 'Shopify storefront',
        translatedGloss: null,
        vagueTerm: null
      },
      {
        id: 'itm_2',
        category: 'DATE',
        label: 'Launch deadline',
        value: 'To be confirmed',
        tier: 'UNCLEAR',
        verbatimQuote: 'soon',
        translatedGloss: null,
        vagueTerm: 'soon'
      },
      {
        id: 'itm_3',
        category: 'RESPONSIBILITY',
        label: 'Product catalog uploads',
        value: 'To be confirmed',
        tier: 'MISSING',
        verbatimQuote: null,
        translatedGloss: null,
        vagueTerm: null
      }
    ],
    vagueTerms: [{ term: 'soon', quote: 'soon', risk: 'No exact launch date.' }],
    unsettledDecisions: [],
    checklist: [
      { id: 'chk_1', text: 'Build Shopify storefront', isConfirmed: true, completed: false },
      { id: 'chk_2', text: 'Launch deadline: To be confirmed', isConfirmed: false, completed: false }
    ],
    questions: [
      {
        id: 'q_0_confirmed',
        itemId: 'itm_1',
        priority: 'LOW',
        question: 'Confirm Shopify?',
        quotedContext: 'Shopify storefront',
        inputType: 'binary_toggle'
      },
      {
        id: 'q_1',
        itemId: 'itm_2',
        priority: 'HIGH',
        question: 'What exact launch date do you need?',
        quotedContext: 'soon',
        inputType: 'date_picker'
      },
      {
        id: 'q_2',
        itemId: 'itm_3',
        priority: 'MEDIUM',
        question: 'Who uploads the product catalog?',
        quotedContext: null,
        inputType: 'option_pills',
        options: ['Client uploads', 'Freelancer uploads']
      }
    ]
  };

  const generateTextSpy = vi.fn(async (req: { input: string }) => {
    // 1. Pre-translation call for Clarity Link creation
    if (typeof req.input === 'string' && req.input.includes('"questions"')) {
      return JSON.stringify({
        en: [
          {
            id: 'q_1',
            itemId: 'itm_2',
            question: 'What exact launch date do you need?',
            options: null
          },
          {
            id: 'q_2',
            itemId: 'itm_3',
            question: 'Who uploads the product catalog?',
            options: ['Client uploads', 'Freelancer uploads']
          }
        ],
        ta: [
          {
            id: 'q_1',
            itemId: 'itm_2',
            question: 'எந்தத் தேதியில் வெளியிட வேண்டும்?',
            options: null
          },
          {
            id: 'q_2',
            itemId: 'itm_3',
            question: 'தயாரிப்பு பட்டியலை யார் பதிவேற்றுவார்கள்?',
            options: ['வாடிக்கையாளர் பதிவேற்றுவார்', 'ஃப்ரீலான்சர் பதிவேற்றுவார்']
          }
        ],
        hi: [
          {
            id: 'q_1',
            itemId: 'itm_2',
            question: 'आपको किस तारीख को लॉन्च चाहिए?',
            options: null
          },
          {
            id: 'q_2',
            itemId: 'itm_3',
            question: 'प्रोडक्ट कैटलॉग कौन अपलोड करेगा?',
            options: ['क्लाइंट अपलोड करेंगे', 'फ्रीलांसर अपलोड करेंगे']
          }
        ]
      });
    }

    // 2. Custom Tamil/Hindi answer English gloss call
    return JSON.stringify({
      englishGloss: 'Launch before December 25th morning'
    });
  });

  const runner: StreamingTextRunner = {
    generateText: generateTextSpy as unknown as StreamingTextRunner['generateText'],
    async streamText(_req, onChunk) {
      const json = JSON.stringify(auditPayload);
      onChunk(json);
      return json;
    }
  };

  return { runner, generateTextSpy };
}

describe('Phase 4 — 3-Language Clarity Link (/c/:token)', () => {
  it('pre-translates scoped UNCLEAR/MISSING questions into en/ta/hi, serves ACTIVE & SUBMITTED receipts, and logs [Clarity Link] with English gloss', async () => {
    const repo = new InMemoryBriefRepository();
    const { runner, generateTextSpy } = createClarityMockRunner();
    const app = createApp({ repo, streamingRunner: runner });
    const freelancer = request.agent(app);

    const streamRes = await freelancer.post('/api/briefs/audit/stream').send({
      rawMessage: 'I need a Shopify storefront launched soon.',
      outputLanguage: 'en',
      inputMethod: 'paste'
    });
    const verifiedLine = streamRes.text
      .split(/\r?\n\r?\n/)
      .find((b) => b.startsWith('event: verified'))!
      .split(/\r?\n/)
      .find((l) => l.startsWith('data:'))!
      .slice(5);
    const briefId = (JSON.parse(verifiedLine) as { id: string }).id;

    // Generate Clarity Link (scopes out q_0_confirmed since itm_1 is CONFIRMED)
    const link1Res = await freelancer.post(`/api/briefs/${briefId}/clarity-link`);
    expect(link1Res.status).toBe(201);
    expect(link1Res.body.questionCount).toBe(2);
    expect(link1Res.body.token).toHaveLength(43);
    const token1 = link1Res.body.token as string;

    // Stored in JSONB under scoped_questions.translations
    const storedLink1 = repo.links.get(token1)!;
    expect(Object.keys(storedLink1.scopedQuestions.translations)).toEqual([
      'en',
      'ta',
      'hi'
    ]);

    // Generating a 2nd link revokes the 1st link
    const link2Res = await freelancer.post(`/api/briefs/${briefId}/clarity-link`);
    expect(link2Res.status).toBe(201);
    const token2 = link2Res.body.token as string;

    const revokedGet = await request(app).get(`/api/clarity/${token1}`);
    expect(revokedGet.status).toBe(410);
    expect(revokedGet.body.error.code).toBe('CLARITY_LINK_REVOKED');

    // Client fetches active Clarity Link without login and receives all 3 translations
    const activeGet = await request(app).get(`/api/clarity/${token2}`);
    expect(activeGet.status).toBe(200);
    expect(activeGet.body.status).toBe('ACTIVE');
    expect(activeGet.body.questions).toHaveLength(2);
    expect(activeGet.body.translations.ta[0].question).toBe(
      'எந்தத் தேதியில் வெளியிட வேண்டும்?'
    );
    expect(activeGet.body.translations.hi[1].options).toEqual([
      'क्लाइंट अपलोड करेंगे',
      'फ्रीलांसर अपलोड करेंगे'
    ]);

    const callsBeforeSubmit = generateTextSpy.mock.calls.length;

    // Client submits: custom Tamil answer for itm_2 + Tamil option pill for q_2
    const submitRes = await request(app)
      .post(`/api/clarity/${token2}/submit`)
      .send({
        answers: [
          {
            itemId: 'itm_2',
            value: 'டிசம்பர் 25 காலைக்குள் வேண்டும்',
            isCustom: true,
            language: 'ta'
          },
          {
            questionId: 'q_2',
            answer: 'வாடிக்கையாளர் பதிவேற்றுவார்',
            isCustom: false,
            language: 'ta'
          }
        ]
      });

    expect(submitRes.status).toBe(200);
    expect(submitRes.body.status).toBe('SUBMITTED');
    expect(submitRes.body.updatedItemCount).toBe(2);
    // Only 1 extra LLM call for the custom Tamil answer (option pill mapped directly to pre-translated 'Client uploads')
    expect(generateTextSpy.mock.calls.length - callsBeforeSubmit).toBe(1);
    expect(submitRes.body.receipt[0].englishGloss).toBe(
      'Launch before December 25th morning'
    );
    expect(submitRes.body.receipt[1].englishGloss).toBe('Client uploads');

    // GET after submit returns read-only receipt
    const receiptGet = await request(app).get(`/api/clarity/${token2}`);
    expect(receiptGet.status).toBe(200);
    expect(receiptGet.body.status).toBe('SUBMITTED');
    expect(receiptGet.body.receipt).toHaveLength(2);

    // Resubmission returns 409 Conflict
    const resubmit = await request(app)
      .post(`/api/clarity/${token2}/submit`)
      .send({ answers: [{ questionId: 'q_1', answer: '2027-01-01' }] });
    expect(resubmit.status).toBe(409);
    expect(resubmit.body.error.code).toBe('CLARITY_LINK_ALREADY_SUBMITTED');

    // Parent brief updated to CONFIRMED with [Clarity Link] provenance + English gloss
    const briefAfter = await freelancer.get(`/api/briefs/${briefId}`);
    expect(briefAfter.status).toBe(200);
    expect(briefAfter.body.items[1].tier).toBe('CONFIRMED');
    expect(briefAfter.body.items[1].translatedGloss).toBe(
      'Launch before December 25th morning'
    );
    expect(
      briefAfter.body.provenanceLogs.some(
        (p: { sourceTag: string; englishGloss: string | null }) =>
          p.sourceTag === 'Clarity Link' &&
          p.englishGloss === 'Launch before December 25th morning'
      )
    ).toBe(true);
  });

  it('returns 410 Gone for expired links and 429 when submit rate limit is exceeded', async () => {
    const repo = new InMemoryBriefRepository();
    const { runner } = createClarityMockRunner();
    const app = createApp({
      repo,
      streamingRunner: runner,
      claritySubmitRateLimiter: createClaritySubmitRateLimiter({ max: 1, windowMinutes: 10 })
    });
    const freelancer = request.agent(app);

    const streamRes = await freelancer.post('/api/briefs/audit/stream').send({
      rawMessage: 'I need a Shopify storefront launched soon.',
      outputLanguage: 'en'
    });
    const verifiedLine = streamRes.text
      .split(/\r?\n\r?\n/)
      .find((b) => b.startsWith('event: verified'))!
      .split(/\r?\n/)
      .find((l) => l.startsWith('data:'))!
      .slice(5);
    const briefId = (JSON.parse(verifiedLine) as { id: string }).id;

    const linkRes = await freelancer.post(`/api/briefs/${briefId}/clarity-link`);
    const token = linkRes.body.token as string;

    const first = await request(app)
      .post(`/api/clarity/${token}/submit`)
      .send({ answers: [] });
    expect(first.status).toBe(400);

    const second = await request(app)
      .post(`/api/clarity/${token}/submit`)
      .send({ answers: [{ questionId: 'q_1', answer: '2026-12-28' }] });
    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe('CLARITY_SUBMIT_RATE_LIMIT_EXCEEDED');

    repo.links.get(token)!.expiresAt = new Date(Date.now() - 1000).toISOString();
    const expiredGet = await request(app).get(`/api/clarity/${token}`);
    expect(expiredGet.status).toBe(410);
    expect(expiredGet.body.error.code).toBe('CLARITY_LINK_EXPIRED');
  });
});
