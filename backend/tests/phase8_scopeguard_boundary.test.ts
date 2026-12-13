import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import type { BriefDetail } from '../src/schemas/audit.schema.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';
import { evaluateScopeDiff } from '../src/services/scopeGuard.service.js';
import { classifyMessageIntent } from '../src/services/continuousChat.service.js';

describe('ScopeGuard separate-product boundary protection', () => {
  it('classifies a native iOS application request against an approved bakery website-only baseline as OUT_OF_SCOPE without describing it as an addition to the bakery website', () => {
    const approvedBakeryWebsiteBrief: BriefDetail = {
      id: 'brf_bakery_web_01',
      title: 'Artisan Bakery Website',
      rawMessage: 'Build a five-page bakery website with an online menu and contact form.',
      detectedLanguage: 'en',
      outputLanguage: 'en',
      readinessScore: 100,
      isLocked: true,
      lockedAt: '2026-12-01T10:00:00.000Z',
      items: [
        {
          id: 'itm_web_1',
          category: 'DELIVERABLE',
          label: 'Bakery Website',
          value: 'Five-page bakery website with online menu and contact form',
          tier: 'CONFIRMED',
          confirmationState: 'CLIENT_CONFIRMED',
          verbatimQuote: 'five-page bakery website with an online menu and contact form',
          translatedGloss: null,
          verifiedOffset: { start: 8, end: 68 },
          vagueTerm: null,
          provenance: { source: 'Original Request', timestamp: '2026-12-01T10:00:00.000Z' },
        },
      ],
      vagueTerms: [],
      unsettledDecisions: [],
      checklist: [],
      questions: [],
      explicitExclusions: [],
      acceptanceCriteria: [],
      collisions: [],
    };

    const result = evaluateScopeDiff(
      approvedBakeryWebsiteBrief,
      'Can we also build a native iOS application for the bakery?',
      'collaborative'
    );

    expect(result.summary.outOfScopeCount).toBe(1);
    expect(result.summary.greyAreaCount).toBe(0);
    expect(result.summary.inScopeCount).toBe(0);
    expect(result.diffs).toHaveLength(1);

    const diff = result.diffs[0]!;
    expect(diff.verdict).toBe('OUT_OF_SCOPE');
    expect(diff.newMessageQuote).toContain('native iOS application');
    expect(diff.baselineQuote).toContain('bakery website');
    expect(diff.rationale.toLowerCase()).toContain('separate product');
    expect(diff.rationale.toLowerCase()).toContain('preserved');
    expect(diff.rationale.toLowerCase()).not.toMatch(/\baddition to the bakery website\b/);
    expect(result.changeOrderReply.toLowerCase()).toContain('separate product');
    expect(result.changeOrderReply.toLowerCase()).not.toContain('these additions');

    // Verify approved baseline object was not mutated
    expect(approvedBakeryWebsiteBrief.items).toHaveLength(1);
    expect(approvedBakeryWebsiteBrief.isLocked).toBe(true);
  });

  it('cites CLIENT_DELEGATED baseline items and signer attribution when a locked tech-stack override arrives', () => {
    const delegatedBrief: BriefDetail = {
      id: 'brf_delegated_01',
      title: 'Portfolio Site',
      rawMessage: 'Build a portfolio website.',
      detectedLanguage: 'en',
      outputLanguage: 'en',
      isLocked: true,
      lockedAt: '2026-12-01T10:00:00.000Z',
      items: [
        {
          id: 'itm_web_01',
          category: 'DELIVERABLE',
          label: 'Portfolio website',
          value: 'Personal portfolio website',
          tier: 'CONFIRMED',
          confirmationState: 'CLIENT_CONFIRMED',
          verbatimQuote: 'Build a portfolio website.',
          translatedGloss: null,
          vagueTerm: null,
          verifiedOffset: { start: 0, end: 26 },
          matchStatus: 'exact',
          provenance: { source: 'Original Request', timestamp: '2026-12-01T10:00:00.000Z' }
        },
        {
          id: 'itm_tech_01',
          category: 'TECHNICAL',
          label: 'Technical requirements',
          value: "Left to freelancer's discretion",
          tier: 'CONFIRMED',
          confirmationState: 'CLIENT_DELEGATED',
          verbatimQuote: null,
          translatedGloss: '[Client Delegated]',
          vagueTerm: null,
          verifiedOffset: null,
          matchStatus: null,
          provenance: { source: 'Clarity Link', timestamp: '2026-12-01T10:00:00.000Z' }
        }
      ],
      vagueTerms: [],
      unsettledDecisions: [],
      checklist: [],
      questions: [],
      collisions: [],
      explicitExclusions: [],
      acceptanceCriteria: [],
      formattedDocument: {
        title: 'Portfolio Site',
        projectTypeLabel: 'Portfolio / Brochure',
        versionLabel: 'v2',
        executiveSummary: 'Portfolio site.',
        sections: [],
        confirmedItems: [],
        exclusions: [],
        remainingOpenDecisions: [],
        clientSignOff: {
          signerName: 'Aarav Mehta',
          signerRole: 'Client',
          submittedAt: '2026-12-01T09:55:00.000Z',
          summaryNote: null
        },
        synthesizedAt: '2026-12-01T10:00:00.000Z'
      }
    };

    const result = evaluateScopeDiff(delegatedBrief, 'use React,node,express', 'collaborative');
    expect(result.summary.outOfScopeCount).toBe(1);
    expect(result.diffs[0]?.verdict).toBe('OUT_OF_SCOPE');
    expect(result.diffs[0]?.baselineQuote).toContain('Technical requirements');
    expect(result.diffs[0]?.baselineQuote).toContain('[Client Delegated]');
    expect(result.diffs[0]?.baselineQuote).toContain('Aarav Mehta');
    expect(result.diffs[0]?.rationale.toLowerCase()).toContain('delegated');
  });

  it('flags an unspecified late technical constraint as GREY_AREA when not confirmed or delegated in baseline', () => {
    const nonDelegatedBrief: BriefDetail = {
      id: 'brf_non_delegated_01',
      title: 'Bakery Website',
      rawMessage: 'Build a five-page bakery website.',
      detectedLanguage: 'en',
      outputLanguage: 'en',
      isLocked: true,
      lockedAt: '2026-12-01T10:00:00.000Z',
      items: [
        {
          id: 'itm_web_02',
          category: 'DELIVERABLE',
          label: 'Website',
          value: 'Five-page bakery website',
          tier: 'CONFIRMED',
          confirmationState: 'CLIENT_CONFIRMED',
          verbatimQuote: 'Build a five-page bakery website.',
          translatedGloss: null,
          vagueTerm: null,
          verifiedOffset: { start: 0, end: 33 },
          matchStatus: 'exact',
          provenance: { source: 'Original Request', timestamp: '2026-12-01T10:00:00.000Z' }
        }
      ],
      vagueTerms: [],
      unsettledDecisions: [],
      checklist: [],
      questions: [],
      collisions: [],
      explicitExclusions: [],
      acceptanceCriteria: []
    };

    const result = evaluateScopeDiff(nonDelegatedBrief, 'use React,node,express', 'collaborative');
    expect(result.summary.greyAreaCount).toBe(1);
    expect(result.diffs[0]?.verdict).toBe('GREY_AREA');
    expect(result.diffs[0]?.baselineQuote).toBeNull();
    expect(result.diffs[0]?.rationale.toLowerCase()).toContain('unspecified');
  });

  it('uses singular grammar for a single flagged item and tailors Option 2 for technical stack overrides', () => {
    const delegatedBrief: BriefDetail = {
      id: 'brf_grammar_01',
      title: 'Studio Website',
      rawMessage: 'Build a studio website.',
      detectedLanguage: 'en',
      outputLanguage: 'en',
      isLocked: true,
      lockedAt: '2026-12-01T10:00:00.000Z',
      items: [
        {
          id: 'itm_tech_02',
          category: 'TECHNICAL',
          label: 'Technical requirements',
          value: "Left to freelancer's discretion",
          tier: 'CONFIRMED',
          confirmationState: 'CLIENT_DELEGATED',
          verbatimQuote: null,
          translatedGloss: '[Client Delegated]',
          vagueTerm: null,
          verifiedOffset: null,
          matchStatus: null,
          provenance: { source: 'Clarity Link', timestamp: '2026-12-01T10:00:00.000Z' }
        }
      ],
      vagueTerms: [],
      unsettledDecisions: [],
      checklist: [],
      questions: [],
      collisions: [],
      explicitExclusions: [],
      acceptanceCriteria: []
    };

    const result = evaluateScopeDiff(delegatedBrief, 'use React,node,express', 'collaborative');
    expect(result.optionsReply.option1Phase2).toContain('this item');
    expect(result.optionsReply.option1Phase2).not.toContain('these items');
    expect(result.optionsReply.option3AddNow).toContain('this item');
    expect(result.optionsReply.option3AddNow).not.toContain('those items');
    expect(result.optionsReply.option2Swap).toContain('React, Node, Express');
    expect(result.optionsReply.option2Swap).not.toContain('equal-effort feature');
  });

  it('routes locked tech-stack directives to scope_guard deterministically', async () => {
    const repo = new InMemoryProjectRepository();
    const created = await repo.createProject({
      sessionId: 'sess_guard_intent',
      title: 'Locked Site'
    });
    const lockedProject = await repo.lockProject(created.id, 'sess_guard_intent', { waiveCritical: true });
    const intent = await classifyMessageIntent({
      content: 'use React,node,express',
      project: lockedProject,
      sourceType: 'text',
      useLlm: false,
      runner: {
        generateText: async () => '',
        streamText: async () => ''
      }
    });
    expect(intent).toBe('scope_guard');
  });

  it('appends a Baseline Locked system message on lock and auto-derives Change-Order titles instead of Extra', async () => {
    const repo = new InMemoryProjectRepository();
    const app = createApp({ projectRepo: repo, useLlm: false });
    const agent = request.agent(app);

    const createRes = await agent.post('/api/projects').send({
      title: 'Client Portal',
      rawMessage: 'Build a clean 4-page client portal website.'
    });
    expect(createRes.status).toBe(201);
    const projectId = createRes.body.id as string;
    const chatId = createRes.body.chats[0].id as string;

    const lockRes = await agent.post(`/api/projects/${projectId}/lock`).send({ waiveCritical: true });
    expect(lockRes.status).toBe(200);
    expect(lockRes.body.status).toBe('locked');

    const msgsRes = await agent.get(`/api/projects/${projectId}/chats/${chatId}/messages`);
    expect(msgsRes.status).toBe(200);
    const sysMsg = (msgsRes.body.messages as Array<{ role: string; content: string }>).find(
      (m) => m.role === 'system' && m.content.includes('Baseline locked')
    );
    expect(sysMsg).toBeDefined();

    const coRes = await agent.post(`/api/projects/${projectId}/change-orders/publish`).send({
      title: 'Extra',
      scopeItems: ['use React,node,express'],
      costDelta: '+$500',
      timelineDelta: '+5 days'
    });
    expect(coRes.status).toBe(201);
    expect(coRes.body.whatsAppInviteText).toContain('Tech Stack: React, Node, Express');
  });
});
