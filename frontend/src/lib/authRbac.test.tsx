import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { BriefSlideOverPanel } from '@/components/claude-workspace/BriefSlideOverPanel';
import { ChatCanvas } from '@/components/claude-workspace/ChatCanvas';
import { ClarifyEditorTab } from '@/components/claude-workspace/ClarifyEditorTab';
import { ToastProvider } from '@/components/ui/Toast';
import { getSafeRedirectPath } from '@/lib/safeRedirect';
import type { WorkspaceProject } from '@/types/brief';

function makeProject(role: 'owner' | 'editor' | 'viewer' = 'owner'): WorkspaceProject {
  return {
    id: 'prj_rbac_ui',
    title: 'RBAC UI Test',
    status: 'draft',
    version: 1,
    currentUserRole: role,
    outputLanguage: 'en',
    rawMessage: '',
    briefData: {
      projectType: 'GENERAL',
      items: [
        {
          id: 'itm_1',
          category: 'DELIVERABLE',
          label: 'Website',
          value: 'Portfolio site',
          tier: 'CONFIRMED',
          verbatimQuote: 'Portfolio site',
          translatedGloss: null,
          vagueTerm: null,
          verifiedOffset: { start: 0, end: 14 },
          matchStatus: 'exact',
          provenance: { source: 'Original Request', timestamp: '2026-12-14T00:00:00Z' },
        },
        {
          id: 'itm_2',
          category: 'DATE',
          label: 'Deadline',
          value: 'To be confirmed',
          tier: 'MISSING',
          verbatimQuote: null,
          translatedGloss: null,
          vagueTerm: null,
          verifiedOffset: null,
          matchStatus: null,
          provenance: { source: 'Original Request', timestamp: '2026-12-14T00:00:00Z' },
        },
      ],
      vagueTerms: [],
      unsettledDecisions: [],
      checklist: [],
      questions: [
        {
          id: 'q_1',
          itemId: 'itm_2',
          priority: 'HIGH',
          question: 'When is launch?',
          quotedContext: null,
          inputType: 'text',
        },
      ],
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
    createdAt: '2026-12-14T00:00:00Z',
    updatedAt: '2026-12-14T00:00:00Z',
  };
}

describe('Phase 20 Frontend Auth & RBAC UI', () => {
  it('validates safe ?next= redirect paths and blocks open redirects', () => {
    expect(getSafeRedirectPath('/workspace')).toBe('/workspace');
    expect(getSafeRedirectPath('/workspace/prj_1?chat=c1')).toBe('/workspace/prj_1?chat=c1');
    expect(getSafeRedirectPath('https://evil.com')).toBe('/workspace');
    expect(getSafeRedirectPath('//evil.com')).toBe('/workspace');
    expect(getSafeRedirectPath('/\\evil.com')).toBe('/workspace');
    expect(getSafeRedirectPath(null)).toBe('/workspace');
  });

  it('mounts AuthProvider cleanly around children', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <AuthProvider>
          <div>Protected Child</div>
        </AuthProvider>
      </ToastProvider>
    );
    expect(html).toContain('Protected Child');
  });

  it('enforces viewer read-only UI and editor owner-only Lock tooltip', () => {
    const noop = async () => {};
    const viewerProj = makeProject('viewer');

    const viewerChatHtml = renderToStaticMarkup(
      <ToastProvider>
        <ChatCanvas
          project={viewerProj}
          messages={[]}
          isSending={false}
          onSendMessage={vi.fn(async () => true)}
          onOpenArtifactChip={vi.fn()}
        />
      </ToastProvider>
    );
    expect(viewerChatHtml).toContain('View-only access');
    expect(viewerChatHtml).toContain('View-only access — messaging is disabled');

    const viewerPanelHtml = renderToStaticMarkup(
      <ToastProvider>
        <BriefSlideOverPanel
          project={viewerProj}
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
    expect(viewerPanelHtml).toContain('View-only access');
    expect(viewerPanelHtml).toContain('Download .docx');

    const viewerClarifyHtml = renderToStaticMarkup(
      <ToastProvider>
        <ClarifyEditorTab
          project={viewerProj}
          isPublishing={false}
          onPublishClarity={async () => null}
          onSaveDraftAnswer={noop}
        />
      </ToastProvider>
    );
    expect(viewerClarifyHtml).not.toContain('Publish Clarity Link');

    const editorPanelHtml = renderToStaticMarkup(
      <ToastProvider>
        <BriefSlideOverPanel
          project={makeProject('editor')}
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
    expect(editorPanelHtml).toContain('Only the project owner can perform this action');
  });
});
