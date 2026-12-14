import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { WorkspaceProject } from '../src/schemas/project.schema.js';
import { type StreamingTextRunner } from '../src/services/adaptionClient.js';
import { InMemoryUserRepository } from '../src/services/auth.service.js';
import { processWorkspaceChatMessage } from '../src/services/continuousChat.service.js';
import { routeWorkspaceMessage } from '../src/services/intentRouter.service.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';

function makeProject(overrides: Partial<WorkspaceProject> = {}): WorkspaceProject {
  const now = new Date().toISOString();
  return {
    id: 'prj_router_test',
    title: 'Test Project',
    status: 'draft',
    version: 1,
    outputLanguage: 'en',
    rawMessage: '',
    briefData: {
      projectType: 'GENERAL',
      items: [],
      vagueTerms: [],
      unsettledDecisions: [],
      checklist: [],
      questions: [],
      rubricCoverage: {
        deliverables: 'missing',
        features_pages: 'missing',
        content_ownership: 'missing',
        timeline: 'missing',
        budget_revisions: 'missing',
        definition_of_done: 'missing'
      },
      collisions: [],
      explicitExclusions: [],
      acceptanceCriteria: [],
      readinessBreakdown: {
        basePercent: 0,
        confirmedCount: 0,
        unclearCount: 0,
        missingCount: 5,
        openCriticalCount: 0,
        openWarningCount: 0,
        cappedAt79: false,
        finalScore: 0
      },
      clarityDraft: null,
      formattedDocument: null,
      isLocked: false,
      lockedAt: null,
      scopeChecks: [],
      changeOrders: []
    },
    lockedSnapshot: null,
    chats: [
      {
        id: 'cht_1',
        projectId: 'prj_router_test',
        title: 'Initial Request',
        createdAt: now,
        updatedAt: now
      }
    ],
    provenanceLogs: [],
    activeClarityLink: null,
    clarityReceipt: [],
    createdAt: now,
    updatedAt: now,
    ...overrides
  };
}

function createSemanticMockRunner(): StreamingTextRunner {
  return {
    async generateText(params) {
      if (params.systemInstruction.includes('semantic intent router')) {
        const parsed = JSON.parse(params.input) as { message: string; projectStatus: string };
        const msg = parsed.message.toLowerCase();

        if (
          msg.includes('tamil') ||
          msg.includes('fair price') ||
          msg.includes('how are you')
        ) {
          return JSON.stringify({
            route: 'chitchat_or_help',
            confidence: 0.94,
            reason: 'Conversational or app-help question'
          });
        }
        if (msg.includes('clarity link')) {
          return JSON.stringify({
            route: 'clarity_action',
            confidence: 0.95,
            reason: 'User asked to generate a Clarity Link'
          });
        }
        if (msg.includes('still missing') || msg.includes('did we exclude')) {
          return JSON.stringify({
            route: 'brief_qa',
            confidence: 0.96,
            reason: 'Read-only question about current brief'
          });
        }
        if (parsed.projectStatus === 'locked' && msg.includes('google sso')) {
          return JSON.stringify({
            route: 'scope_guard',
            confidence: 0.93,
            reason: 'Polite post-lock assumption adding SSO'
          });
        }
        if (msg.includes('add a blog') || msg.includes('stripe checkout')) {
          return JSON.stringify({
            route: 'brief_edit',
            confidence: 0.91,
            reason: 'Request to add features to draft brief'
          });
        }
        if (msg.includes('bakery website')) {
          return JSON.stringify({
            route: 'brief_intake',
            confidence: 0.95,
            reason: 'Client project scope description'
          });
        }
      }

      if (params.systemInstruction.includes('concise scoping assistant')) {
        return 'You can paste Tamil or English client messages anytime—just share the brief when ready!';
      }

      // Extraction / patch JSON fallback
      return JSON.stringify({
        project_type: 'WEBSITE',
        detected_language: 'en',
        items: [
          {
            category: 'DELIVERABLE',
            label: '5-page bakery website',
            value: '5-page bakery website',
            tier: 'CONFIRMED',
            verbatim_quote: 'Make a 5-page bakery website'
          }
        ],
        vague_terms: [],
        unsettled_decisions: [],
        checklist: ['Build 5-page bakery website'],
        questions: [],
        explicit_exclusions: [],
        classification: 'freelancer_edit',
        reference_intent: 'none',
        add_items: [
          {
            category: 'FEATURE',
            label: 'Blog & Stripe checkout',
            value: 'Blog and Stripe checkout',
            tier: 'CONFIRMED',
            verbatim_quote: 'Can you also add a blog and Stripe checkout?'
          }
        ],
        update_items: [],
        remove_item_ids: [],
        add_exclusions: [],
        chat_reply_summary: 'Added Blog & Stripe checkout to the draft brief.'
      });
    },
    async streamText() {
      return JSON.stringify({
        title: 'Bakery Website Brief',
        projectType: 'PORTFOLIO_BROCHURE',
        detectedLanguage: 'en',
        items: [
          {
            id: 'itm_1',
            category: 'DELIVERABLE',
            label: '5-page bakery website',
            value: '5-page bakery website',
            tier: 'CONFIRMED',
            verbatimQuote: 'Make a 5-page bakery website',
            translatedGloss: null,
            vagueTerm: null
          }
        ],
        vagueTerms: [],
        unsettledDecisions: [],
        checklist: [
          {
            id: 'chk_1',
            text: 'Build 5-page bakery website',
            isConfirmed: true
          }
        ],
        questions: [],
        explicitExclusions: []
      });
    }
  };
}

