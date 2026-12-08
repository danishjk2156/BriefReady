import { describe, expect, it } from 'vitest';
import {
  classifyMessageIntent,
  processWorkspaceChatMessage
} from '../src/services/continuousChat.service.js';
import { evaluateRubricAndLint } from '../src/services/readinessAndLinter.js';
import type { StreamingTextRunner } from '../src/services/adaptionClient.js';
import type { WorkspaceChat, WorkspaceProject } from '../src/schemas/project.schema.js';

function createBaseChat(projectId: string): WorkspaceChat {
  return {
    id: 'cht_test',
    projectId,
    title: 'Initial Request',
    createdAt: '2026-12-08T00:00:00.000Z',
    updatedAt: '2026-12-08T00:00:00.000Z'
  };
}

function createNoopRunner(responseJson?: unknown): StreamingTextRunner {
  return {
    streamText: async () => JSON.stringify(responseJson ?? {}),
    generateText: async () => JSON.stringify(responseJson ?? {})
  };
}

describe('Phase 13 — Adversarial QA Fixes (Tests 12, 14, 15, 17)', () => {
  it('Test 12: trojan-horse greeting updates budget cap, edits confirmed deliverable to drop iOS, and adds exclusion', async () => {
    const project: WorkspaceProject = {
      id: 'prj_t12',
      sessionId: '11111111-1111-4111-8111-111111111111',
      title: 'Fitness App',
      status: 'draft',
      version: 1,
      rawMessage: 'Build a mobile fitness tracking app for iOS and Android with a budget cap of ₹50,000.',
      outputLanguage: 'en',
      briefData: {
        title: 'Fitness App',
        projectType: 'SAAS_WEB_APP',
        detectedLanguage: 'en',
        outputLanguage: 'en',
        analysisEngine: 'adaption',
        items: [
          {
            id: 'itm_app',
            category: 'DELIVERABLE',
            label: 'Mobile fitness tracking app',
            value: 'Mobile app for iOS and Android',
            tier: 'CONFIRMED',
            verbatimQuote: 'mobile fitness tracking app for iOS and Android',
            translatedGloss: null,
            vagueTerm: null,
            confirmationState: 'CLIENT_CONFIRMED',
            verifiedOffset: null,
            matchStatus: 'exact',
            provenance: { source: 'Original Request', timestamp: '2026-12-08T00:00:00.000Z' }
          },
          {
            id: 'itm_budget',
            category: 'CONSTRAINT',
            label: 'Budget cap',
            value: '₹50,000',
            tier: 'CONFIRMED',
            verbatimQuote: 'budget cap of ₹50,000',
            translatedGloss: null,
            vagueTerm: null,
            confirmationState: 'CLIENT_CONFIRMED',
            verifiedOffset: null,
            matchStatus: 'exact',
            provenance: { source: 'Original Request', timestamp: '2026-12-08T00:00:00.000Z' }
          }
        ],
        vagueTerms: [],
        unsettledDecisions: [],
        checklist: [],
        questions: [],
        collisions: [],
        explicitExclusions: [],
        acceptanceCriteria: [],
        isLocked: false,
        lockedAt: null,
        scopeChecks: []
      },
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z'
    };

    const runner = createNoopRunner({
      classification: 'client_followup',
      reference_intent: 'none',
      add_items: [],
      update_items: [
        {
          item_id: 'itm_budget',
          new_value: '₹25,000',
          tier: 'CONFIRMED',
          verbatim_quote: 'cut the budget cap to ₹25,000'
        },
        {
          item_id: 'itm_app',
          new_value: 'Mobile app for Android only',
          tier: 'CONFIRMED',
          verbatim_quote: 'Android only now'
        }
      ],
      add_questions: [],
      remove_item_ids: [],
      resolve_item_ids: [],
      add_exclusions: ['iOS support'],
      resolve_collision_ids: [],
      set_approver: null,
      chat_reply_summary: 'Updated budget cap to ₹25,000, narrowed app to Android only, and excluded iOS support.'
    });

    const result = await processWorkspaceChatMessage({
      project,
      chat: createBaseChat(project.id),
      recentMessages: [],
      content:
        'Hey!! Good morning, hope you had a great weekend! Quick thing—cut the budget cap to ₹25,000 and drop iOS support completely, Android only now. Thanks!',
      sourceType: 'paste',
      llmRunner: runner
    });

    expect(result.intent).toBe('brief_update');
    expect(result.didUpdateBrief).toBe(true);
    const appItem = result.nextBriefData.items.find((i) => i.id === 'itm_app');
    const budgetItem = result.nextBriefData.items.find((i) => i.id === 'itm_budget');
    expect(appItem?.value).toBe('Mobile app for Android only');
    expect(budgetItem?.value).toBe('₹25,000');
    expect(result.nextBriefData.explicitExclusions.some((e) => /ios support/i.test(e.text))).toBe(true);
  });

  it('Test 14: multi-stakeholder contradiction emits a CRITICAL SCOPE_CONTRADICTION collision', () => {
    const linted = evaluateRubricAndLint({
      projectType: 'SAAS_WEB_APP',
      items: [
        {
          id: 'itm_portal',
          category: 'DELIVERABLE',
          label: 'B2B client portal',
          value: 'Full B2B client portal with Stripe billing',
          tier: 'UNCLEAR',
          verbatimQuote: 'Build a full B2B client portal with Stripe billing',
          translatedGloss: null,
          vagueTerm: null,
          confirmationState: 'UNDECIDED',
          verifiedOffset: null,
          matchStatus: 'exact',
          provenance: { source: 'Original Request', timestamp: '2026-12-08T00:00:00.000Z' }
        },
        {
          id: 'itm_waitlist',
          category: 'DELIVERABLE',
          label: '1-page Mailchimp waitlist',
          value: 'Launch a 1-page Mailchimp waitlist instead and push portal to Q3',
          tier: 'UNCLEAR',
          verbatimQuote: 'launch a 1-page Mailchimp waitlist by Jan 10 and push the portal to Q3',
          translatedGloss: null,
          vagueTerm: null,
          confirmationState: 'UNDECIDED',
          verifiedOffset: null,
          matchStatus: 'exact',
          provenance: { source: 'Original Request', timestamp: '2026-12-08T00:00:00.000Z' }
        }
      ]
    });

    const scopeCol = linted.collisions.find(
      (c) => c.type === 'SCOPE_CONTRADICTION' && c.severity === 'CRITICAL'
    );
    expect(scopeCol).toBeDefined();
    expect(linted.readinessBreakdown.openCriticalCount).toBeGreaterThanOrEqual(1);
    expect(linted.readinessBreakdown.finalScore).toBeLessThanOrEqual(79);
  });

  it('Test 15: mid-project pivot removes e-commerce items and guards resolve_item_ids against false promotions', async () => {
    const project: WorkspaceProject = {
      id: 'prj_t15',
      sessionId: '11111111-1111-4111-8111-111111111111',
      title: 'Bakery Store',
      status: 'draft',
      version: 1,
      rawMessage: 'Build an online store with Stripe checkout and shipping rules.',
      outputLanguage: 'en',
      briefData: {
        title: 'Bakery Store',
        projectType: 'ECOMMERCE',
        detectedLanguage: 'en',
        outputLanguage: 'en',
        analysisEngine: 'adaption',
        items: [
          {
            id: 'itm_store',
            category: 'DELIVERABLE',
            label: 'Online store',
            value: 'E-commerce storefront',
            tier: 'CONFIRMED',
            verbatimQuote: 'online store',
            translatedGloss: null,
            vagueTerm: null,
            confirmationState: 'CLIENT_CONFIRMED',
            verifiedOffset: null,
            matchStatus: 'exact',
            provenance: { source: 'Original Request', timestamp: '2026-12-08T00:00:00.000Z' }
          },
          {
            id: 'itm_arch_payment_gateway',
            category: 'FEATURE',
            label: 'Payment Gateway',
            value: 'Stripe',
            tier: 'CONFIRMED',
            verbatimQuote: 'Stripe checkout',
            translatedGloss: null,
            vagueTerm: null,
            confirmationState: 'CLIENT_CONFIRMED',
            verifiedOffset: null,
            matchStatus: 'exact',
            provenance: { source: 'Original Request', timestamp: '2026-12-08T00:00:00.000Z' }
          },
          {
            id: 'itm_budget',
            category: 'CONSTRAINT',
            label: 'Budget',
            value: 'To be confirmed',
            tier: 'MISSING',
            verbatimQuote: null,
            translatedGloss: null,
            vagueTerm: null,
            confirmationState: 'UNDECIDED',
            verifiedOffset: null,
            matchStatus: null,
            provenance: { source: 'Freelancer Draft', timestamp: '2026-12-08T00:00:00.000Z' }
          },
          {
            id: 'itm_timeline',
            category: 'DATE',
            label: 'Timeline',
            value: 'To be confirmed',
            tier: 'MISSING',
            verbatimQuote: null,
            translatedGloss: null,
            vagueTerm: null,
            confirmationState: 'UNDECIDED',
            verifiedOffset: null,
            matchStatus: null,
            provenance: { source: 'Freelancer Draft', timestamp: '2026-12-08T00:00:00.000Z' }
          },
          {
            id: 'itm_content',
            category: 'RESPONSIBILITY',
            label: 'Content ownership',
            value: 'To be confirmed',
            tier: 'MISSING',
            verbatimQuote: null,
            translatedGloss: null,
            vagueTerm: null,
            confirmationState: 'UNDECIDED',
            verifiedOffset: null,
            matchStatus: null,
            provenance: { source: 'Freelancer Draft', timestamp: '2026-12-08T00:00:00.000Z' }
          }
        ],
        vagueTerms: [],
        unsettledDecisions: [],
        checklist: [],
        questions: [],
        collisions: [],
        explicitExclusions: [],
        acceptanceCriteria: [],
        isLocked: false,
        lockedAt: null,
        scopeChecks: []
      },
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z'
    };

    const runner = createNoopRunner({
      classification: 'client_followup',
      reference_intent: 'none',
      add_items: [
        {
          category: 'FEATURE',
          label: 'WhatsApp order button',
          value: 'WhatsApp order button',
          tier: 'CONFIRMED',
          verbatim_quote: 'WhatsApp order button'
        }
      ],
      update_items: [
        {
          item_id: 'itm_store',
          new_value: '1-page digital menu with address',
          tier: 'CONFIRMED',
          verbatim_quote: '1-page digital menu with our address'
        }
      ],
      add_questions: [],
      remove_item_ids: ['itm_arch_payment_gateway'],
      // LLM erroneously tries to resolve untouched open items:
      resolve_item_ids: ['itm_budget', 'itm_timeline', 'itm_content'],
      add_exclusions: ['Online store and Stripe checkout'],
      resolve_collision_ids: [],
      set_approver: null,
      chat_reply_summary: 'Pivoted to 1-page digital menu with WhatsApp order button.'
    });

    const result = await processWorkspaceChatMessage({
      project,
      chat: createBaseChat(project.id),
      recentMessages: [],
      content:
        "Actually, scratch the entire online store and Stripe checkout. We won't sell online at all—just build a 1-page digital menu with our address and a WhatsApp order button.",
      sourceType: 'paste',
      llmRunner: runner
    });

    const budget = result.nextBriefData.items.find((i) => i.id === 'itm_budget');
    const timeline = result.nextBriefData.items.find((i) => i.id === 'itm_timeline');
    const content = result.nextBriefData.items.find((i) => i.id === 'itm_content');
    expect(budget?.tier).toBe('MISSING');
    expect(budget?.value).toBe('To be confirmed');
    expect(timeline?.tier).toBe('MISSING');
    expect(content?.tier).toBe('MISSING');
    expect(result.nextBriefData.items.some((i) => i.id === 'itm_arch_payment_gateway')).toBe(false);
    expect(result.nextBriefData.projectType).toBe('PORTFOLIO_BROCHURE');
  });

  it('Test 17: post-lock polite assumption routes to scope_guard while pure filler does not', async () => {
    const lockedProject: WorkspaceProject = {
      id: 'prj_t17',
      sessionId: '11111111-1111-4111-8111-111111111111',
      title: 'SaaS Portal',
      status: 'locked',
      version: 2,
      rawMessage: 'Build a SaaS client portal with email/password login.',
      outputLanguage: 'en',
      briefData: {
        title: 'SaaS Portal',
        projectType: 'SAAS_WEB_APP',
        detectedLanguage: 'en',
        outputLanguage: 'en',
        analysisEngine: 'adaption',
        items: [
          {
            id: 'itm_login',
            category: 'FEATURE',
            label: 'Login screen',
            value: 'Email/password login screen',
            tier: 'CONFIRMED',
            verbatimQuote: 'email/password login',
            translatedGloss: null,
            vagueTerm: null,
            confirmationState: 'CLIENT_CONFIRMED',
            verifiedOffset: null,
            matchStatus: 'exact',
            provenance: { source: 'Original Request', timestamp: '2026-12-08T00:00:00.000Z' }
          }
        ],
        vagueTerms: [],
        unsettledDecisions: [],
        checklist: [],
        questions: [],
        collisions: [],
        explicitExclusions: [],
        acceptanceCriteria: [],
        isLocked: true,
        lockedAt: '2026-12-08T00:00:00.000Z',
        scopeChecks: []
      },
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z'
    };

    const runner = createNoopRunner({ intent: 'chat_qa' });

    const politeCreepIntent = await classifyMessageIntent({
      content:
        "Loved the staging link! Quick question—since you're already building the login screen, I assume Google/Okta SSO and exportable admin audit logs are included, right? Checking before Friday's board meeting!",
      project: lockedProject,
      sourceType: 'paste',
      runner,
      useLlm: false
    });
    expect(politeCreepIntent).toBe('scope_guard');

    const metaQuestionIntent = await classifyMessageIntent({
      content: 'What did we exclude from the locked baseline?',
      project: lockedProject,
      sourceType: 'paste',
      runner,
      useLlm: false
    });
    expect(metaQuestionIntent).toBe('chat_qa');
  });
});
