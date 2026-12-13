import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ChatCanvas, UrlReferenceChip } from '@/components/claude-workspace/ChatCanvas';
import { ToastProvider } from '@/components/ui/Toast';
import type { UrlReferenceArtifact, WorkspaceProject } from '@/types/brief';

function makeProject(): WorkspaceProject {
  return {
    id: 'prj_url_chip',
    title: 'URL Chip Test',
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
  };
}

describe('ChatCanvas URL Scan Chip', () => {
  const scannedArtifact: UrlReferenceArtifact = {
    url: 'https://stripe.com',
    domain: 'stripe.com',
    pageTitle: 'Stripe',
    objective: 'Identify visual style, color palette, typography',
    stance: 'clarify_first',
    traversedUrls: ['https://stripe.com', 'https://stripe.com/pricing'],
    found: true,
    findings: [
      {
        id: 'f_design_1',
        label: 'Design style',
        summary: 'Indigo #635bff palette with crisp sans-serif typography',
        category: 'DESIGN',
        sourceUrl: 'https://stripe.com',
        evidence: 'Theme color #635bff',
      },
    ],
    status: 'scanned',
    visualSummary: 'Theme color #635bff',
  };

  const notFoundArtifact: UrlReferenceArtifact = {
    url: 'https://stripe.com',
    domain: 'stripe.com',
    pageTitle: 'Stripe',
    objective: 'Find bakery menu',
    stance: 'adopt',
    traversedUrls: ['https://stripe.com'],
    found: false,
    findings: [],
    status: 'scanned',
  };

  const unverifiedArtifact: UrlReferenceArtifact = {
    url: 'https://blocked.test',
    domain: 'blocked.test',
    pageTitle: '',
    objective: 'Inspect page',
    stance: 'clarify_first',
    traversedUrls: [],
    found: false,
    findings: [],
    status: 'unverified',
    error: 'Timeout',
  };

  it('renders scanned, not-found, and unverified URL Scan Chips in ChatCanvas', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <ChatCanvas
          project={makeProject()}
          messages={[
            {
              id: 'm1',
              chatId: 'c1',
              role: 'assistant',
              content: 'Scanned Stripe.',
              sourceType: 'paste',
              artifactMeta: { urlReference: scannedArtifact },
              createdAt: '2026-12-13T00:00:00Z',
            },
            {
              id: 'm2',
              chatId: 'c1',
              role: 'assistant',
              content: 'Detail not found.',
              sourceType: 'paste',
              artifactMeta: { urlReference: notFoundArtifact },
              createdAt: '2026-12-13T00:01:00Z',
            },
            {
              id: 'm3',
              chatId: 'c1',
              role: 'assistant',
              content: 'Could not read.',
              sourceType: 'paste',
              artifactMeta: { urlReference: unverifiedArtifact },
              createdAt: '2026-12-13T00:02:00Z',
            },
          ]}
          isSending={false}
          onSendMessage={vi.fn(async () => true)}
          onOpenArtifactChip={vi.fn()}
        />
      </ToastProvider>
    );

    expect(html).toContain('Scanned stripe.com (2 pages) · Identify visual style, color palette, typography');
    expect(html).toContain('Scanned stripe.com — requested detail not found');
    expect(html).toContain('Could not read blocked.test — logged as unverified');
  });

  it('expands UrlReferenceChip to show traversedUrls, findings, and evidence', () => {
    const expandedHtml = renderToStaticMarkup(
      <UrlReferenceChip urlRef={scannedArtifact} defaultExpanded />
    );

    expect(expandedHtml).toContain('Traversed: https://stripe.com, https://stripe.com/pricing');
    expect(expandedHtml).toContain('Design style:');
    expect(expandedHtml).toContain('Indigo #635bff palette with crisp sans-serif typography');
    expect(expandedHtml).toContain('Theme color #635bff');
  });
});
