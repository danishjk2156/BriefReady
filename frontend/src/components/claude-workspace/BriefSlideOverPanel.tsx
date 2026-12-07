'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Download,
  FileText,
  GripVertical,
  HelpCircle,
  Link2,
  Lock,
  MessageSquareWarning,
  X,
} from 'lucide-react';
import { LazyAtlas } from '@/components/atlas/LazyAtlas';
import { Button } from '@/components/ui/Button';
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

export type SlideOverTab = 'brief' | 'clarify' | 'atlas';

const MIN_WIDTH_PX = 360;
const SNAP_CLOSE_THRESHOLD_PX = 200;
const DEFAULT_WIDTH_PX = 500;
const WIDTH_STORAGE_KEY = 'briefready_slide_panel_width';

function clampPanelWidthForViewport(desired: number, viewportWidth: number): number {
  const maxForThreePane = Math.max(MIN_WIDTH_PX, Math.min(580, Math.round(viewportWidth * 0.42)));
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
  onSaveAcceptance,
  onPublishClarity,
  onChangeProjectType,
}: BriefSlideOverPanelProps) {
  const [panelWidthPx, setPanelWidthPx] = useState<number>(DEFAULT_WIDTH_PX);
  const [isDragging, setIsDragging] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);
  const dragStateRef = useRef<{ startX: number; startWidth: number; opening: boolean } | null>(null);

  useEffect(() => {
    const updateViewport = () => {
      const vw = window.innerWidth;
      setIsDesktop(vw >= 1024);
      setPanelWidthPx((prev) => clampPanelWidthForViewport(prev, vw));
    };
    try {
      const saved = Number(window.localStorage.getItem(WIDTH_STORAGE_KEY));
      if (!Number.isNaN(saved) && saved >= MIN_WIDTH_PX) {
        setPanelWidthPx(clampPanelWidthForViewport(saved, window.innerWidth));
      } else {
        setPanelWidthPx(clampPanelWidthForViewport(DEFAULT_WIDTH_PX, window.innerWidth));
      }
    } catch {
      // ignore localStorage restrictions
    }
    updateViewport();
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  const startDrag = (e: React.PointerEvent<HTMLElement>, openingFromEdge = false) => {
    const target = e.target as HTMLElement;
    if (!openingFromEdge && target.closest('button, a, input')) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStateRef.current = {
      startX: e.clientX,
      startWidth: openingFromEdge ? 0 : panelWidthPx,
      opening: openingFromEdge,
    };
  };

  const atlasGraph = useMemo(
    () => briefToAtlas(workspaceProjectToBriefDetail(project)),
    [project]
  );

  const moveDrag = (e: React.PointerEvent<HTMLElement>) => {
    const state = dragStateRef.current;
    if (!state) return;
    const maxW = Math.max(520, Math.round(window.innerWidth * 0.76));
    // Moving left (smaller clientX) widens the right-side panel; moving right narrows/closes it
    const deltaLeft = state.startX - e.clientX;
    const nextW = Math.max(120, Math.min(maxW, state.startWidth + deltaLeft));
    if (state.opening && nextW > 140 && !isOpen) {
      onOpen();
      state.opening = false;
    }
    setPanelWidthPx(nextW);
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    const state = dragStateRef.current;
    if (!state) return;
    dragStateRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }

    const deltaMoved = Math.abs(state.startX - e.clientX);
    if (state.opening && deltaMoved < 6) {
      setPanelWidthPx(DEFAULT_WIDTH_PX);
      onOpen();
      return;
    }

    if (panelWidthPx < SNAP_CLOSE_THRESHOLD_PX) {
      setPanelWidthPx(DEFAULT_WIDTH_PX);
      onClose();
      return;
    }

    const clamped = Math.max(MIN_WIDTH_PX, panelWidthPx);
    setPanelWidthPx(clamped);
    try {
      window.localStorage.setItem(WIDTH_STORAGE_KEY, String(clamped));
    } catch {
      // ignore storage errors
    }
  };

  const slug =
    project.title
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'BriefReady_Scope';
  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);
  const metrics = computeWorkspaceMetrics(project);

  return (
    <>
      {/* Subtle pull-left edge tab when Brief is closed */}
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
                maxWidth: isOpen ? '45vw' : '0px',
                minWidth: isOpen ? `${Math.min(MIN_WIDTH_PX, panelWidthPx)}px` : '0px',
              }
            : undefined
        }
        className={`fixed inset-y-[56px] right-0 z-20 flex shrink-0 flex-col bg-[var(--bg-canvas)] sm:inset-y-[64px] lg:static lg:inset-auto ${
          isDragging ? 'select-none transition-none' : 'transition-all duration-300 ease-in-out'
        } ${
          isOpen
            ? 'w-full translate-x-0 border-l border-[var(--border)] opacity-100'
            : 'w-0 min-w-0 translate-x-full overflow-hidden border-l-0 opacity-0 pointer-events-none'
        }`}
      >
        {/* Full-height left-edge long-press & drag resizer handle */}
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

        {/* Minimalist Panel Header (also press-and-draggable left/right!) */}
        <div
          onPointerDown={(e) => startDrag(e, false)}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          title={`Drag left/right to resize · Export file: ${slug}_Brief.docx`}
          className="flex shrink-0 cursor-grab touch-none items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg-surface)] px-4 py-2.5 active:cursor-grabbing"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <GripVertical className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <FileText className="h-4 w-4 shrink-0 text-[var(--brand)]" aria-hidden="true" />
            <span
              title={project.title}
              className="min-w-0 truncate font-sans text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
            >
              {project.title}
            </span>
            <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--text-secondary)]">
              v{project.version}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Live Brief panel"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Top Summary Block: Scope Readiness vs Clarification Progress (Clean Editorial Presentation) */}
        <div className="shrink-0 border-b border-[var(--border)] bg-[var(--bg-canvas)] px-4 py-3">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <p
                title={metrics.readinessExplanation}
                className="inline-flex cursor-help items-center gap-1 font-sans text-[11.5px] font-medium text-[var(--text-secondary)]"
              >
                <span>Scope Readiness</span>
                <HelpCircle className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
              </p>
              <p className="mt-0.5 font-sans text-[22px] font-semibold leading-tight tracking-[-0.02em] tabular-nums text-[var(--text-primary)]">
                {metrics.scopeReadiness}%
              </p>
            </div>
            <div className="min-w-0 text-right">
              <p className="truncate font-sans text-[11.5px] font-medium text-[var(--text-secondary)]">
                Clarification Progress
              </p>
              <p className="mt-0.5 font-sans text-[13px] font-semibold tabular-nums text-[var(--brand)]">
                {metrics.clarificationProgressText}
              </p>
              <p className="mt-0.5 truncate font-sans text-[11px] tabular-nums text-[var(--text-muted)]">
                {metrics.questionSummaryText}
              </p>
            </div>
          </div>
          <div
            role="progressbar"
            aria-label="Scope readiness meter"
            aria-valuenow={metrics.scopeReadiness}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
          >
            <div
              className="h-full rounded-full bg-[var(--brand)] transition-all duration-500"
              style={{ width: `${metrics.scopeReadiness}%` }}
            />
          </div>
        </div>

        {/* 3 Clean Right-Panel Content Views: Brief | Questions | Scope Atlas */}
        <div
          role="tablist"
          aria-label="Project content views"
          className="grid shrink-0 grid-cols-3 gap-1.5 border-b border-[var(--border)] bg-[var(--bg-surface)] px-4 py-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'brief'}
            onClick={() => onTabChange('brief')}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-[8px] px-2.5 font-sans text-[12.5px] font-semibold transition-colors ${
              activeTab === 'brief'
                ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            Brief
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'clarify'}
            onClick={() => onTabChange('clarify')}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-[8px] px-2.5 font-sans text-[12.5px] font-semibold transition-colors ${
              activeTab === 'clarify'
                ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MessageSquareWarning className="h-3.5 w-3.5 shrink-0" />
            {metrics.questionTabLabel}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'atlas'}
            onClick={() => onTabChange('atlas')}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-[8px] px-2.5 font-sans text-[12.5px] font-semibold transition-colors ${
              activeTab === 'atlas'
                ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Box className="h-3.5 w-3.5 shrink-0" />
            Scope Atlas
          </button>
        </div>

        {/* Single Unified Scroll Surface (no nested scroll traps, generous bottom padding above fixed footer) */}
        <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-4 pb-8 sm:p-5 sm:pb-10">
          {isUpdating ? (
            <div
              aria-label="Updating Live Brief"
              className="skeleton-shimmer mb-3 h-1 w-full rounded-full"
            />
          ) : null}
          <div className={isUpdating ? 'opacity-70 transition-opacity duration-200' : 'transition-opacity duration-200'}>
          {activeTab === 'brief' ? (
            <BriefDocxView
              project={project}
              changedIds={changedIds}
              onSaveItemEdit={(id, val) => onSaveItemEdit(id, val, 'CLIENT_CONFIRMED')}
              onDeleteItem={onDeleteItem}
              onAddExclusion={onAddExclusion}
              onRemoveExclusion={onRemoveExclusion}
              onSaveAcceptance={onSaveAcceptance}
              onChangeProjectType={onChangeProjectType}
            />
          ) : activeTab === 'clarify' ? (
            <ClarifyEditorTab
              project={project}
              isPublishing={isPublishingClarity}
              onPublishClarity={onPublishClarity}
              onSaveDraftAnswer={(itemId, answer) =>
                onSaveItemEdit(itemId, answer, 'FREELANCER_ASSUMPTION')
              }
            />
          ) : project.briefData.items.length === 0 ? (
            <div className="flex min-h-[280px] flex-col items-center justify-center rounded-[14px] border border-dashed border-[var(--border)] bg-[var(--bg-surface)] p-6 text-center">
              <Box className="h-7 w-7 text-[var(--brand)]" aria-hidden="true" />
              <p className="mt-3 font-display text-sm font-semibold text-[var(--text-primary)]">
                Scope Atlas populates after your first audit
              </p>
              <p className="mt-1 max-w-sm text-xs text-[var(--text-secondary)]">
                Paste a client request in the composer to generate interactive 3D requirement
                clusters, evidence cards, and question connectors.
              </p>
            </div>
          ) : (
            <LazyAtlas
              eager
              graph={atlasGraph}
              variant="workspace"
              badge={`Live Scope Atlas · v${project.version}`}
            />
          )}
          </div>
        </div>

        {/* Fixed 3-Button Footer */}
        <div className="grid shrink-0 grid-cols-3 gap-2 border-t border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3">
          <Button
            size="sm"
            variant="secondary"
            className="h-10"
            isLoading={isDownloadingDocx}
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={() => void onDownloadDocx()}
          >
            Download
          </Button>
          <Button
            size="sm"
            variant={isLocked ? 'ghost' : 'secondary'}
            className="h-10"
            disabled={isLocked || project.briefData.items.length === 0}
            leftIcon={<Lock className="h-3.5 w-3.5" />}
            onClick={onOpenLockDialog}
          >
            {isLocked ? 'Locked' : 'Lock Baseline'}
          </Button>
          <Button
            size="sm"
            variant="appPrimary"
            className="h-10"
            leftIcon={<Link2 className="h-3.5 w-3.5" />}
            onClick={() => onTabChange('clarify')}
          >
            Clarity Link
          </Button>
        </div>
      </section>
    </>
  );
}
