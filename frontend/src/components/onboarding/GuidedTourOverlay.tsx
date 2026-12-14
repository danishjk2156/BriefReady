'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';

export interface TourStopMeta {
  id: string;
  target: string;
  title: string;
  whatItIs: string;
  whyItMatters: string;
}

export const TOUR_STOPS: TourStopMeta[] = [
  {
    id: 'intake',
    target: 'composer',
    title: 'Evidence Intake Box',
    whatItIs: 'Drop messy client WhatsApp threads, URLs, screenshots (Ctrl+V), or voice notes.',
    whyItMatters:
      'BriefReady never invents requirements—it only extracts what your client actually wrote or said.',
  },
  {
    id: 'confirmed',
    target: 'confirmed-quote',
    title: 'Verbatim Quote Proof',
    whatItIs: 'Every line in Confirmed Scope is anchored to an exact quote from your client.',
    whyItMatters:
      'If a client later disputes a deliverable, you have their exact timestamped words on record.',
  },
  {
    id: 'firewall',
    target: 'open-decisions',
    title: 'The Fabrication Firewall',
    whatItIs: 'Vague phrases (“modern”) and impossible dates (Dec 28 > Dec 20) are trapped here.',
    whyItMatters:
      'Instead of silently guessing like ChatGPT, BriefReady quarantines traps until your client resolves them.',
  },
  {
    id: 'clarity',
    target: 'clarify-tab',
    title: 'Zero-Login Client Clarity Link',
    whatItIs: 'A 7-day interactive link your client answers in English, தமிழ், or हिन्दी without signing up.',
    whyItMatters:
      'Clients tap quick-pick pills in 30 seconds, and their signed answers sync straight into your Live Brief.',
  },
  {
    id: 'atlas',
    target: 'scope-atlas-tab',
    title: '3D Scope Atlas',
    whatItIs: 'An interactive 3D map of confirmed scope, open gaps, and evidence links.',
    whyItMatters:
      'Audit complex briefs and spot missing dimensions or risk clusters at a glance.',
  },
  {
    id: 'guard',
    target: 'lock-cta',
    title: 'Lock Baseline & Scope Creep Guard',
    whatItIs: 'Freezes the signed .docx contract and switches chat into post-lock defense mode.',
    whyItMatters:
      'Paste any new client ask after locking to flag OUT OF SCOPE requests and draft a Change-Order reply.',
  },
];

