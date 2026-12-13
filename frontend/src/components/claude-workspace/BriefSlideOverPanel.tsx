'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  GripVertical,
  History,
  Link2,
  Loader2,
  Lock,
  MessageSquare,
  MessageSquareWarning,
  Pencil,
  X,
} from 'lucide-react';
import { LazyAtlas } from '@/components/atlas/LazyAtlas';
import { ActionPopover } from '@/components/ui/ActionPopover';
import { workspaceProjectToBriefDetail } from '@/lib/apiClient';
import { briefToAtlas } from '@/lib/atlas/briefToAtlas';
import { computeWorkspaceMetrics } from '@/lib/workspaceMetrics';
import type {
  AcceptanceCriterion,
  ActiveClarityLink,
  ClientQuestion,
  ExplicitExclusion,
  ProjectType,
  WorkspaceProject,
} from '@/types/brief';
import { BriefDocxView } from './BriefDocxView';
import { ClarifyEditorTab } from './ClarifyEditorTab';
import { CollaboratorsPopover } from './CollaboratorsPopover';
import { deriveActiveBeaconId, GuidanceBeacon } from './GuidanceBeacon';
import { VersionDiffDrawer } from './VersionDiffDrawer';

export type SlideOverTab = 'brief' | 'clarify' | 'atlas';

const PROJECT_TYPE_LABELS: { value: ProjectType; label: string }[] = [
  { value: 'GENERAL', label: 'General Website' },
  { value: 'PORTFOLIO_BROCHURE', label: 'Portfolio / Brochure' },
  { value: 'ECOMMERCE', label: 'E-Commerce Store' },
  { value: 'BOOKING_SERVICE', label: 'Booking / Service' },
  { value: 'SAAS_WEB_APP', label: 'SaaS / Web App' },
  { value: 'CONTENT_CMS', label: 'Content / CMS' },
];

const MIN_WIDTH_PX = 340;
const SNAP_CLOSE_THRESHOLD_PX = 200;
const DEFAULT_WIDTH_PX = 540;
const WIDE_HEADER_THRESHOLD_PX = 740;
const ULTRA_COMPACT_THRESHOLD_PX = 440;
const WIDTH_STORAGE_KEY = 'briefready_slide_panel_width';

function clampPanelWidthForViewport(desired: number, viewportWidth: number): number {
  const maxForThreePane = Math.max(MIN_WIDTH_PX, Math.round(viewportWidth * 0.72));
  return Math.max(MIN_WIDTH_PX, Math.min(maxForThreePane, desired));
}

export interface BriefSlideOverPanelProps {
  project: WorkspaceProject;
  isOpen: boolean;
  isUpdating?: boolean;
  activeTab: SlideOverTab;
  onTabChange: (tab: SlideOverTab) => void;
  onOpen: () => void;
  onClose: () => void;
  changedIds: Set<string>;
  isDownloadingDocx: boolean;
  isPublishingClarity: boolean;
  onDownloadDocx: () => Promise<void>;
  onOpenLockDialog: () => void;
  onSaveItemEdit: (
    itemId: string,
    newValue: string,
    confirmationState?: 'CLIENT_CONFIRMED' | 'FREELANCER_ASSUMPTION'
  ) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onAddExclusion: (text: string, origin?: ExplicitExclusion['origin']) => Promise<void>;
  onRemoveExclusion: (id: string) => Promise<void>;
  onSaveAcceptance: (criterion: AcceptanceCriterion) => Promise<void>;
  onPublishClarity: (
    questions: ClientQuestion[]
  ) => Promise<(ActiveClarityLink & { whatsAppInviteText?: string }) | null>;
  onChangeProjectType: (projectType: ProjectType) => Promise<void>;
  onVersionRestored?: (project: WorkspaceProject) => void | Promise<void>;
  currentUserId?: string | null;
  collaboratorsRevision?: number;
  onOpenAuthModal?: () => void;
}

