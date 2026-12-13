import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BriefSlideOverPanel } from '@/components/claude-workspace/BriefSlideOverPanel';
import { ChatCanvas, SAMPLE_BAKERY_BRIEF } from '@/components/claude-workspace/ChatCanvas';
import { ChangeOrderReplyCard } from '@/components/guard/ChangeOrderReplyCard';
import {
  deriveActiveBeaconId,
  readTipsMuted,
  TIPS_MUTED_KEY,
  writeTipsMuted,
} from '@/components/claude-workspace/GuidanceBeacon';
import {
  ActionPopover,
  HOVER_TIPS_HIDDEN_KEY,
  readHoverTipsHidden,
  writeHoverTipsHidden,
} from '@/components/ui/ActionPopover';
import { ToastProvider } from '@/components/ui/Toast';
import {
  ACTIVE_POLL_INTERVAL_MS,
  computeSyncPollIntervalMs,
  DEEP_IDLE_THRESHOLD_MS,
  IDLE_POLL_INTERVAL_MS,
  WARM_IDLE_THRESHOLD_MS,
  WARM_POLL_INTERVAL_MS,
} from '@/hooks/useProjectSync';
import type { WorkspaceProject } from '@/types/brief';

function makeProject(
  briefOverrides: Partial<WorkspaceProject['briefData']> = {},
  projectOverrides: Partial<WorkspaceProject> = {}
): WorkspaceProject {
  const baseBrief: WorkspaceProject['briefData'] = {
    projectType: 'GENERAL',
    items: [],
    vagueTerms: [],
    unsettledDecisions: [],
    checklist: [],
    questions: [],
    collisions: [],
    explicitExclusions: [],
    acceptanceCriteria: [],
    scopeChecks: [],
    ...briefOverrides,
  };

  return {
    id: 'prj_stage_test',
    title: 'Test Workspace',
    status: 'draft',
    version: 1,
    outputLanguage: 'en',
    rawMessage: '',
    lockedSnapshot: null,
    chats: [],
    provenanceLogs: [],
    activeClarityLink: null,
    clarityReceipt: [],
    createdAt: '2026-12-13T00:00:00.000Z',
    updatedAt: '2026-12-13T00:00:00.000Z',
    ...projectOverrides,
    briefData: baseBrief,
  };
}

function makeItem(id: string, tier: 'CONFIRMED' | 'MISSING' | 'UNCLEAR') {
  return {
    id,
    category: 'DELIVERABLE' as const,
    label: `Item ${id}`,
    value: tier === 'CONFIRMED' ? 'Confirmed value' : 'To be confirmed',
    tier,
    verbatimQuote: tier === 'CONFIRMED' ? 'Confirmed value' : null,
    translatedGloss: null,
    vagueTerm: null,
    verifiedOffset: null,
    provenance: { source: 'Original Request' as const, timestamp: '2026-12-13T00:00:00.000Z' },
  };
}

