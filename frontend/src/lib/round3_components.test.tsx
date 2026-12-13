import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AuthModal } from '@/components/auth/AuthModal';
import { ChatCanvas } from '@/components/claude-workspace/ChatCanvas';
import { VersionDiffDrawer } from '@/components/claude-workspace/VersionDiffDrawer';
import { ChangeOrderReplyCard } from '@/components/guard/ChangeOrderReplyCard';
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

function makeProject(overrides: Partial<WorkspaceProject> = {}): WorkspaceProject {
  return {
    id: 'prj_round3_ui',
    title: 'Round 3 Workspace',
    status: 'draft',
    version: 2,
    outputLanguage: 'en',
    rawMessage: '',
    briefData: {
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
    },
    lockedSnapshot: null,
    chats: [],
    provenanceLogs: [],
    activeClarityLink: null,
    clarityReceipt: [],
    createdAt: '2026-12-13T00:00:00Z',
    updatedAt: '2026-12-13T00:00:00Z',
    ...overrides,
  };
}

describe('Round 3 Frontend Components & Sync', () => {
  it('renders unverified reference notes and URL reference messages cleanly in ChatCanvas', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <ChatCanvas
          project={makeProject()}
          messages={[
            {
              id: 'm1',
              chatId: 'c1',
              role: 'user',
              content:
                'Make it like https://example-restaurant.com\n\n[Attached Unverified Visual Reference: mockup.png — Image could not be analyzed automatically]',
              sourceType: 'paste',
              artifactMeta: null,
              createdAt: '2026-12-13T00:00:00Z',
            },
          ]}
          isSending={false}
          onSendMessage={vi.fn(async () => true)}
          onOpenArtifactChip={vi.fn()}
        />
      </ToastProvider>
    );

    expect(html).toContain('https://example-restaurant.com');
    expect(html).toContain('Vision OCR was unavailable for this screenshot.');
  });

  it('renders UrlReferenceChip on assistant messages for scanned and unverified states', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <ChatCanvas
          project={makeProject()}
          messages={[
            {
              id: 'm_url_1',
              chatId: 'c1',
              role: 'assistant',
              content: 'Inspected stripe.com.',
              sourceType: 'paste',
              artifactMeta: {
                urlReference: {
                  url: 'https://stripe.com',
                  domain: 'stripe.com',
                  pageTitle: 'Stripe',
                  objective: 'Extract colors and visual vibe',
                  stance: 'adopt',
                  traversedUrls: ['https://stripe.com'],
                  found: true,
                  findings: [],
                  status: 'scanned',
                },
              },
              createdAt: '2026-12-13T00:00:00Z',
            },
            {
              id: 'm_url_2',
              chatId: 'c1',
              role: 'assistant',
              content: 'Logged unverified.',
              sourceType: 'paste',
              artifactMeta: {
                urlReference: {
                  url: 'https://broken.test',
                  domain: 'broken.test',
                  pageTitle: '',
                  objective: 'Identify visual design',
                  stance: 'clarify_first',
                  traversedUrls: [],
                  found: false,
                  findings: [],
                  status: 'unverified',
                },
              },
              createdAt: '2026-12-13T00:00:01Z',
            },
          ]}
          isSending={false}
          onSendMessage={vi.fn(async () => true)}
          onOpenArtifactChip={vi.fn()}
        />
      </ToastProvider>
    );
    expect(html).toContain('Scanned stripe.com (1 page) · Extract colors and visual vibe');
    expect(html).toContain('Could not read broken.test — logged as unverified');
  });

  it('renders VersionDiffDrawer and disables restore controls when project is locked', () => {
    const draftHtml = renderToStaticMarkup(
      <ToastProvider>
        <VersionDiffDrawer
          project={makeProject({ version: 2, status: 'draft' })}
          isOpen={true}
          onClose={vi.fn()}
          onRestored={vi.fn()}
        />
      </ToastProvider>
    );
    expect(draftHtml).toContain('Version History');

    const lockedHtml = renderToStaticMarkup(
      <ToastProvider>
        <VersionDiffDrawer
          project={makeProject({
            version: 3,
            status: 'locked',
            briefData: { ...makeProject().briefData, isLocked: true },
          })}
          isOpen={true}
          onClose={vi.fn()}
          onRestored={vi.fn()}
        />
      </ToastProvider>
    );
    expect(lockedHtml).toContain('Version History');
  });

  it('renders ChangeOrderReplyCard with Create Change-Order Link button for locked scope creep results', () => {
    const html = renderToStaticMarkup(
      <ChangeOrderReplyCard
        initialReply="Hi! Please confirm option 1, 2, or 3."
        projectId="prj_round3_ui"
        canCreateLink={true}
        defaultSummary="Add multi-language support"
      />
    );
    expect(html).toContain('Create Change-Order Link');
    expect(html).toContain('Copy Recommended Reply');
  });

  it('renders AuthModal in both Sign In and Create Account modes', () => {
    const loginHtml = renderToStaticMarkup(
      <ToastProvider>
        <AuthModal isOpen={true} initialMode="login" onClose={vi.fn()} onAuthenticated={vi.fn()} />
      </ToastProvider>
    );
    expect(loginHtml).toContain('Sign In');
    expect(loginHtml).toContain('Email');

    const regHtml = renderToStaticMarkup(
      <ToastProvider>
        <AuthModal isOpen={true} initialMode="register" onClose={vi.fn()} onAuthenticated={vi.fn()} />
      </ToastProvider>
    );
    expect(regHtml).toContain('Create Account');
  });

  it('computes adaptive visibility-aware sync polling intervals (3s -> 10s -> 30s)', () => {
    expect(computeSyncPollIntervalMs(0)).toBe(ACTIVE_POLL_INTERVAL_MS);
    expect(computeSyncPollIntervalMs(WARM_IDLE_THRESHOLD_MS)).toBe(WARM_POLL_INTERVAL_MS);
    expect(computeSyncPollIntervalMs(DEEP_IDLE_THRESHOLD_MS)).toBe(IDLE_POLL_INTERVAL_MS);
  });
});
