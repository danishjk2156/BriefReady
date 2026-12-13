'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  ChevronDown,
  Download,
  GripVertical,
  History,
  Link2,
  Lock,
  MessageSquare,
  MessageSquareWarning,
  Pencil,
  X,
} from 'lucide-react';
import { LazyAtlas } from '@/components/atlas/LazyAtlas';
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

const MIN_WIDTH_PX = 360;
const SNAP_CLOSE_THRESHOLD_PX = 200;
const DEFAULT_WIDTH_PX = 540;
const WIDTH_STORAGE_KEY = 'briefready_slide_panel_width';

function clampPanelWidthForViewport(desired: number, viewportWidth: number): number {
  const maxForThreePane = Math.max(MIN_WIDTH_PX, Math.min(640, Math.round(viewportWidth * 0.45)));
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
  const [isDragging, setIsDragging] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);
  const [isEditing, setIsEditing] = useState(true);
  const [showMetaPopover, setShowMetaPopover] = useState(false);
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
  const metrics = computeWorkspaceMetrics(project);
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

        {/* Single Ultra-Minimal Top Chrome Bar (Claude Docs Style) */}
        <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg-canvas)] px-4">
          {/* Left: Compact View Switcher + Readiness Pill */}
          <div className="flex min-w-0 items-center gap-1 sm:gap-2">
            <nav role="tablist" aria-label="Document views" className="flex items-center gap-1">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'brief'}
                onClick={() => onTabChange('brief')}
                className={`rounded-md px-2 py-1 font-sans text-xs font-medium transition-colors ${
                  activeTab === 'brief'
                    ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Brief
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'clarify'}
                onClick={() => onTabChange('clarify')}
                className={`rounded-md px-2 py-1 font-sans text-xs font-medium transition-colors ${
                  activeTab === 'clarify'
                    ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {metrics.questionTabLabel}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'atlas'}
                onClick={() => onTabChange('atlas')}
                className={`hidden rounded-md px-2 py-1 font-sans text-xs font-medium transition-colors sm:inline-flex ${
                  activeTab === 'atlas'
                    ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Scope Atlas
              </button>
            </nav>

            <div ref={popoverRef} className="relative">
              <button
                type="button"
                onClick={() => setShowMetaPopover((v) => !v)}
                aria-expanded={showMetaPopover}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)]/80 px-2 py-0.5 font-mono text-[10.5px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              >
                <span>{metrics.scopeReadiness}% ready</span>
                <ChevronDown className="h-2.5 w-2.5 opacity-70" aria-hidden="true" />
              </button>

              {showMetaPopover ? (
                <div className="absolute left-0 top-8 z-50 w-64 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3 shadow-lg">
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
          </div>

          {/* Right: Editing Toggle, Clarity Link, Close */}
          <div className="flex shrink-0 items-center gap-1.5">
            {activeTab === 'brief' && !isLocked ? (
              <button
                type="button"
                aria-pressed={isEditing}
                onClick={() => setIsEditing((v) => !v)}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2 font-sans text-xs font-medium transition-colors ${
                  isEditing
                    ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Pencil className="h-3 w-3" aria-hidden="true" />
                <span>{isEditing ? 'Editing' : 'Reading'}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => onTabChange('clarify')}
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 font-sans text-xs font-medium text-[var(--brand)] transition-colors hover:bg-[var(--brand-soft)]"
            >
              <Link2 className="h-3 w-3" aria-hidden="true" />
              <span className="hidden sm:inline">Clarity Link</span>
            </button>

            <CollaboratorsPopover
              projectId={project.id}
              currentUserId={currentUserId}
              collaboratorsRevision={collaboratorsRevision}
              onOpenAuthModal={onOpenAuthModal}
            />

            <button
              type="button"
              onClick={() => setIsHistoryOpen(true)}
              aria-label="Open version history"
              title="Version history & visual diff"
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 font-sans text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--brand)]"
            >
              <History className="h-3 w-3" aria-hidden="true" />
              <span className="hidden sm:inline">History</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Live Brief panel"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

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
                <BriefDocxView
                  project={project}
                  changedIds={changedIds}
                  isEditing={isEditing}
                  onSaveItemEdit={(id, val) => onSaveItemEdit(id, val, 'CLIENT_CONFIRMED')}
                  onDeleteItem={onDeleteItem}
                  onAddExclusion={onAddExclusion}
                  onRemoveExclusion={onRemoveExclusion}
                />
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

          {/* Floating Centered Pill Toolbar (Claude Docs Style — Brief tab only when open) */}
          {isOpen && activeTab === 'brief' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-3">
            <div className="pointer-events-auto inline-flex flex-wrap items-center justify-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]/92 px-2 py-1.5 shadow-lg backdrop-blur-md">
              <button
                type="button"
                disabled={isDownloadingDocx}
                onClick={() => void onDownloadDocx()}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 font-sans text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                <span>Download .docx</span>
              </button>

              <span className="h-4 w-px bg-[var(--border)]" aria-hidden="true" />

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
