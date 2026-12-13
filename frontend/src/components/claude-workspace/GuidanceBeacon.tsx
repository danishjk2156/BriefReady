'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ClarityLinkHistoryItem, WorkspaceProject } from '@/types/brief';

export type GuidanceBeaconId =
  | 'review_questions'
  | 'preview_clarity'
  | 'lock_baseline'
  | 'test_scope_guard';

export const TIPS_MUTED_KEY = 'br_tips_muted';
export const SAMPLE_SCOPE_CREEP_ASK =
  'Quick question — can you also include automated GST/tax calculation at checkout?';

export function readTipsMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(TIPS_MUTED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeTipsMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (muted) {
      window.localStorage.setItem(TIPS_MUTED_KEY, 'true');
    } else {
      window.localStorage.removeItem(TIPS_MUTED_KEY);
    }
    window.dispatchEvent(new CustomEvent('briefready:tips-changed'));
  } catch {
    // ignore storage errors
  }
}

export function deriveActiveBeaconId(
  project: WorkspaceProject,
  clarityLinks?: ClarityLinkHistoryItem[]
): GuidanceBeaconId | null {
  const itemsCount = project.briefData.items.length;
  if (itemsCount === 0) return null;

  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);
  const scopeChecksCount = project.briefData.scopeChecks?.length ?? 0;

  if (isLocked) {
    return scopeChecksCount === 0 ? 'test_scope_guard' : null;
  }

  const openCount = project.briefData.items.filter((i) => i.tier !== 'CONFIRMED').length;
  const hasSubmittedClarityLink =
    project.activeClarityLink?.status === 'SUBMITTED' ||
    Boolean(clarityLinks?.some((l) => l.status === 'SUBMITTED'));
  const hasActiveClarityLink =
    project.activeClarityLink?.status === 'ACTIVE' ||
    Boolean(clarityLinks?.some((l) => l.status === 'ACTIVE'));

  if (hasActiveClarityLink && !hasSubmittedClarityLink) {
    return 'preview_clarity';
  }
  if (openCount > 0 && !hasActiveClarityLink && !hasSubmittedClarityLink) {
    return 'review_questions';
  }
  if (hasSubmittedClarityLink || openCount === 0) {
    return 'lock_baseline';
  }
  return null;
}

export interface GuidanceBeaconProps {
  id: GuidanceBeaconId;
  activeBeacon: GuidanceBeaconId | null;
  title: string;
  description: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  className?: string;
}

export function GuidanceBeacon({
  id,
  activeBeacon,
  title,
  description,
  primaryActionLabel,
  onPrimaryAction,
  className = '-right-1 -top-1',
}: GuidanceBeaconProps) {
  const [muted, setMuted] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<Set<GuidanceBeaconId>>(new Set());
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const dotRef = useRef<HTMLButtonElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMuted(readTipsMuted());
    const onTipsChanged = () => {
      setMuted(readTipsMuted());
      if (!readTipsMuted()) {
        setDismissedIds(new Set());
      }
    };
    window.addEventListener('briefready:tips-changed', onTipsChanged);
    return () => window.removeEventListener('briefready:tips-changed', onTipsChanged);
  }, []);

  const updateCoords = useCallback(() => {
    const el = dotRef.current;
    if (!el || typeof window === 'undefined') return;
    const anchor = el.getBoundingClientRect();
    const popW = cardRef.current?.getBoundingClientRect().width ?? 256;
    const popH = cardRef.current?.getBoundingClientRect().height ?? 128;
    const pad = 12;

    let top = anchor.bottom + 8;
    if (top + popH > window.innerHeight - pad && anchor.top - popH - 8 >= pad) {
      top = anchor.top - popH - 8;
    }
    top = Math.max(pad, Math.min(window.innerHeight - popH - pad, top));
    const left = Math.max(
      pad,
      Math.min(window.innerWidth - popW - pad, anchor.left + anchor.width / 2 - popW / 2)
    );
    setCoords({ top, left });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updateCoords();
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (dotRef.current?.contains(target) || cardRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, updateCoords]);

  if (muted || activeBeacon !== id || dismissedIds.has(id)) {
    return null;
  }

  return (
    <>
      <button
        ref={dotRef}
        type="button"
        aria-label={`Guidance tip: ${title}`}
        aria-expanded={isOpen}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((v) => !v);
        }}
        onMouseEnter={() => {
          updateCoords();
          setIsOpen(true);
        }}
        className={`pointer-events-auto absolute z-20 inline-flex h-2 w-2 items-center justify-center rounded-full bg-[var(--brand)] focus:outline-none ${className}`}
      >
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--brand)] opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--brand)]" />
      </button>

      {isOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={cardRef}
              role="dialog"
              aria-label={title}
              style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
              className="fixed z-[95] w-64 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3 shadow-xl"
            >
              <p className="font-sans text-xs font-semibold text-[var(--text-primary)]">{title}</p>
              <p className="mt-1 font-sans text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {description}
              </p>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (onPrimaryAction) {
                      onPrimaryAction();
                    } else {
                      setDismissedIds((prev) => new Set(prev).add(id));
                    }
                    setIsOpen(false);
                  }}
                  className="inline-flex h-6 items-center rounded-md bg-[var(--brand)] px-2.5 font-sans text-[11px] font-semibold text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)]"
                >
                  {primaryActionLabel ?? 'Got it'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    writeTipsMuted(true);
                    setIsOpen(false);
                  }}
                  className="font-sans text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                >
                  Mute tips
                </button>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