describe('Zero-Chrome Walkthrough, Progressive Disclosure & Polling Backoff', () => {
  it('derives at most one active beacon across review_questions -> preview_clarity -> lock_baseline -> test_scope_guard', () => {
    expect(deriveActiveBeaconId(makeProject())).toBeNull();

    expect(
      deriveActiveBeaconId(
        makeProject({ items: [makeItem('i1', 'CONFIRMED'), makeItem('i2', 'MISSING')] })
      )
    ).toBe('review_questions');

    expect(
      deriveActiveBeaconId(
        makeProject(
          { items: [makeItem('i1', 'CONFIRMED'), makeItem('i2', 'MISSING')] },
          {
            activeClarityLink: {
              token: 'tok_1',
              url: 'https://briefready.test/c/tok_1',
              status: 'ACTIVE',
              expiresAt: '2026-12-20T00:00:00.000Z',
              createdAt: '2026-12-13T00:00:00.000Z',
              submittedAt: null,
            },
          }
        )
      )
    ).toBe('preview_clarity');

    expect(
      deriveActiveBeaconId(makeProject({ items: [makeItem('i1', 'CONFIRMED')] }))
    ).toBe('lock_baseline');

    expect(
      deriveActiveBeaconId(
        makeProject({ items: [makeItem('i1', 'CONFIRMED')], isLocked: true }, { status: 'locked' })
      )
    ).toBe('test_scope_guard');

    expect(
      deriveActiveBeaconId(
        makeProject(
          {
            items: [makeItem('i1', 'CONFIRMED')],
            isLocked: true,
            scopeChecks: [
              {
                briefId: 'prj_stage_test',
                checkedAt: '2026-12-13T01:00:00.000Z',
                tone: 'collaborative',
                summary: { inScopeCount: 0, greyAreaCount: 0, outOfScopeCount: 1 },
                diffs: [],
                changeOrderReply: 'Out of scope.',
              },
            ],
          },
          { status: 'locked' }
        )
      )
    ).toBeNull();
  });

  it('persists br_tips_muted and br_hover_tips_hidden in localStorage and wraps ActionPopover trigger cleanly', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
      dispatchEvent: vi.fn(),
    });

    try {
      expect(readTipsMuted()).toBe(false);
      writeTipsMuted(true);
      expect(store.get(TIPS_MUTED_KEY)).toBe('true');
      expect(readTipsMuted()).toBe(true);

      expect(readHoverTipsHidden()).toBe(false);
      writeHoverTipsHidden(true);
      expect(store.get(HOVER_TIPS_HIDDEN_KEY)).toBe('true');
      expect(readHoverTipsHidden()).toBe(true);

      const html = renderToStaticMarkup(
        <ActionPopover title="Scope Readiness" description="Backed by quotes">
          <button type="button">0% ready</button>
        </ActionPopover>
      );
      expect(html).toContain('0% ready');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('backs off sync-cursor polling from 3s -> 10s -> 30s on idle', () => {
    expect(computeSyncPollIntervalMs(0)).toBe(ACTIVE_POLL_INTERVAL_MS);
    expect(computeSyncPollIntervalMs(WARM_IDLE_THRESHOLD_MS - 1)).toBe(ACTIVE_POLL_INTERVAL_MS);
    expect(computeSyncPollIntervalMs(WARM_IDLE_THRESHOLD_MS)).toBe(WARM_POLL_INTERVAL_MS);
    expect(computeSyncPollIntervalMs(DEEP_IDLE_THRESHOLD_MS - 1)).toBe(WARM_POLL_INTERVAL_MS);
    expect(computeSyncPollIntervalMs(DEEP_IDLE_THRESHOLD_MS)).toBe(IDLE_POLL_INTERVAL_MS);
  });

  it('renders minimalist empty state with Fill sample bakery brief pill and hides clutter when items.length === 0', () => {
    const noop = async () => {};
    const onSendMessage = vi.fn(async () => true);

    const chatHtml = renderToStaticMarkup(
      <ToastProvider>
        <ChatCanvas
          project={makeProject()}
          messages={[]}
          isSending={false}
          onSendMessage={onSendMessage}
          onOpenArtifactChip={vi.fn()}
        />
      </ToastProvider>
    );
    expect(chatHtml).toContain('Drop the messy client chat. Separate facts from guesses.');
    expect(chatHtml).toContain('Fill sample bakery brief');
    expect(chatHtml).toContain('Attach reference screenshot');
    expect(SAMPLE_BAKERY_BRIEF).toContain('December 28, 2026');
    expect(onSendMessage).not.toHaveBeenCalled();

    const emptyPanelHtml = renderToStaticMarkup(
      <ToastProvider>
        <BriefSlideOverPanel
          project={makeProject()}
          isOpen={true}
          activeTab="brief"
          onTabChange={vi.fn()}
          onOpen={vi.fn()}
          onClose={vi.fn()}
          changedIds={new Set()}
          isDownloadingDocx={false}
          isPublishingClarity={false}
          onDownloadDocx={noop}
          onOpenLockDialog={vi.fn()}
          onSaveItemEdit={noop}
          onDeleteItem={noop}
          onAddExclusion={noop}
          onRemoveExclusion={noop}
          onSaveAcceptance={noop}
          onPublishClarity={async () => null}
          onChangeProjectType={noop}
        />
      </ToastProvider>
    );
    expect(emptyPanelHtml).toContain('Your Live Brief will build here');
    expect(emptyPanelHtml).toContain('Once you paste a client message, dictate, or fill the sample brief');
    expect(emptyPanelHtml).not.toContain('title="Clarity Link"');
    expect(emptyPanelHtml).not.toContain('Download .docx');
    expect(emptyPanelHtml).not.toContain('Lock Baseline');
    expect(emptyPanelHtml).not.toContain('Open version history');
    expect(emptyPanelHtml).not.toContain('Scope Atlas');
  });

  it('renders Publish Clarity Link action bar above the brief when draft has open gaps, and shows Copy Link once active', () => {
    const noop = async () => {};
    const draftWithGaps = makeProject({
      items: [
        {
          id: 'itm_1',
          category: 'DELIVERABLE',
          label: 'Website',
          value: 'make a beautiful website',
          tier: 'CONFIRMED',
          verbatimQuote: 'make a beautiful website',
          translatedGloss: null,
          vagueTerm: null,
          verifiedOffset: { start: 0, end: 24 },
          matchStatus: 'exact',
          provenance: { source: 'Original Request', timestamp: '2026-12-01T00:00:00Z' },
        },
        {
          id: 'itm_2',
          category: 'DATE',
          label: 'Target Launch Date',
          value: 'To be confirmed',
          tier: 'MISSING',
          verbatimQuote: null,
          translatedGloss: null,
          vagueTerm: null,
          verifiedOffset: null,
          matchStatus: null,
          provenance: { source: 'Original Request', timestamp: '2026-12-01T00:00:00Z' },
        },
      ],
      questions: [
        {
          id: 'q_1',
          itemId: 'itm_2',
          priority: 'HIGH',
          question: 'What is your target launch date?',
          quotedContext: null,
          inputType: 'text',
          options: undefined,
          whyItMatters: 'Protects schedule.',
        },
      ],
    });

    const draftPanelHtml = renderToStaticMarkup(
      <ToastProvider>
        <BriefSlideOverPanel
          project={draftWithGaps}
          isOpen={true}
          activeTab="brief"
          onTabChange={vi.fn()}
          onOpen={vi.fn()}
          onClose={vi.fn()}
          changedIds={new Set()}
          isDownloadingDocx={false}
          isPublishingClarity={false}
          onDownloadDocx={noop}
          onOpenLockDialog={vi.fn()}
          onSaveItemEdit={noop}
          onDeleteItem={noop}
          onAddExclusion={noop}
          onRemoveExclusion={noop}
          onSaveAcceptance={noop}
          onPublishClarity={async () => null}
          onChangeProjectType={noop}
        />
      </ToastProvider>
    );
    expect(draftPanelHtml).toContain('1 open gap need client input');
    expect(draftPanelHtml).toContain('Publish Clarity Link');

    const activePanelHtml = renderToStaticMarkup(
      <ToastProvider>
        <BriefSlideOverPanel
          project={{
            ...draftWithGaps,
            activeClarityLink: {
              token: 'tok_abc',
              url: '/c/tok_abc',
              status: 'ACTIVE',
              expiresAt: '2026-12-20T00:00:00Z',
            },
          }}
          isOpen={true}
          activeTab="brief"
          onTabChange={vi.fn()}
          onOpen={vi.fn()}
          onClose={vi.fn()}
          changedIds={new Set()}
          isDownloadingDocx={false}
          isPublishingClarity={false}
          onDownloadDocx={noop}
          onOpenLockDialog={vi.fn()}
          onSaveItemEdit={noop}
          onDeleteItem={noop}
          onAddExclusion={noop}
          onRemoveExclusion={noop}
          onSaveAcceptance={noop}
          onPublishClarity={async () => null}
          onChangeProjectType={noop}
        />
      </ToastProvider>
    );
    expect(activePanelHtml).toContain('Clarity Link live');
    expect(activePanelHtml).toContain('/c/tok_abc');
    expect(activePanelHtml).toContain('Copy Link');
    expect(activePanelHtml).toContain('Preview as Client');
  });

  it('renders Create Change-Order Link visibly on locked Scope Creep Guard results for both OUT_OF_SCOPE and GREY_AREA clauses', () => {
    const lockedProject = makeProject(
      {
        isLocked: true,
        items: [
          {
            id: 'itm_1',
            category: 'DELIVERABLE',
            label: 'Website',
            value: 'Portfolio website',
            tier: 'CONFIRMED',
            verbatimQuote: 'Portfolio website',
            translatedGloss: null,
            vagueTerm: null,
            verifiedOffset: { start: 0, end: 17 },
            matchStatus: 'exact',
            provenance: { source: 'Original Request', timestamp: '2026-12-01T00:00:00Z' },
          },
        ],
      },
      { status: 'locked' }
    );

    const chatWithGreyAreaHtml = renderToStaticMarkup(
      <ToastProvider>
        <ChatCanvas
          project={lockedProject}
          messages={[
            {
              id: 'msg_1',
              chatId: 'cht_1',
              role: 'assistant',
              content: 'Scope Creep Guard checked 1 clause: 0 Out-of-Scope, 1 Grey Area, 0 In-Scope.',
              sourceType: 'paste',
              artifactMeta: {
                mode: 'locked_scope_guard',
                scopeCheck: {
                  briefId: lockedProject.id,
                  checkedAt: '2026-12-13T00:00:00Z',
                  tone: 'collaborative',
                  summary: { inScopeCount: 0, greyAreaCount: 1, outOfScopeCount: 0 },
                  diffs: [
                    {
                      id: 'dif_1',
                      requestedText: 'use React,node,express',
                      verdict: 'GREY_AREA',
                      newMessageQuote: 'use React,node,express',
                      baselineQuote: null,
                      rationale: 'Unspecified technical constraint.',
                      suggestedImpact: 'Confirm feasibility or issue a Change Order.',
                    },
                  ],
                  changeOrderReply: 'Hi! Needs scope alignment.',
                  optionsReply: {
                    option1Phase2: 'Option 1',
                    option2Swap: 'Option 2',
                    option3AddNow: 'Option 3',
                  },
                },
              },
              createdAt: '2026-12-13T00:00:00Z',
            },
          ]}
          isSending={false}
          onSendMessage={vi.fn(async () => true)}
          onOpenArtifactChip={vi.fn()}
        />
      </ToastProvider>
    );
    expect(chatWithGreyAreaHtml).toContain('Create Change-Order Link');

    const cardHtml = renderToStaticMarkup(
      <ChangeOrderReplyCard
        initialReply="Hi! Needs scope alignment."
        projectId={lockedProject.id}
        canCreateLink={true}
        defaultSummary="use React,node,express"
      />
    );
    expect(cardHtml).toContain('Create Change-Order Link');
    expect(cardHtml).toContain('Copy Recommended Reply');
  });
});