describe('Phase 20: Semantic Intent Router', () => {
  it('routes empty-project chitchat/help to chitchat_or_help with 200 OK and empty brief', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const userRepo = new InMemoryUserRepository();
    const runner = createSemanticMockRunner();
    const app = createApp({ projectRepo, userRepo, streamingRunner: runner });
    const agent = request.agent(app);

    const created = await agent.post('/api/projects').send({ title: 'Empty Workspace' });
    expect(created.status).toBe(201);
    const projectId = created.body.id as string;
    const chatId = created.body.chats[0].id as string;

    for (const msg of [
      'How are you?',
      'Can I paste Tamil messages here?',
      "What's a fair price for a landing page?"
    ]) {
      const res = await agent
        .post(`/api/projects/${projectId}/chats/${chatId}/message`)
        .send({ content: msg });

      expect(res.status).toBe(200);
      expect(res.body.didUpdateBrief).toBe(false);
      expect(res.body.intent).toBe('chat_qa');
      expect(res.body.assistantMessage.artifactMeta.route).toBe('chitchat_or_help');
      expect(res.body.project.briefData.items).toHaveLength(0);
    }
  });

  it('routes empty-project scope description ("Make a 5-page bakery website") to brief_intake', async () => {
    const project = makeProject();
    const runner = createSemanticMockRunner();

    const result = await processWorkspaceChatMessage({
      project,
      chat: project.chats[0]!,
      recentMessages: [],
      content: 'Make a 5-page bakery website',
      sourceType: 'paste',
      llmRunner: runner
    });

    expect(result.route).toBe('brief_intake');
    expect(result.intent).toBe('brief_update');
    expect(result.didUpdateBrief).toBe(true);
    expect(result.nextBriefData.items.length).toBeGreaterThan(0);
  });

  it('distinguishes draft feature-request questions from read-only brief_qa and clarity_action', async () => {
    const project = makeProject({
      briefData: {
        ...makeProject().briefData,
        items: [
          {
            id: 'itm_1',
            category: 'DELIVERABLE',
            label: 'Bakery website',
            value: '5-page bakery website',
            tier: 'CONFIRMED',
            confirmationState: 'CLIENT_CONFIRMED',
            verbatimQuote: 'Make a 5-page bakery website',
            verifiedOffset: { start: 0, end: 28 },
            matchStatus: 'exact',
            translatedGloss: null,
            provenance: { source: 'Original Request', timestamp: new Date().toISOString() }
          }
        ]
      }
    });
    const runner = createSemanticMockRunner();

    const addFeatureDecision = await routeWorkspaceMessage({
      content: 'Can you also add a blog and Stripe checkout?',
      project,
      sourceType: 'paste',
      runner,
      useLlm: true
    });
    expect(addFeatureDecision.route).toBe('brief_edit');
    expect(addFeatureDecision.intent).toBe('brief_update');
    expect(addFeatureDecision.usedLlm).toBe(true);

    const qaDecision = await routeWorkspaceMessage({
      content: "What's still missing from the brief?",
      project,
      sourceType: 'paste',
      runner,
      useLlm: true
    });
    expect(qaDecision.route).toBe('brief_qa');
    expect(qaDecision.intent).toBe('chat_qa');

    const clarityDecision = await routeWorkspaceMessage({
      content: 'Generate a clarity link for the open blockers',
      project,
      sourceType: 'paste',
      runner,
      useLlm: true
    });
    expect(clarityDecision.route).toBe('clarity_action');
    expect(clarityDecision.intent).toBe('chat_qa');
  });

  it('routes locked polite assumptions to scope_guard and exclusions questions to brief_qa', async () => {
    const lockedProject = makeProject({
      status: 'locked',
      briefData: {
        ...makeProject().briefData,
        isLocked: true,
        items: [
          {
            id: 'itm_1',
            category: 'DELIVERABLE',
            label: 'Marketing site',
            value: '5-page website',
            tier: 'CONFIRMED',
            confirmationState: 'CLIENT_CONFIRMED',
            verbatimQuote: '5-page website',
            verifiedOffset: { start: 0, end: 14 },
            matchStatus: 'exact',
            translatedGloss: null,
            provenance: { source: 'Original Request', timestamp: new Date().toISOString() }
          }
        ]
      }
    });
    const runner = createSemanticMockRunner();

    const ssoDecision = await routeWorkspaceMessage({
      content: 'Quick question — Google SSO is included, right?',
      project: lockedProject,
      sourceType: 'paste',
      runner,
      useLlm: true
    });
    expect(ssoDecision.route).toBe('scope_guard');
    expect(ssoDecision.intent).toBe('scope_guard');

    const excludeQaDecision = await routeWorkspaceMessage({
      content: 'What did we exclude?',
      project: lockedProject,
      sourceType: 'paste',
      runner,
      useLlm: true
    });
    expect(excludeQaDecision.route).toBe('brief_qa');
    expect(excludeQaDecision.intent).toBe('chat_qa');
  });

  it('applies low-confidence gate on empty projects and degrades cleanly on non-router mock JSON', async () => {
    const emptyProject = makeProject();
    const lowConfRunner: StreamingTextRunner = {
      async generateText() {
        return JSON.stringify({
          route: 'brief_intake',
          confidence: 0.42,
          reason: 'Uncertain short message'
        });
      },
      async streamText() {
        return '{}';
      }
    };

    const lowConf = await routeWorkspaceMessage({
      content: 'Just thinking out loud here',
      project: emptyProject,
      sourceType: 'paste',
      runner: lowConfRunner,
      useLlm: true
    });
    expect(lowConf.route).toBe('chitchat_or_help');
    expect(lowConf.intent).toBe('chat_qa');

    const nonRouterRunner: StreamingTextRunner = {
      async generateText() {
        return '{"unrelated":"mock_payload"}';
      },
      async streamText() {
        return '{}';
      }
    };

    const fallbackDecision = await routeWorkspaceMessage({
      content: 'Build an e-commerce store for sneakers',
      project: emptyProject,
      sourceType: 'paste',
      runner: nonRouterRunner,
      useLlm: true
    });
    expect(fallbackDecision.route).toBe('brief_intake');
    expect(fallbackDecision.intent).toBe('brief_update');
    expect(fallbackDecision.usedLlm).toBe(false);
  });
});
