'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ChevronDown,
  Link2,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Radio,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { ClarificationInterview } from '@/components/journey/ClarificationInterview';
import { HistoryPanel } from '@/components/journey/HistoryPanel';
import { JourneyRail } from '@/components/journey/JourneyRail';
import { LockBaselineDialog } from '@/components/journey/LockBaselineDialog';
import { SavedIndicator } from '@/components/journey/SavedIndicator';
import { UnderstandingNote } from '@/components/journey/UnderstandingNote';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { AuditItemCard } from '@/components/workspace/AuditItemCard';
import { BriefStatusStrip } from '@/components/workspace/BriefStatusStrip';
import { ClarityLinkModal } from '@/components/workspace/ClarityLinkModal';
import { DeliverablesChecklist } from '@/components/workspace/DeliverablesChecklist';
import { PrioritizedQuestionsList } from '@/components/workspace/PrioritizedQuestionsList';
import { ScopeReadinessMeter } from '@/components/workspace/ScopeReadinessMeter';
import { SourceMessagePane } from '@/components/workspace/SourceMessagePane';
import { UnsettledDecisionsPanel } from '@/components/workspace/UnsettledDecisionsPanel';
import { useBriefSync } from '@/hooks/useBriefSync';
import { useQuoteHighlight } from '@/hooks/useQuoteHighlight';
import { AtlasTimelineView } from '@/components/atlas/AtlasTimelineView';
import { ApiError, apiClient } from '@/lib/apiClient';
import { briefToAtlas } from '@/lib/atlas/briefToAtlas';
import type { AtlasNode } from '@/lib/atlas/types';
import {
  copyToClipboard,
  formatBriefMarkdown,
  formatQuestionsForCopy,
} from '@/lib/clipboard';
import { getBcp47 } from '@/lib/i18n';
import { summarizeReadiness } from '@/lib/readiness';
import type { AuditTier, BriefDetail, ClientQuestion, ItemCategory } from '@/types/brief';

const CATEGORIES: ('ALL' | ItemCategory)[] = [
  'ALL',
  'DELIVERABLE',
  'FEATURE',
  'DESIGN',
  'CONSTRAINT',
  'DATE',
  'RESPONSIBILITY',
  'RISK',
];

const TIERS: ('ALL' | AuditTier)[] = ['ALL', 'CONFIRMED', 'UNCLEAR', 'MISSING'];

// The 3D chunk is only fetched once someone opens the Atlas view.
const AtlasViewer = dynamic(() => import('@/components/atlas/AtlasViewer').then((m) => m.AtlasViewer), {
  ssr: false,
  loading: () => (
    <div className="h-[460px] rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)]" role="status" aria-label="Loading Scope Atlas" />
  ),
});

