import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { LlmAuditOutput } from '../src/schemas/audit.schema.js';
import { buildFlatJsonSchema, type StreamingTextRunner } from '../src/services/adaptionClient.js';
import { evaluateRubricAndLint, selectOpenQuestionsForBrief } from '../src/services/readinessAndLinter.js';
import { runStreamingAuditPipeline } from '../src/services/auditStream.service.js';
import { translateQuestionsToThreeLanguages } from '../src/services/clarityTranslation.service.js';
import { verifyQuoteMatch } from '../src/services/substringVerifier.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';
import { z } from 'zod';

function createGuardrailsMockRunner(): StreamingTextRunner {
  const auditPayload: LlmAuditOutput = {
    title: 'Bakery Storefront Guardrails Audit',
    detectedLanguage: 'en',
    items: [
      {
        id: 'itm_1',
        category: 'DELIVERABLE',
        label: 'Bakery Website',
        value: '5-page responsive bakery website',
        tier: 'CONFIRMED',
        verbatimQuote: 'responsive bakery website',
        translatedGloss: null,
        vagueTerm: null
      },
      {
        id: 'itm_2',
        category: 'DATE',
        label: 'Launch Date',
        value: '2026-12-15',
        tier: 'CONFIRMED',
        verbatimQuote: 'launch 2026-12-15',
        translatedGloss: null,
        vagueTerm: null
      },
      {
        id: 'itm_3',
        category: 'RESPONSIBILITY',
        label: 'Content Asset Handoff',
        value: '2026-12-20',
        tier: 'CONFIRMED',
        verbatimQuote: 'photos ready 2026-12-20',
        translatedGloss: null,
        vagueTerm: null
      },
      {
        id: 'itm_4',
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
    unsettledDecisions: [
      { id: 'dec_1', topic: 'Project Budget', whyItMatters: 'Defines effort cap', relatedItemId: 'itm_4' }
    ],
    checklist: [
      { id: 'chk_1', text: '5-page responsive bakery website', isConfirmed: true, completed: false },
      { id: 'chk_2', text: 'Project Budget: To be confirmed', isConfirmed: false, completed: false }
    ],
    questions: [
      {
        id: 'q_1',
        itemId: 'itm_4',
        priority: 'HIGH',
        question: 'What is your approved budget?',
        quotedContext: null,
        inputType: 'text'
      }
    ],
    collisions: [],
    suggestedExclusions: []
  };

  return {
    streamText: vi.fn(async () => JSON.stringify(auditPayload)),
    generateText: vi.fn(async (req: { input: string }) => {
      if (typeof req.input === 'string' && req.input.includes('"questions"')) {
        const parsed = JSON.parse(req.input) as { questions: Array<{ id: string; itemId: string; question: string; options: string[] | null }> };
        return JSON.stringify({
          en: parsed.questions,
          ta: parsed.questions.map((q) => ({ ...q, question: `TA: ${q.question}` })),
          hi: parsed.questions.map((q) => ({ ...q, question: `HI: ${q.question}` }))
        });
      }
      return JSON.stringify(auditPayload);
    })
  };
}

describe('Phase 6 — Guardrails v2 (Quota, QuoteMatcher, Rubric/Linter, 2-Step Clarity, Exclusions)', () => {
  it('exposes Zod 4 flat JSON schema helper and 3-tier resilient quote matcher', () => {
    const schema = buildFlatJsonSchema(z.object({ ok: z.boolean(), name: z.string() }));
    expect(schema).toHaveProperty('type', 'object');

    const raw = 'pls build responsve webiste with contcat form for my bakery ASAP';
    const fuzzy = verifyQuoteMatch(raw, 'responsive website with contact form');
    expect(fuzzy.matchStatus).toBe('paraphrased');
    expect(fuzzy.offset).not.toBeNull();
  });

  it('detects TEMPORAL_PARADOX & UNVERIFIABLE_DONE and caps Readiness v2 at 79%', () => {
    const result = evaluateRubricAndLint({
      items: [
        {
          id: 'del_1',
          category: 'DELIVERABLE',
          label: 'Storefront',
          value: '5 pages',
          tier: 'CONFIRMED',
          verbatimQuote: '5 pages',
          translatedGloss: null,
          vagueTerm: null,
          verifiedOffset: { start: 0, end: 7 },
          provenance: { source: 'Original Request', timestamp: '2026-12-06T00:00:00Z' }
        },
        {
          id: 'dt_1',
          category: 'DATE',
          label: 'Launch Date',
          value: '2026-12-15',
          tier: 'CONFIRMED',
          verbatimQuote: '2026-12-15',
          translatedGloss: null,
          vagueTerm: null,
          verifiedOffset: { start: 0, end: 10 },
          provenance: { source: 'Original Request', timestamp: '2026-12-06T00:00:00Z' }
        },
        {
          id: 'resp_1',
          category: 'RESPONSIBILITY',
          label: 'Client Photo Handoff',
          value: '2026-12-20',
          tier: 'CONFIRMED',
          verbatimQuote: '2026-12-20',
          translatedGloss: null,
          vagueTerm: null,
          verifiedOffset: { start: 0, end: 10 },
          provenance: { source: 'Original Request', timestamp: '2026-12-06T00:00:00Z' }
        }
      ],
      acceptanceCriteria: []
    });

    expect(result.collisions.some((c) => c.type === 'TEMPORAL_PARADOX' && c.severity === 'CRITICAL')).toBe(true);
    expect(result.collisions.some((c) => c.type === 'UNVERIFIABLE_DONE' && c.severity === 'WARNING')).toBe(true);
    expect(result.readinessBreakdown.cappedAt79).toBe(true);
    expect(result.readinessBreakdown.finalScore).toBeLessThanOrEqual(79);
  });

  it('enforces char caps, 2-step Clarity draft->publish, custom recheck, waiver lock, reply sync, and exclusions', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const runner = createGuardrailsMockRunner();
    const app = createApp({ projectRepo, streamingRunner: runner });
    const agent = request.agent(app);

    const projectRes = await agent.post('/api/projects').send({ title: 'Guardrails Project' });
    expect(projectRes.status).toBe(201);
    const projectId = projectRes.body.id as string;
    const chatId = projectRes.body.chats[0].id as string;

    // 1. Char cap check (>8000 chars rejected)
    const tooLong = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
      content: 'a'.repeat(8001),
      outputLanguage: 'en'
    });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.code).toBe('INPUT_TOO_LONG');

    // 2. Create brief with deterministic TEMPORAL_PARADOX (2026-12-20 handoff vs 2026-12-15 launch)
    const createRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
      content: 'Need responsive bakery website, launch 2026-12-15, photos ready 2026-12-20.',
      outputLanguage: 'en'
    });
    expect(createRes.status).toBe(200);
    expect(createRes.body.project.briefData.readinessBreakdown.cappedAt79).toBe(true);
    expect(createRes.body.project.briefData.rubricCoverage).toBeDefined();

    // 3. Direct lock fails with 409 OPEN_CRITICAL_COLLISIONS
    const blockedLock = await agent.post(`/api/projects/${projectId}/lock`).send({});
    expect(blockedLock.status).toBe(409);
    expect(blockedLock.body.error.code).toBe('OPEN_CRITICAL_COLLISIONS');

    // 4. Publish Clarity Link on project
    const publishRes = await agent
      .post(`/api/projects/${projectId}/clarity/publish`)
      .send({});
    expect(publishRes.status).toBe(201);
    const token = publishRes.body.token as string;
    expect(typeof token).toBe('string');
    expect(publishRes.body.questionCount).toBeGreaterThan(0);

    // 5. Reject missing attestation on Clarity Submit
    const noAttest = await request(app).post(`/api/clarity/${token}/submit`).send({
      answers: [{ questionId: 'q_1', answer: '$2,500 fixed', isCustom: true }],
      requireSignOff: true
    });
    expect(noAttest.status).toBe(400);
    expect(noAttest.body.error.code).toBe('SIGNER_ATTESTATION_REQUIRED');

    // 6. Vague custom answer ("TBD") returns needs_clarification without locking link
    const vagueSubmit = await request(app).post(`/api/clarity/${token}/submit`).send({
      answers: [{ questionId: 'q_1', answer: 'TBD', isCustom: true }],
      signerName: 'Maya Patel',
      signerRole: 'Founder',
      acknowledged: true,
      requireSignOff: true
    });
    expect(vagueSubmit.status).toBe(200);
    expect(vagueSubmit.body.status).toBe('needs_clarification');
    expect(vagueSubmit.body.flaggedFields.length).toBeGreaterThan(0);

    // 7. Concrete Clarity Submit succeeds & marks receipt
    const okSubmit = await request(app).post(`/api/clarity/${token}/submit`).send({
      answers: [{ questionId: 'q_1', answer: '$2,500 fixed', isCustom: true }],
      signerName: 'Maya Patel',
      signerRole: 'Founder',
      acknowledged: true,
      requireSignOff: true
    });
    expect(okSubmit.status).toBe(200);
    expect(okSubmit.body.status).toBe('SUBMITTED');
    expect(okSubmit.body.signerName).toBe('Maya Patel');

    // 8. Save explicit exclusion + acceptance criteria + waive remaining collisions on lock
    const patchRes = await agent.patch(`/api/projects/${projectId}`).send({
      explicitExclusions: [
        { id: 'exc_1', text: 'Automated shipping tax calculation', origin: 'Manual Edit', locked: false }
      ],
      acceptanceCriteria: [
        {
          deliverableId: 'itm_1',
          observableProperty: '5 responsive bakery pages',
          threshold: 'Zero broken links',
          approver: 'Maya Patel',
          reference: 'Figma v1'
        }
      ]
    });
    expect(patchRes.status).toBe(200);

    const waivedLock = await agent.post(`/api/projects/${projectId}/lock`).send({
      waiveCritical: true,
      waiverReason: 'Client agreed to staging rush launch'
    });
    expect(waivedLock.status).toBe(200);
    expect(waivedLock.body.status).toBe('locked');
    expect(
      (waivedLock.body.provenanceLogs ?? []).some((p: { sourceTag: string }) => p.sourceTag === 'Manual Waiver')
    ).toBe(true);

    // 9. Exclusion-aware Scope Creep Guard + 3-option collaborative reply in locked chat
    const scopeRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
      content: 'Please add automated shipping tax calculation to the checkout.',
      outputLanguage: 'en'
    });
    expect(scopeRes.status).toBe(200);
    expect(scopeRes.body.assistantMessage.artifactMeta.scopeCheck.diffs[0].matchedExclusionId).toBe('exc_1');
    expect(scopeRes.body.assistantMessage.artifactMeta.scopeCheck.optionsReply.option1Phase2).toContain('Phase 2');

    // 10. Conversational greeting filler ("Hey quick update") is ignored rather than flagged OUT_OF_SCOPE
    const greetingOnlyRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
      content: 'Hey quick update, hope you are doing well! Thanks so much.',
      outputLanguage: 'en'
    });
    expect(greetingOnlyRes.status).toBe(200);
    expect(greetingOnlyRes.body.assistantMessage.artifactMeta.scopeCheck.summary.outOfScopeCount).toBe(0);
    expect(greetingOnlyRes.body.assistantMessage.artifactMeta.scopeCheck.diffs).toHaveLength(0);
  });

  it('preserves freelancer-added Clarity Link option pills even if LLM drops an option during translation', async () => {
    const partialLlmRunner: StreamingTextRunner = {
      async generateText() {
        return JSON.stringify({
          en: [
            {
              id: 'q_custom',
              itemId: 'itm_3',
              question: 'Pick a visual style',
              options: ['Minimalist']
            }
          ],
          ta: [
            {
              id: 'q_custom',
              itemId: 'itm_3',
              question: 'பாணி தேர்வு செய்யவும்',
              options: ['மினிமலிஸ்ட்']
            }
          ],
          hi: [
            {
              id: 'q_custom',
              itemId: 'itm_3',
              question: 'स्टाइल चुनें',
              options: ['मिनिमलिस्ट']
            }
          ]
        });
      },
      async streamText() {
        return '';
      }
    };

    const translated = await translateQuestionsToThreeLanguages(
      [
        {
          id: 'q_custom',
          itemId: 'itm_3',
          priority: 'HIGH',
          question: 'Pick a visual style',
          quotedContext: null,
          inputType: 'option_pills',
          options: ['Minimalist', 'Warm Editorial']
        }
      ],
      partialLlmRunner
    );

    expect(translated.en[0].options).toEqual(['Minimalist', 'Warm Editorial']);
    expect(translated.ta[0].options).toEqual(['மினிமலிஸ்ட்', 'Warm Editorial']);
    expect(translated.hi[0].options).toEqual(['मिनिमलिस्ट', 'Warm Editorial']);
  });

  it('materializes MISSING items when short request only emits CONFIRMED deliverable + open questions', async () => {
    const shortPromptRunner: StreamingTextRunner = {
      async generateText() {
        return '{}';
      },
      async streamText() {
        return JSON.stringify({
          title: 'Portfolio Website Request',
          detectedLanguage: 'ta',
          items: [
            {
              id: 'itm_1',
              category: 'DELIVERABLE',
              label: 'Portfolio website',
              value: 'To be confirmed',
              tier: 'CONFIRMED',
              verbatimQuote: 'Enakku ORU portfolio website venum.',
              translatedGloss: 'I need a portfolio website.',
              vagueTerm: null
            }
          ],
          vagueTerms: [],
          unsettledDecisions: [],
          checklist: [{ id: 'chk_1', text: 'Portfolio website', isConfirmed: true, completed: false }],
          questions: [
            {
              id: 'q_1',
              itemId: 'itm_1',
              priority: 'HIGH',
              question: 'What is your budget for this project?',
              quotedContext: 'Enakku ORU portfolio website venum.',
              inputType: 'text',
              options: []
            },
            {
              id: 'q_2',
              itemId: 'itm_1',
              priority: 'HIGH',
              question: 'When do you need the website completed?',
              quotedContext: 'Enakku ORU portfolio website venum.',
              inputType: 'date_picker',
              options: []
            }
          ]
        });
      }
    };

    const result = await runStreamingAuditPipeline(
      {
        rawMessage: 'Enakku ORU portfolio website venum.',
        sourceLanguage: 'auto',
        outputLanguage: 'en',
        inputMethod: 'paste'
      },
      () => undefined,
      shortPromptRunner
    );

    expect(result.verified.items[0].value).toBe('I need a portfolio website.');
    expect(result.verified.items.some((i) => i.tier === 'MISSING')).toBe(true);
    expect(result.verified.questions.map((q) => q.itemId)).toEqual(['itm_missing_1', 'itm_missing_2']);

    // Also verify selectOpenQuestionsForBrief falls back cleanly for already-stored briefs with only CONFIRMED items
    const openForLegacyShortBrief = selectOpenQuestionsForBrief(
      [result.verified.items[0]],
      [
        {
          id: 'q_legacy_1',
          itemId: 'itm_1',
          priority: 'HIGH',
          question: 'What is your budget?',
          quotedContext: null,
          inputType: 'text'
        }
      ]
    );
    expect(openForLegacyShortBrief).toHaveLength(1);
  });
});