export interface GuidedTourOverlayProps {
  isOpen: boolean;
  suspended?: boolean;
  stepIndex: number;
  hasItems: boolean;
  isLocked: boolean;
  isSending: boolean;
  onStepChange: (nextIndex: number) => void;
  onClose: () => void;
  onEnsurePanelTab: (tab: 'brief' | 'clarify' | 'atlas', open: boolean) => void;
  onRunSampleDemo: () => Promise<void>;
  onPublishAndPreviewClient: () => Promise<void>;
  onOpenLockDialog: () => void;
  onSendSampleScopeCreep: () => Promise<void>;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function GuidedTourOverlay({
  isOpen,
  suspended = false,
  stepIndex,
  hasItems,
  isLocked,
  isSending,
  onStepChange,
  onClose,
  onEnsurePanelTab,
  onRunSampleDemo,
  onPublishAndPreviewClient,
  onOpenLockDialog,
  onSendSampleScopeCreep,
}: GuidedTourOverlayProps) {
  const maskId = useId();
  const [targetRect, setTargetRect] = useState<Rect | null>(null);
  const [targetInPanel, setTargetInPanel] = useState(false);
  const [panelLeftEdge, setPanelLeftEdge] = useState<number | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });
  const [isActionPending, setIsActionPending] = useState(false);

  const active = isOpen && !suspended;
  const clampedIdx = Math.max(0, Math.min(TOUR_STOPS.length - 1, stepIndex));
  const stop = TOUR_STOPS[clampedIdx] ?? TOUR_STOPS[0]!;
  const effectiveTarget = clampedIdx === 5 && isLocked ? 'composer' : stop.target;

  const ensurePanelTabRef = useRef(onEnsurePanelTab);
  ensurePanelTabRef.current = onEnsurePanelTab;

  // Auto-open the matching panel/tab for the current tour stop
  useEffect(() => {
    if (!active) return;
    if (clampedIdx === 1 || clampedIdx === 2) {
      if (hasItems) ensurePanelTabRef.current('brief', true);
    } else if (clampedIdx === 3) {
      if (hasItems) ensurePanelTabRef.current('clarify', true);
    } else if (clampedIdx === 4) {
      if (hasItems) ensurePanelTabRef.current('atlas', true);
    } else if (clampedIdx === 5) {
      ensurePanelTabRef.current('brief', !isLocked);
    }
  }, [active, clampedIdx, hasItems, isLocked]);

  const measureTarget = useCallback(() => {
    if (!active || typeof window === 'undefined') return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    const el = document.querySelector(`[data-tour="${effectiveTarget}"]`) as HTMLElement | null;
    if (!el) {
      setTargetRect(null);
      setTargetInPanel(false);
      setPanelLeftEdge(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      setTargetRect(null);
      setTargetInPanel(false);
      setPanelLeftEdge(null);
      return;
    }

    const panelEl = el.closest('#brief-artifact-panel') as HTMLElement | null;
    const isInsidePanel = Boolean(panelEl);
    setTargetInPanel(isInsidePanel);

    if (panelEl) {
      const pr = panelEl.getBoundingClientRect();
      setPanelLeftEdge(pr.left);
      // Clamp scrollable targets inside #brief-artifact-panel so the bottom floating pill (76px) never bleeds inside
      const isScrollContent =
        effectiveTarget === 'confirmed-quote' || effectiveTarget === 'open-decisions';
      if (isScrollContent) {
        const safeTop = Math.max(pr.top + 56, r.top - 6);
        const safeBottom = Math.min(pr.bottom - 76, r.bottom + 6);
        const safeLeft = Math.max(pr.left + 6, r.left - 6);
        const safeRight = Math.min(pr.right - 6, r.right + 6);
        if (safeBottom > safeTop && safeRight > safeLeft) {
          setTargetRect({
            top: safeTop,
            left: safeLeft,
            width: safeRight - safeLeft,
            height: safeBottom - safeTop,
          });
          return;
        }
      }
    } else {
      setPanelLeftEdge(null);
    }

    setTargetRect({
      top: Math.max(4, r.top - 6),
      left: Math.max(4, r.left - 6),
      width: r.width + 12,
      height: r.height + 12,
    });
  }, [active, effectiveTarget]);

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    const el = document.querySelector(`[data-tour="${effectiveTarget}"]`) as HTMLElement | null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    let raf = requestAnimationFrame(measureTarget);
    const timer = window.setTimeout(measureTarget, 220);

    const onUpdate = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measureTarget);
    };
    window.addEventListener('resize', onUpdate);
    window.addEventListener('scroll', onUpdate, true);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onUpdate) : null;
    if (el && ro) ro.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', onUpdate);
      window.removeEventListener('scroll', onUpdate, true);
      ro?.disconnect();
    };
  }, [active, effectiveTarget, measureTarget]);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, onClose]);

  if (!active || typeof document === 'undefined') return null;

  // Position the 330px card cleanly to the left of #brief-artifact-panel when target is inside it
  const cardW = 330;
  let cardTop = Math.max(16, viewport.h / 2 - 140);
  let cardLeft = Math.max(16, viewport.w / 2 - cardW / 2);
  if (targetInPanel && panelLeftEdge !== null && panelLeftEdge > cardW + 32) {
    cardLeft = panelLeftEdge - cardW - 18;
    cardTop = Math.max(84, Math.min(viewport.h - 260, viewport.h / 2 - 120));
  } else if (targetRect) {
    const spaceBelow = viewport.h - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;
    if (spaceBelow >= 230) {
      cardTop = targetRect.top + targetRect.height + 12;
      cardLeft = Math.max(16, Math.min(viewport.w - cardW - 16, targetRect.left));
    } else if (spaceAbove >= 230) {
      cardTop = Math.max(16, targetRect.top - 228);
      cardLeft = Math.max(16, Math.min(viewport.w - cardW - 16, targetRect.left));
    } else {
      cardTop = Math.max(16, Math.min(viewport.h - 240, targetRect.top));
      cardLeft =
        targetRect.left > cardW + 24
          ? targetRect.left - cardW - 12
          : Math.min(viewport.w - cardW - 16, targetRect.left + targetRect.width + 12);
    }
  }

  let primaryLabel = clampedIdx === TOUR_STOPS.length - 1 ? 'Finish Tour' : 'Next';
  let onPrimary = () => {
    if (clampedIdx >= TOUR_STOPS.length - 1) {
      onClose();
    } else {
      onStepChange(clampedIdx + 1);
    }
  };

  const busy = isSending || isActionPending;

  if (clampedIdx === 0 && !hasItems) {
    primaryLabel = busy ? 'Auditing sample…' : 'Run sample bakery chat →';
    onPrimary = () => {
      if (busy) return;
      setIsActionPending(true);
      void onRunSampleDemo()
        .then(() => onStepChange(1))
        .finally(() => setIsActionPending(false));
    };
  } else if (clampedIdx === 3) {
    primaryLabel = busy ? 'Publishing Clarity Link…' : 'Publish & Preview in Phone Simulator →';
    onPrimary = () => {
      if (busy) return;
      setIsActionPending(true);
      void onPublishAndPreviewClient().finally(() => setIsActionPending(false));
    };
  } else if (clampedIdx === 5) {
    if (!isLocked) {
      primaryLabel = 'Open Lock Baseline →';
      onPrimary = () => onOpenLockDialog();
    } else {
      primaryLabel = busy ? 'Checking Scope Guard…' : 'Test sample extra ask →';
      onPrimary = () => {
        if (busy) return;
        setIsActionPending(true);
        void onSendSampleScopeCreep()
          .then(() => onClose())
          .finally(() => setIsActionPending(false));
      };
    }
  }

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[85]">
      {/* SVG Spotlight Cutout Backdrop */}
      <svg
        width={viewport.w}
        height={viewport.h}
        className="pointer-events-none fixed inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width={viewport.w} height={viewport.h} fill="white" />
            {targetRect ? (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx="12"
                fill="black"
              />
            ) : null}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={viewport.w}
          height={viewport.h}
          fill="rgba(23, 19, 17, 0.56)"
          mask={`url(#${maskId})`}
        />
        {targetRect ? (
          <rect
            x={targetRect.left}
            y={targetRect.top}
            width={targetRect.width}
            height={targetRect.height}
            rx="12"
            fill="none"
            stroke="var(--brand)"
            strokeWidth="2"
          />
        ) : null}
      </svg>

      {/* Positioned Ember Tooltip Card */}
      <div
        role="dialog"
        aria-label={`Guided tour: ${stop.title}`}
        style={{ top: `${cardTop}px`, left: `${cardLeft}px` }}
        className="onboarding-card-in pointer-events-auto fixed w-[330px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-float)]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--brand)] tabular-nums">
            Step {clampedIdx + 1} of {TOUR_STOPS.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit guided tour"
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <span>Esc</span>
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        <h3 className="mt-1.5 font-editorial text-lg font-semibold leading-snug text-[var(--text-primary)]">
          {stop.title}
        </h3>

        <div className="mt-2.5 space-y-2 font-sans text-xs leading-relaxed">
          <p className="text-[var(--text-primary)]">
            <strong className="font-semibold text-[var(--text-secondary)]">What it is: </strong>
            {stop.whatItIs}
          </p>
          <p className="text-[var(--text-secondary)]">
            <strong className="font-semibold text-[var(--text-primary)]">Why it matters: </strong>
            {stop.whyItMatters}
          </p>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border)]/70 pt-3">
          {clampedIdx > 0 ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onStepChange(Math.max(0, clampedIdx - 1))}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 font-sans text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              <span>Back</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-1.5">
            {(clampedIdx === 3 || (clampedIdx === 5 && !isLocked)) ? (
              <button
                type="button"
                onClick={() =>
                  clampedIdx >= TOUR_STOPS.length - 1 ? onClose() : onStepChange(clampedIdx + 1)
                }
                className="rounded-lg px-2 py-1.5 font-sans text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
              >
                Skip
              </button>
            ) : null}
            <button
              type="button"
              disabled={busy}
              onClick={onPrimary}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-3 py-1.5 font-sans text-xs font-semibold text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-60"
            >
              <span>{primaryLabel}</span>
              {!primaryLabel.includes('→') ? (
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              ) : null}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