export default function BriefWorkspacePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const briefId = params?.id;
  const { brief, error, isLoading, isPolling, mutate } = useBriefSync(briefId);
  const { activeHighlight, handleHoverStart, handleHoverEnd } = useQuoteHighlight();

  const [mobileTab, setMobileTab] = useState<'source' | 'audit' | 'questions'>('audit');
  const [leftTab, setLeftTab] = useState<'source' | 'briefs'>('source');
  const [isInspectorOpen, setIsInspectorOpen] = useState(true);
  const [recentBriefs, setRecentBriefs] = useState<BriefDetail[]>([]);
  const [showAllQuestions, setShowAllQuestions] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | ItemCategory>('ALL');
  const [selectedTier, setSelectedTier] = useState<'ALL' | AuditTier>('ALL');
  const [focusRequest, setFocusRequest] = useState<{ nodeId: string; nonce: number }>();
  const [isLockDialogOpen, setIsLockDialogOpen] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient
      .listBriefs()
      .then((res) => {
        if (active) setRecentBriefs(res.briefs);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [briefId]);

  // The URL holds the view so a reload or a shared link lands in the same place.
  const rawView = searchParams.get('view');
  const view: 'list' | 'atlas' | 'checklist' | 'timeline' =
    rawView === 'atlas'
      ? 'atlas'
      : rawView === 'checklist'
      ? 'checklist'
      : rawView === 'timeline'
      ? 'timeline'
      : 'list';
  const setView = (mode: 'list' | 'atlas' | 'checklist' | 'timeline') =>
    router.replace(`/brief/${briefId}?view=${mode}`, { scroll: false });

  const [isClarityModalOpen, setIsClarityModalOpen] = useState(false);
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);
  const [isLocking, setIsLocking] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const filteredItems = useMemo(() => {
    if (!brief) return [];
    return brief.items.filter((item) => {
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;
      if (selectedTier !== 'ALL' && item.tier !== selectedTier) return false;
      return true;
    });
  }, [brief, selectedCategory, selectedTier]);

  const readiness = useMemo(
    () => (brief ? summarizeReadiness(brief.items) : null),
    [brief]
  );

  const atlasGraph = useMemo(() => (brief ? briefToAtlas(brief) : null), [brief]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[380px_1fr]">
          <div className="skeleton-shimmer h-96 rounded-[12px]" />
          <div className="space-y-4">
            <div className="skeleton-shimmer h-36 rounded-[12px]" />
            <div className="skeleton-shimmer h-48 rounded-[12px]" />
            <div className="skeleton-shimmer h-48 rounded-[12px]" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !brief || !readiness) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Card className="p-8">
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            {isNotFound ? 'Brief Not Found' : 'Unable to Load Brief'}
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            {isNotFound
              ? 'This audit brief may have been deleted or the URL is invalid.'
              : error instanceof Error
              ? error.message
              : 'Something went wrong while fetching this brief.'}
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/new"
              className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-[var(--brand)] px-4 text-sm font-medium text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
            >
              <ArrowLeft className="h-4 w-4" />
              Start a New Audit
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const handleAtlasSelect = (node: AtlasNode | null) => {
    if (node?.offset && node.tier && node.tier !== 'MISSING') handleHoverStart(node.offset, node.tier);
    else handleHoverEnd();
  };

  const handleEditSave = async (itemId: string, newValue: string) => {
    try {
      const updated = await apiClient.patchBrief(
        brief.id,
        { itemEdit: { itemId, value: newValue } },
        brief
      );
      await mutate(updated, { revalidate: false });
      showToast('Requirement updated with [Manual Edit] provenance.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save edit.', 'error');
    }
  };

  // Throws on failure so the interview can keep the typed answer and offer a retry.
  // Saves as a Freelancer Draft (PROPOSED) so freelancer assumptions are never falsely marked client-confirmed.
  const handleInterviewSave = async (itemId: string, value: string) => {
    const updated = await apiClient.patchBrief(
      brief.id,
      { itemEdit: { itemId, value, asAssumption: true } },
      brief
    );
    await mutate(updated, { revalidate: false });
    handleFocusItem(itemId);

    // Ask backend for contextual follow-up questions if any detail still needs grounding
    try {
      const followUp = await apiClient.requestFollowUps(brief.id, itemId, value);
      if (followUp.addedCount > 0) {
        await mutate({ ...updated, questions: followUp.questions }, { revalidate: false });
        showToast(
          'Saved as Freelancer Draft. 1 contextual follow-up question added.',
          'success'
        );
        return;
      }
    } catch {
      // Non-fatal: primary answer is already persisted
    }
    showToast('Saved as Freelancer Draft (pending client sign-off).', 'success');
  };

  const handleLeaveUndecided = async (itemId: string) => {
    const updated = await apiClient.patchBrief(
      brief.id,
      { itemEdit: { itemId, value: '', leaveUndecided: true } },
      brief
    );
    await mutate(updated, { revalidate: false });
    showToast('Marked undecided and kept open in history.', 'info');
  };

  const handleFocusItem = (itemId: string) =>
    setFocusRequest((prev) => ({ nodeId: `req:${itemId}`, nonce: (prev?.nonce ?? 0) + 1 }));

  const handleCopyQuestion = async (question: ClientQuestion) => {
    const ok = await copyToClipboard(formatQuestionsForCopy([question], brief.title));
    showToast(ok ? 'Question copied to clipboard.' : 'Failed to copy to clipboard.', ok ? 'success' : 'error');
  };

  const handleChecklistToggle = async (id: string) => {
    const nextChecklist = brief.checklist.map((item) =>
      item.id === id ? { ...item, completed: !item.completed } : item
    );
    await mutate({ ...brief, checklist: nextChecklist }, { revalidate: false });
    try {
      const updated = await apiClient.patchBrief(brief.id, { checklist: nextChecklist });
      await mutate(updated, { revalidate: false });
    } catch {
      await mutate();
      showToast('Could not update checklist item.', 'error');
    }
  };

  const handleChecklistAdd = async (text: string) => {
    const nextChecklist = [
      ...brief.checklist,
      {
        id: `chk_${Date.now()}`,
        text,
        isConfirmed: true,
        completed: false,
      },
    ];
    await mutate({ ...brief, checklist: nextChecklist }, { revalidate: false });
    try {
      const updated = await apiClient.patchBrief(brief.id, { checklist: nextChecklist });
      await mutate(updated, { revalidate: false });
      showToast('Deliverable added to checklist.', 'success');
    } catch {
      await mutate();
      showToast('Could not add checklist item.', 'error');
    }
  };

  const handleEditQuestion = async (id: string, text: string) => {
    const nextQuestions = brief.questions.map((q) =>
      q.id === id ? { ...q, question: text } : q
    );
    await mutate({ ...brief, questions: nextQuestions }, { revalidate: false });
    try {
      const updated = await apiClient.patchBrief(brief.id, { questions: nextQuestions });
      await mutate(updated, { revalidate: false });
      showToast('Question updated.', 'success');
    } catch {
      await mutate();
      showToast('Could not save question edit.', 'error');
    }
  };

  const handleCopyAllQuestions = async () => {
    const ok = await copyToClipboard(formatQuestionsForCopy(brief.questions, brief.title));
    showToast(
      ok ? 'Prioritized questions copied to clipboard.' : 'Failed to copy to clipboard.',
      ok ? 'success' : 'error'
    );
  };

  const handleCopyBriefMarkdown = async () => {
    const ok = await copyToClipboard(formatBriefMarkdown(brief));
    showToast(
      ok ? 'Fact-only brief copied as Markdown.' : 'Failed to copy to clipboard.',
      ok ? 'success' : 'error'
    );
  };

  const handleGenerateClarityLink = async () => {
    setIsGeneratingLink(true);
    try {
      const link = await apiClient.generateClarityLink(brief.id);
      await mutate({ ...brief, activeClarityLink: link }, { revalidate: false });
      showToast('7-day Clarity Link generated. Live sync enabled.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not generate link.', 'error');
    } finally {
      setIsGeneratingLink(false);
    }
  };

  const handleLockBaseline = async () => {
    setIsLocking(true);
    try {
      const locked = await apiClient.lockBrief(brief.id);
      await mutate(locked, { revalidate: false });
      setIsLockDialogOpen(false);
      showToast('Baseline locked. Scope Creep Guard is ready.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to lock baseline.', 'error');
    } finally {
      setIsLocking(false);
    }
  };

  const handleDeleteBrief = async () => {
    setIsDeleting(true);
    try {
      await apiClient.deleteBrief(brief.id);
      showToast('Brief permanently deleted.', 'info');
      router.push('/new');
    } catch (err) {
      setIsDeleting(false);
      showToast(err instanceof Error ? err.message : 'Failed to delete brief.', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <JourneyRail brief={brief} />

      {/* Workspace Top Bar */}
      <div className="mb-6 flex flex-col gap-4 border-b border-[var(--border)] pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/new"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              New Audit
            </Link>
            <span className="text-[var(--border)]">/</span>
            <SavedIndicator briefId={brief.id} />
            {isPolling ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--brand)]">
                <Radio className="h-3 w-3 animate-pulse" aria-hidden="true" />
                Live Clarity Sync (5s)
              </span>
            ) : null}
          </div>
          <h1 className="mt-1.5 line-clamp-2 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {brief.title}
          </h1>
          <BriefStatusStrip brief={brief} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!brief.isLocked ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Link2 className="h-3.5 w-3.5" />}
              onClick={() => setIsClarityModalOpen(true)}
            >
              {brief.activeClarityLink ? 'View Clarity Link' : 'Generate Clarity Link'}
            </Button>
          ) : null}

          {!brief.isLocked ? (
            <Button
              variant="secondary"
              size="sm"
              isLoading={isLocking}
              leftIcon={<Lock className="h-3.5 w-3.5" />}
              onClick={() => setIsLockDialogOpen(true)}
            >
              Lock Baseline
            </Button>
          ) : null}

          <Link
            href={`/brief/${brief.id}/guard`}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            Scope Creep Guard
          </Link>

          <Button
            variant="ghost"
            size="sm"
            className="hidden xl:inline-flex"
            aria-pressed={isInspectorOpen}
            leftIcon={
              isInspectorOpen ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )
            }
            onClick={() => setIsInspectorOpen((v) => !v)}
          >
            {isInspectorOpen ? 'Hide Inspector' : 'Show Inspector'}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            isLoading={isDeleting}
            aria-label="Delete brief"
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            onClick={() => void handleDeleteBrief()}
          >
            Delete
          </Button>
        </div>
      </div>

      {/* Mobile Sticky Tab Switcher (< 1024px) */}
      <div className="sticky top-14 z-20 -mx-4 mb-5 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg-app)_95%,transparent)] px-4 py-2 backdrop-blur-sm lg:hidden">
        <div className="grid grid-cols-3 gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] p-1">
          {(
            [
              { id: 'source', label: 'Original Request' },
              { id: 'audit', label: 'Audit & Brief' },
              { id: 'questions', label: `Questions (${brief.questions.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileTab(tab.id)}
              className={`rounded-[8px] px-2 py-1.5 text-xs font-semibold transition-colors ${
                mobileTab === tab.id
                  ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Neat 3-Pane Workspace Flow (Left Source/Briefs · Center Stage · Collapsible Right Inspector) */}
      <div
        className={`grid grid-cols-1 gap-6 lg:grid-cols-[290px_minmax(0,1fr)] ${
          isInspectorOpen ? 'xl:grid-cols-[270px_minmax(0,1fr)_330px]' : 'xl:grid-cols-[270px_minmax(0,1fr)]'
        }`}
      >
        {/* Left Pane: Original Request + Quick Brief Switcher */}
        <aside
          className={`${
            mobileTab === 'source' ? 'block' : 'hidden'
          } flex flex-col gap-3 lg:block lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto`}
        >
          <div
            role="tablist"
            aria-label="Left panel"
            className="grid grid-cols-2 gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === 'source'}
              onClick={() => setLeftTab('source')}
              className={`rounded-[7px] px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                leftTab === 'source'
                  ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              Source
              {activeHighlight && leftTab !== 'source' ? (
                <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[var(--amber)]" aria-hidden="true" />
              ) : null}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === 'briefs'}
              onClick={() => setLeftTab('briefs')}
              className={`rounded-[7px] px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                leftTab === 'briefs'
                  ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              All Briefs ({recentBriefs.length || 1})
            </button>
          </div>

          {leftTab === 'source' ? (
            <SourceMessagePane
              rawMessage={brief.rawMessage}
              detectedLanguage={brief.detectedLanguage}
              activeOffset={activeHighlight?.offset ?? null}
              activeTier={activeHighlight?.tier ?? 'CONFIRMED'}
            />
          ) : (
            <Card className="p-3">
              <div className="space-y-1.5">
                {recentBriefs.length === 0 ? (
                  <p className="px-2 py-3 text-xs text-[var(--text-muted)]">
                    Your current brief is active. Create another audit to switch between projects.
                  </p>
                ) : (
                  recentBriefs.map((item) => {
                    const isCurrent = item.id === brief.id;
                    const itemReadiness = summarizeReadiness(item.items);
                    return (
                      <Link
                        key={item.id}
                        href={`/brief/${item.id}`}
                        className={`block rounded-[10px] border px-3 py-2.5 transition-colors ${
                          isCurrent
                            ? 'border-[var(--brand)] bg-[var(--brand-soft)]'
                            : 'border-transparent hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {item.title}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                          {item.isLocked
                            ? 'Locked'
                            : `${itemReadiness.unclearCount + itemReadiness.missingCount} open`}{' '}
                          · {itemReadiness.confirmedCount} confirmed
                        </p>
                      </Link>
                    );
                  })
                )}
              </div>
              <Link
                href="/new"
                className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[8px] bg-[var(--brand)] text-xs font-semibold text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New Audit
              </Link>
            </Card>
          )}
        </aside>

        {/* Center Stage: Clean Tabbed Workspace (Audit · 3D Atlas · Checklist · Timeline) */}
        <div className={mobileTab === 'audit' ? 'space-y-5' : 'hidden lg:block lg:space-y-5'}>
          <ScopeReadinessMeter
            confirmedCount={readiness.confirmedCount}
            unclearCount={readiness.unclearCount}
            missingCount={readiness.missingCount}
            isLocked={brief.isLocked}
          />

          <div
            role="group"
            aria-label="Audit view"
            className="inline-flex flex-wrap rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] p-1"
          >
            {(
              [
                { id: 'list', label: `Audit & Brief (${brief.items.length})` },
                { id: 'atlas', label: '3D Scope Atlas' },
                { id: 'checklist', label: `Checklist & History (${brief.checklist.length})` },
                { id: 'timeline', label: 'Timeline' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                aria-pressed={view === mode.id}
                onClick={() => setView(mode.id)}
                className={`min-h-[38px] rounded-[8px] px-3.5 text-xs font-semibold transition-colors sm:min-h-8 ${
                  view === mode.id
                    ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {view === 'atlas' ? <UnderstandingNote brief={brief} /> : null}

          {view === 'atlas' && atlasGraph ? (
            <AtlasViewer
              graph={atlasGraph}
              variant="workspace"
              onSelectNode={handleAtlasSelect}
              focusRequest={focusRequest}
            />
          ) : view === 'timeline' && atlasGraph ? (
            <div className="h-[540px] overflow-hidden rounded-[12px] border border-[var(--ink-border)]">
              <AtlasTimelineView
                graph={atlasGraph}
                selectedId={focusRequest?.nodeId ?? null}
                onSelect={(id) => {
                  const node = atlasGraph.nodes.find((n) => n.id === id) ?? null;
                  handleAtlasSelect(node);
                }}
              />
            </div>
          ) : view === 'checklist' ? (
            <div id="brief" className="scroll-mt-24 space-y-5">
              <DeliverablesChecklist
                items={brief.checklist}
                onToggle={(id) => void handleChecklistToggle(id)}
                onAdd={(text) => void handleChecklistAdd(text)}
                onCopyBriefMarkdown={() => void handleCopyBriefMarkdown()}
              />
              <HistoryPanel brief={brief} />
            </div>
          ) : (
            <section className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Verified Requirements ({filteredItems.length})
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {TIERS.map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setSelectedTier(tier)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                        selectedTier === tier
                          ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--on-brand)]'
                          : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      {tier === 'ALL' ? 'All Tiers' : tier}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                      selectedCategory === category
                        ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                        : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {category === 'ALL' ? 'All Categories' : category}
                  </button>
                ))}
              </div>

              {filteredItems.length === 0 ? (
                <Card>
                  <p className="text-sm text-[var(--text-secondary)]">
                    No audit items match the selected category and tier filters.
                  </p>
                </Card>
              ) : (
                <div className="space-y-3">
                  {filteredItems.map((item) => (
                    <AuditItemCard
                      key={item.id}
                      item={item}
                      isEditable={!brief.isLocked}
                      onHoverStart={handleHoverStart}
                      onHoverEnd={handleHoverEnd}
                      onEditSave={handleEditSave}
                    />
                  ))}
                </div>
              )}

              <UnsettledDecisionsPanel
                vagueTerms={brief.vagueTerms}
                decisions={brief.unsettledDecisions}
              />
            </section>
          )}
        </div>

        {/* Right Drawer: Collapsible Clarification Interview + Clarity Link & Lock Action */}
        <aside
          className={`${
            mobileTab === 'questions' ? 'block' : 'hidden'
          } space-y-4 lg:col-span-2 lg:block xl:col-span-1 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:self-start xl:overflow-y-auto ${
            isInspectorOpen ? 'xl:block' : 'xl:hidden'
          }`}
        >
          <ClarificationInterview
            questions={brief.questions}
            items={brief.items}
            isLocked={brief.isLocked}
            languageCode={getBcp47(brief.detectedLanguage)}
            onSave={handleInterviewSave}
            onLeaveUndecided={handleLeaveUndecided}
            onFocusItem={handleFocusItem}
            onHighlightEvidence={(item) => {
              if (item?.verifiedOffset && item.tier !== 'MISSING') {
                handleHoverStart(item.verifiedOffset, item.tier);
              } else {
                handleHoverEnd();
              }
            }}
            onAskClient={() => setIsClarityModalOpen(true)}
            onCopyQuestion={(q) => void handleCopyQuestion(q)}
          />

          {/* Compact Clarity Link & Receipt Action Card */}
          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                Client Approval
              </p>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                EN · தமிழ் · हिन्दी
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {brief.isLocked
                ? 'Baseline is locked. Use Scope Creep Guard to compare any new client message.'
                : 'Send a no-login Clarity Link for client sign-off, or lock the baseline directly.'}
            </p>
            <div className="mt-3 flex flex-col gap-2">
              {!brief.isLocked ? (
                <>
                  <Button
                    variant="primary"
                    size="sm"
                    className="w-full"
                    leftIcon={<Link2 className="h-3.5 w-3.5" />}
                    onClick={() => setIsClarityModalOpen(true)}
                  >
                    {brief.activeClarityLink ? 'Open Clarity Link' : 'Generate Clarity Link'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    isLoading={isLocking}
                    leftIcon={<Lock className="h-3.5 w-3.5" />}
                    onClick={() => setIsLockDialogOpen(true)}
                  >
                    Confirm &amp; Lock Baseline
                  </Button>
                </>
              ) : (
                <Link
                  href={`/brief/${brief.id}/guard`}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[8px] bg-[var(--brand)] text-xs font-semibold text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
                >
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  Open Scope Creep Guard
                </Link>
              )}
            </div>
          </Card>

          {/* Collapsible Full Question Manager (avoids visual duplication) */}
          {brief.questions.length > 0 ? (
            <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)]">
              <button
                type="button"
                onClick={() => setShowAllQuestions((v) => !v)}
                aria-expanded={showAllQuestions}
                className="flex w-full items-center justify-between px-4 py-3 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <span>Edit &amp; Copy All Questions ({brief.questions.length})</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${showAllQuestions ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {showAllQuestions ? (
                <div className="border-t border-[var(--border)] p-3">
                  <PrioritizedQuestionsList
                    questions={brief.questions}
                    onEditQuestion={(id, text) => void handleEditQuestion(id, text)}
                    onCopyAll={() => void handleCopyAllQuestions()}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
        </aside>
      </div>

      <LockBaselineDialog
        isOpen={isLockDialogOpen}
        isLocking={isLocking}
        hasActiveLink={brief.activeClarityLink?.status === 'ACTIVE'}
        onClose={() => setIsLockDialogOpen(false)}
        onConfirm={() => void handleLockBaseline()}
      />

      <ClarityLinkModal
        isOpen={isClarityModalOpen}
        onClose={() => setIsClarityModalOpen(false)}
        clarityLink={brief.activeClarityLink}
        openQuestionsCount={brief.questions.length}
        onGenerate={handleGenerateClarityLink}
        isGenerating={isGeneratingLink}
      />
    </div>
  );
}