export function BriefSlideOverPanel({
  project,
  isOpen,
  isUpdating = false,
  activeTab,
  onTabChange,
  onOpen,
  onClose,
  changedIds,
  isDownloadingDocx,
  isPublishingClarity,
  onDownloadDocx,
  onOpenLockDialog,
  onSaveItemEdit,
  onDeleteItem,
  onAddExclusion,
  onRemoveExclusion,
  onPublishClarity,
  onChangeProjectType,
  onVersionRestored,
  currentUserId,
  collaboratorsRevision = 0,
  onOpenAuthModal,
}: BriefSlideOverPanelProps) {
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [panelWidthPx, setPanelWidthPx] = useState<number>(DEFAULT_WIDTH_PX);
  const [measuredWidthPx, setMeasuredWidthPx] = useState<number>(DEFAULT_WIDTH_PX);
  const [isDragging, setIsDragging] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);
  const [isEditing, setIsEditing] = useState(true);
  const [showMetaPopover, setShowMetaPopover] = useState(false);
  const [copiedClarityUrl, setCopiedClarityUrl] = useState(false);
  const [inlinePublishError, setInlinePublishError] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{ startX: number; startWidth: number; opening: boolean } | null>(null);

  useEffect(() => {
    const updateViewport = () => {
      const w = window.innerWidth;
      setIsDesktop(w >= 1024);
      setPanelWidthPx((prev) => clampPanelWidthForViewport(prev, w));
    };
    updateViewport();
    try {
      const saved = Number(window.localStorage.getItem(WIDTH_STORAGE_KEY));
      if (!Number.isNaN(saved) && saved >= MIN_WIDTH_PX) {
        setPanelWidthPx(clampPanelWidthForViewport(saved, window.innerWidth));
      }
    } catch {
      // ignore localStorage restrictions
    }
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    const el = panelRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect?.width;
      if (typeof width === 'number' && width > 0) {
        setMeasuredWidthPx(Math.round(width));
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [isOpen]);

  useEffect(() => {
    if (!showMetaPopover) return;
    const onPointerDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowMetaPopover(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [showMetaPopover]);

  const startDrag = (e: React.PointerEvent, opening: boolean) => {
    if (e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStateRef.current = {
      startX: e.clientX,
      startWidth: opening ? 0 : panelWidthPx,
      opening,
    };
  };

  const moveDrag = (e: React.PointerEvent) => {
    const state = dragStateRef.current;
    if (!state) return;
    const deltaLeft = state.startX - e.clientX;
    if (state.opening) {
      if (deltaLeft > 40) {
        onOpen();
        setPanelWidthPx(
          clampPanelWidthForViewport(Math.max(DEFAULT_WIDTH_PX, deltaLeft), window.innerWidth)
        );
      }
      return;
    }
    const maxWidth = clampPanelWidthForViewport(1000, window.innerWidth);
    const nextWidth = Math.max(0, Math.min(maxWidth, state.startWidth + deltaLeft));
    setPanelWidthPx(nextWidth);
  };

  const endDrag = (e: React.PointerEvent) => {
    const state = dragStateRef.current;
    if (!state) return;
    dragStateRef.current = null;
    setIsDragging(false);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (state.opening) {
      onOpen();
      setPanelWidthPx(clampPanelWidthForViewport(DEFAULT_WIDTH_PX, window.innerWidth));
      return;
    }

    if (panelWidthPx < SNAP_CLOSE_THRESHOLD_PX) {
      onClose();
      setPanelWidthPx(clampPanelWidthForViewport(DEFAULT_WIDTH_PX, window.innerWidth));
    } else {
      const clamped = clampPanelWidthForViewport(Math.max(MIN_WIDTH_PX, panelWidthPx), window.innerWidth);
      setPanelWidthPx(clamped);
      try {
        window.localStorage.setItem(WIDTH_STORAGE_KEY, String(clamped));
      } catch {
        // ignore
      }
    }
  };

  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);
  const hasBriefItems = project.briefData.items.length > 0;
  const metrics = computeWorkspaceMetrics(project);
  const openCount = metrics.unclearItems + metrics.missingItems || metrics.openQuestionsCount;
  const activeBeacon = deriveActiveBeaconId(project);
  const atlasGraph = useMemo(
    () => briefToAtlas(workspaceProjectToBriefDetail(project)),
    [project]
  );

  const handleAskBriefReady = () => {
    const el = document.querySelector<HTMLTextAreaElement>('textarea[data-chat-composer="true"]');
    if (el) {
      el.focus();
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const activeClarityLink =
    project.activeClarityLink && project.activeClarityLink.status === 'ACTIVE'
      ? project.activeClarityLink
      : null;

  const handleQuickPublishClarity = async () => {
    setInlinePublishError(null);
    const baseQuestions: ClientQuestion[] =
      project.briefData.questions.length > 0
        ? project.briefData.questions
        : project.briefData.items
            .filter((item) => item.tier !== 'CONFIRMED')
            .slice(0, 6)
            .map((item, idx) => ({
              id: `q_auto_${idx + 1}`,
              itemId: item.id,
              priority: 'HIGH' as const,
              question: `Please confirm details for: ${item.label}`,
              quotedContext: item.verbatimQuote ?? null,
              inputType: 'text' as const,
              options: undefined,
              whyItMatters: 'Required to confirm scope without guessing.',
            }));

    if (baseQuestions.length === 0) {
      setInlinePublishError('No open questions available to publish yet.');
      return;
    }
    try {
      const link = await onPublishClarity(baseQuestions);
      if (!link) {
        setInlinePublishError('Could not publish Clarity Link. Try reviewing questions in the Questions tab.');
      }
    } catch (err) {
      setInlinePublishError(err instanceof Error ? err.message : 'Could not publish Clarity Link.');
    }
  };

  const handleCopyQuickClarityUrl = async () => {
    if (!activeClarityLink) return;
    const fullUrl =
      /^https?:\/\//i.test(activeClarityLink.url) || typeof window === 'undefined'
        ? activeClarityLink.url
        : `${window.location.origin}${activeClarityLink.url}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedClarityUrl(true);
      setTimeout(() => setCopiedClarityUrl(false), 1800);
    } catch {
      // ignore clipboard errors in restricted environments
    }
  };

  return (
    <>
      {!isOpen ? (
        <div
          role="button"
          tabIndex={0}
          aria-label="Press and drag left or click to open Live Brief"
          title="Click or drag left to open Brief"
          onPointerDown={(e) => startDrag(e, true)}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onOpen();
          }}
          className="fixed right-0 top-1/2 z-20 flex -translate-y-1/2 cursor-grab touch-none select-none flex-col items-center gap-1 rounded-l-[10px] border border-r-0 border-[var(--border)] bg-[var(--bg-surface)] px-1.5 py-3 text-[var(--text-muted)] shadow-subtle transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" aria-hidden="true" />
          <span className="font-mono text-[9px] font-bold tracking-wider [writing-mode:vertical-rl]">
            BRIEF
          </span>
        </div>
      ) : null}

      <section
        ref={panelRef}
        id="brief-artifact-panel"
        aria-label="Live Brief Artifact Panel"
        aria-hidden={!isOpen}
        style={
          isDesktop
            ? {
                width: isOpen ? `${panelWidthPx}px` : '0px',
                minWidth: isOpen ? `${Math.min(MIN_WIDTH_PX, panelWidthPx)}px` : '0px',
              }
            : undefined
        }
        className={`fixed inset-y-[56px] right-0 z-20 flex min-h-0 shrink-0 flex-col bg-[var(--bg-canvas)] sm:inset-y-[64px] lg:static lg:inset-auto ${
          isDragging ? 'select-none transition-none' : 'transition-all duration-300 ease-in-out'
        } ${
          isOpen
            ? 'w-full translate-x-0 border-l border-[var(--border)] opacity-100'
            : 'pointer-events-none w-0 min-w-0 translate-x-full overflow-hidden border-l-0 opacity-0'
        }`}
      >
        {/* Left-edge drag resizer */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Hold and drag left or right to move Brief panel"
          title="Hold & drag left or right"
          onPointerDown={(e) => startDrag(e, false)}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="group absolute inset-y-0 left-0 z-30 hidden w-3 -translate-x-1/2 cursor-col-resize touch-none items-center justify-center lg:flex"
        >
          <span
            className={`flex h-12 w-2 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-surface)] transition-colors ${
              isDragging
                ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--on-brand)]'
                : 'text-[var(--text-muted)] group-hover:border-[var(--brand)] group-hover:text-[var(--brand)]'
            }`}
          >
            <GripVertical className="h-3 w-3" aria-hidden="true" />
          </span>
        </div>

        {/* Responsive Panel-Width-Aware Header (Never overlaps or wraps at 340px..72vw) */}
        {(() => {
          const effectiveWidth = measuredWidthPx > 0 ? measuredWidthPx : panelWidthPx;
          const isWideHeader = effectiveWidth >= WIDE_HEADER_THRESHOLD_PX;
          const isUltraCompact = effectiveWidth < ULTRA_COMPACT_THRESHOLD_PX;

          const tabPad = isUltraCompact ? 'px-1.5 py-1' : 'px-2 py-1';
          const rawQCount = metrics.openQuestionsCount;
          const openItemsCount = project.briefData.items.filter((i) => i.tier !== 'CONFIRMED').length;
          const cappedQuestionLabel =
            effectiveWidth < 360 && rawQCount > 9
              ? 'Questions (9+)'
              : isUltraCompact && rawQCount > 99
                ? 'Questions (99+)'
                : metrics.questionTabLabel;
          const tabList = (
            <nav
              role="tablist"
              aria-label="Document views"
              className={`flex min-w-0 items-center ${isUltraCompact ? 'gap-0.5' : 'gap-1'}`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'brief'}
                onClick={() => onTabChange('brief')}
                className={`shrink-0 whitespace-nowrap rounded-md ${tabPad} font-sans text-xs font-medium transition-colors ${
                  activeTab === 'brief'
                    ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Brief
              </button>
              <div className="relative inline-flex shrink-0">
                <ActionPopover
                  title="Open Gaps & Clarity Editor"
                  description="Ambiguous details BriefReady refused to guess."
                  hint="Turn these into a zero-login client link."
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'clarify'}
                    onClick={() => onTabChange('clarify')}
                    className={`shrink-0 whitespace-nowrap rounded-md ${tabPad} font-sans text-xs font-medium tabular-nums transition-colors ${
                      activeTab === 'clarify'
                        ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {cappedQuestionLabel}
                  </button>
                </ActionPopover>
                <GuidanceBeacon
                  id="review_questions"
                  activeBeacon={activeBeacon}
                  title={`BriefReady held back ${openItemsCount} vague ${openItemsCount === 1 ? 'detail' : 'details'}.`}
                  description="Open Questions to publish a zero-login Clarity Link for your client."
                  primaryActionLabel="Open Questions"
                  onPrimaryAction={() => onTabChange('clarify')}
                />
              </div>
              {hasBriefItems ? (
                <ActionPopover
                  title="3D Scope Map"
                  description="Interactive graph of confirmed requirements, open gaps, and citations."
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'atlas'}
                    onClick={() => onTabChange('atlas')}
                    className={`shrink-0 whitespace-nowrap rounded-md ${tabPad} font-sans text-xs font-medium transition-colors ${
                      activeTab === 'atlas'
                        ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Scope Atlas
                  </button>
                </ActionPopover>
              ) : null}
            </nav>
          );

          const readinessPopover = (
            <div ref={popoverRef} className="relative shrink-0">
              <ActionPopover
                title="Scope Readiness"
                description="Shows how much of this brief is backed by quotes vs. still vague."
                hint="Click to view missing areas & date conflicts."
              >
                <button
                  type="button"
                  onClick={() => setShowMetaPopover((v) => !v)}
                  aria-expanded={showMetaPopover}
                  className={`inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-subtle)]/80 ${
                    isUltraCompact ? 'px-1.5 text-[10px]' : 'px-2 text-[10.5px]'
                  } py-0.5 font-mono font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]`}
                >
                  <span>{metrics.scopeReadiness}%{isUltraCompact ? '' : ' ready'}</span>
                  <ChevronDown className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
                </button>
              </ActionPopover>

              {showMetaPopover ? (
                <div
                  className={`absolute top-8 z-50 w-64 max-w-[calc(100vw-24px)] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3 shadow-lg ${
                    isWideHeader ? 'left-0' : 'right-0'
                  }`}
                >
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <p className="font-sans text-[11px] font-medium text-[var(--text-muted)]">
                        Scope Readiness
                      </p>
                      <p className="mt-0.5 font-sans text-xs text-[var(--text-primary)]">
                        {metrics.clarificationProgressText} · {metrics.questionSummaryText}
                      </p>
                    </div>
                    <div className="border-t border-[var(--border)] pt-2">
                      <label
                        htmlFor="popover-project-type"
                        className="block font-sans text-[11px] font-medium text-[var(--text-muted)]"
                      >
                        Project Archetype
                      </label>
                      <select
                        id="popover-project-type"
                        disabled={isLocked}
                        value={project.briefData.projectType ?? 'GENERAL'}
                        onChange={(e) => void onChangeProjectType(e.target.value as ProjectType)}
                        className="mt-1 h-8 w-full rounded-md border border-[var(--border)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-none disabled:opacity-60"
                      >
                        {PROJECT_TYPE_LABELS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          );

          const editingToggle =
            activeTab === 'brief' && !isLocked && hasBriefItems ? (
              <ActionPopover
                title="Brief Edit Mode"
                description="Edit wording, add exclusions, or remove items inline."
                hint="Freezes once you lock the baseline."
              >
                <button
                  type="button"
                  aria-pressed={isEditing}
                  onClick={() => setIsEditing((v) => !v)}
                  className={`inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 font-sans text-xs font-medium transition-colors ${
                    isEditing
                      ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Pencil className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{isEditing ? 'Editing' : 'Reading'}</span>
                </button>
              </ActionPopover>
            ) : null;

          const utilityActions = (
            <>
              {hasBriefItems ? (
                <>
                  <ActionPopover
                    title="Zero-Login Client Sign-Off"
                    description="Publishes a 7-day link your client can answer in English, தமிழ், or हिन्दी."
                    hint="Signed answers sync back automatically."
                  >
                    <button
                      type="button"
                      onClick={() => onTabChange('clarify')}
                      title="Clarity Link"
                      className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 font-sans text-xs font-medium text-[var(--brand)] transition-colors hover:bg-[var(--brand-soft)]"
                    >
                      <Link2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{isUltraCompact ? 'Clarity' : 'Clarity Link'}</span>
                    </button>
                  </ActionPopover>

                  <ActionPopover
                    title="Team Collaborators"
                    description="Invite teammates to co-edit this brief and view shared chat history."
                  >
                    <div className="inline-flex shrink-0">
                      <CollaboratorsPopover
                        projectId={project.id}
                        currentUserId={currentUserId}
                        collaboratorsRevision={collaboratorsRevision}
                        onOpenAuthModal={onOpenAuthModal}
                        compact={isUltraCompact}
                      />
                    </div>
                  </ActionPopover>

                  <ActionPopover
                    title="Version History"
                    description="Inspect v1, v2… snapshots, compare visual diffs, or roll back drafts."
                  >
                    <button
                      type="button"
                      onClick={() => setIsHistoryOpen(true)}
                      aria-label="Open version history"
                      title="Version history & visual diff"
                      className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 font-sans text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--brand)]"
                    >
                      <History className="h-3 w-3 shrink-0" aria-hidden="true" />
                      {!isUltraCompact ? <span>History</span> : null}
                    </button>
                  </ActionPopover>
                </>
              ) : null}
            </>
          );

          const closeButton = (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Live Brief panel"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          );

          if (isWideHeader) {
            return (
              <div className="flex min-h-[44px] shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg-canvas)] px-4">
                <div className="flex min-w-0 items-center gap-2">
                  {tabList}
                  {readinessPopover}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {editingToggle}
                  {utilityActions}
                  {closeButton}
                </div>
              </div>
            );
          }

          return (
            <div className="flex shrink-0 flex-col border-b border-[var(--border)] bg-[var(--bg-canvas)]">
              {/* Row 1: Navigation + Readiness + Close */}
              <div className={`flex min-h-[40px] items-center justify-between gap-1.5 ${isUltraCompact ? 'px-2.5' : 'px-3'}`}>
                {tabList}
                <div className="flex shrink-0 items-center gap-1">
                  {readinessPopover}
                  {closeButton}
                </div>
              </div>
              {/* Row 2: Actions Bar */}
              <div className={`flex min-h-[38px] items-center justify-between gap-2 border-t border-[var(--border)]/60 ${isUltraCompact ? 'px-2.5' : 'px-3'}`}>
                <div className="flex shrink-0 items-center gap-1.5">
                  {editingToggle}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {utilityActions}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Direct Publish Clarity Link Action Bar (above scrollable brief) */}
        {activeTab === 'brief' && !isLocked && hasBriefItems && (openCount > 0 || activeClarityLink) ? (
          <div className="shrink-0 border-b border-[var(--border)] bg-[var(--bg-surface)] px-4 py-2.5">
            {activeClarityLink ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--brand)]" aria-hidden="true" />
                  <span className="shrink-0 font-sans text-xs font-medium text-[var(--text-primary)]">
                    Clarity Link live
                  </span>
                  <span className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                    {activeClarityLink.url}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyQuickClarityUrl()}
                    className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--border)] bg-[var(--bg-canvas)] px-2.5 font-sans text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--brand)]"
                  >
                    {copiedClarityUrl ? (
                      <>
                        <Check className="h-3 w-3 text-[var(--brand)]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                  <a
                    href={activeClarityLink.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md bg-[var(--brand)] px-2.5 font-sans text-xs font-semibold text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)]"
                  >
                    <span>Preview as Client</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-sans text-xs font-medium text-[var(--text-secondary)]">
                  {openCount} open gap{openCount === 1 ? '' : 's'} need client input
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onTabChange('clarify')}
                    className="font-sans text-xs font-medium text-[var(--text-muted)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline"
                  >
                    Edit questions
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQuickPublishClarity()}
                    disabled={isPublishingClarity}
                    className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md bg-[var(--brand)] px-2.5 font-sans text-xs font-semibold text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-60"
                  >
                    {isPublishingClarity ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : (
                      <Link2 className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>{isPublishingClarity ? 'Publishing…' : 'Publish Clarity Link'}</span>
                  </button>
                </div>
              </div>
            )}
            {inlinePublishError ? (
              <p role="alert" className="mt-1.5 font-sans text-xs text-[var(--danger)]">
                {inlinePublishError}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Full-Bleed Scrollable Canvas + Floating Bottom Action Pill */}
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-20">
            {isUpdating ? (
              <div
                aria-label="Updating Live Brief"
                className="skeleton-shimmer h-0.5 w-full"
              />
            ) : null}
            <div className={isUpdating ? 'opacity-70 transition-opacity duration-200' : 'transition-opacity duration-200'}>
              {activeTab === 'brief' ? (
                !hasBriefItems ? (
                  <div className="mx-auto my-8 max-w-md rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg-surface)] p-6 text-center">
                    <p className="font-editorial text-lg font-medium text-[var(--text-primary)]">
                      Your Live Brief will build here
                    </p>
                    <p className="mt-2 font-sans text-xs leading-relaxed text-[var(--text-secondary)]">
                      Once you paste a client message, dictate, or fill the sample brief, BriefReady
                      will organize:
                    </p>
                    <ul className="mt-3 space-y-1.5 text-left font-sans text-xs text-[var(--text-secondary)]">
                      <li>• <strong className="font-medium text-[var(--text-primary)]">Confirmed Scope</strong> backed by verbatim client quotes</li>
                      <li>• <strong className="font-medium text-[var(--text-primary)]">Open Decisions</strong> held back from guessing</li>
                      <li>• <strong className="font-medium text-[var(--text-primary)]">Explicit Exclusions</strong> to defend your baseline</li>
                    </ul>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        handleAskBriefReady();
                      }}
                      className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3 font-sans text-xs font-semibold text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)]"
                    >
                      Back to Intake
                    </button>
                  </div>
                ) : (
                  <BriefDocxView
                    project={project}
                    changedIds={changedIds}
                    isEditing={isEditing}
                    onSaveItemEdit={(id, val) => onSaveItemEdit(id, val, 'CLIENT_CONFIRMED')}
                    onDeleteItem={onDeleteItem}
                    onAddExclusion={onAddExclusion}
                    onRemoveExclusion={onRemoveExclusion}
                  />
                )
              ) : activeTab === 'clarify' ? (
                <div className="p-4 sm:p-5">
                  <ClarifyEditorTab
                    project={project}
                    isPublishing={isPublishingClarity}
                    onPublishClarity={onPublishClarity}
                    onSaveDraftAnswer={(itemId, answer) =>
                      onSaveItemEdit(itemId, answer, 'FREELANCER_ASSUMPTION')
                    }
                  />
                </div>
              ) : project.briefData.items.length === 0 ? (
                <div className="m-5 flex min-h-[280px] flex-col items-center justify-center rounded-[14px] border border-dashed border-[var(--border)] bg-[var(--bg-surface)] p-6 text-center">
                  <Box className="h-7 w-7 text-[var(--brand)]" aria-hidden="true" />
                  <p className="mt-3 font-display text-sm font-semibold text-[var(--text-primary)]">
                    Scope Atlas populates after your first audit
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-[var(--text-secondary)]">
                    Paste a client request in the composer to generate interactive 3D requirement
                    clusters and evidence connectors.
                  </p>
                </div>
              ) : (
                <div className="p-4">
                  <LazyAtlas
                    eager
                    graph={atlasGraph}
                    variant="workspace"
                    badge={`Live Scope Atlas · v${project.version}`}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Floating Centered Pill Toolbar (Claude Docs Style — Brief tab only when open and items exist) */}
          {isOpen && activeTab === 'brief' && hasBriefItems && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-3">
            <div className="pointer-events-auto inline-flex flex-wrap items-center justify-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]/92 px-2 py-1.5 shadow-lg backdrop-blur-md">
              <ActionPopover
                title="Export Word Baseline"
                description="Downloads a formatted .docx brief with quotes, receipts, and Change Orders."
              >
                <button
                  type="button"
                  disabled={isDownloadingDocx}
                  onClick={() => void onDownloadDocx()}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 font-sans text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                  <span>Download .docx</span>
                </button>
              </ActionPopover>

              <span className="h-4 w-px bg-[var(--border)]" aria-hidden="true" />

              <div className="relative inline-flex">
                <ActionPopover
                  title="Freeze & Activate Scope Guard"
                  description="Locks agreed scope and turns chat into Scope Creep Guard."
                  hint="New client asks get checked against locked proof."
                >
                  <button
                    type="button"
                    disabled={isLocked || project.briefData.items.length === 0}
                    onClick={onOpenLockDialog}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 font-sans text-xs font-medium transition-colors disabled:opacity-45 ${
                      isLocked
                        ? 'text-[var(--brand)]'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isLocked ? 'Locked' : 'Lock Baseline'}</span>
                  </button>
                </ActionPopover>
                <GuidanceBeacon
                  id="lock_baseline"
                  activeBeacon={activeBeacon}
                  title="Ready to freeze this scope?"
                  description="Locking snapshots the brief and activates Scope Creep Guard in chat."
                />
              </div>

              <span className="h-4 w-px bg-[var(--border)]" aria-hidden="true" />

              <button
                type="button"
                onClick={() => onTabChange('clarify')}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 font-sans text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
              >
                <MessageSquareWarning className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                <span>{metrics.questionTabLabel}</span>
              </button>

              <span className="hidden h-4 w-px bg-[var(--border)] sm:inline-block" aria-hidden="true" />

              <button
                type="button"
                onClick={handleAskBriefReady}
                className="hidden h-7 items-center gap-1.5 rounded-lg px-2.5 font-sans text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] sm:inline-flex"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ask BriefReady</span>
              </button>
            </div>
          </div>
          )}
        </div>
      </section>

      <VersionDiffDrawer
        project={project}
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        onRestored={async (restored) => {
          await onVersionRestored?.(restored);
          setIsHistoryOpen(false);
        }}
      />
    </>
  );
}
