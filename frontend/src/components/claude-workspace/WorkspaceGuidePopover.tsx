'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, HelpCircle, Sparkles } from 'lucide-react';
import { readHoverTipsHidden, writeHoverTipsHidden } from '@/components/ui/ActionPopover';
import { resetOnboardingState } from '@/lib/onboardingState';
import type { WorkspaceProject } from '@/types/brief';
import { writeTipsMuted } from './GuidanceBeacon';

export interface WorkspaceGuidePopoverProps {
  project: WorkspaceProject;
  isExplainMode?: boolean;
  onReplayOnboarding?: () => void;
  onStartInteractiveDemo?: () => void;
  onToggleExplainMode?: () => void;
}

function getCurrentStepNumber(project: WorkspaceProject): 1 | 2 | 3 | 4 {
  const itemsCount = project.briefData.items.length;
  if (itemsCount === 0) return 1;
  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);
  if (isLocked) return 4;
  const openCount = project.briefData.items.filter((i) => i.tier !== 'CONFIRMED').length;
  const hasSubmittedClarity = project.activeClarityLink?.status === 'SUBMITTED';
  if (openCount > 0 && !hasSubmittedClarity) return 2;
  return 3;
}

const STEPS = [
  { num: 1 as const, label: '1. Paste chat, voice, or screenshot' },
  { num: 2 as const, label: '2. Send zero-login Clarity Link' },
  { num: 3 as const, label: '3. Lock agreed baseline' },
  { num: 4 as const, label: '4. Defend with Scope Creep Guard' },
];

export function WorkspaceGuidePopover({
  project,
  isExplainMode = false,
  onReplayOnboarding,
  onStartInteractiveDemo,
  onToggleExplainMode,
}: WorkspaceGuidePopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [hoverHidden, setHoverHidden] = useState(false);
  const [coords, setCoords] = useState({ top: 56, left: 12 });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setHoverHidden(readHoverTipsHidden());
  }, []);

  const updateCoords = useCallback(() => {
    const el = btnRef.current;
    if (!el || typeof window === 'undefined') return;
    const r = el.getBoundingClientRect();
    const popW = 280;
    const pad = 12;
    const top = Math.min(window.innerHeight - 280, r.bottom + 8);
    const left = Math.max(pad, Math.min(window.innerWidth - popW - pad, r.right - popW));
    setCoords({ top, left });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updateCoords();
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || popRef.current?.contains(target)) return;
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

  const currentStep = getCurrentStepNumber(project);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label="How BriefReady works"
        aria-expanded={isOpen}
        title="How BriefReady works"
        onClick={() => {
          updateCoords();
          setIsOpen((v) => !v);
        }}
        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border transition-colors ${
          isOpen || isExplainMode
            ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
            : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
        }`}
      >
        <HelpCircle className="h-4 w-4" aria-hidden="true" />
      </button>

      {isOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={popRef}
              role="dialog"
              aria-label="How BriefReady works"
              style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
              className="fixed z-[95] w-[280px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3.5 shadow-xl"
            >
              <p className="font-sans text-xs font-semibold text-[var(--text-primary)]">
                How BriefReady Works
              </p>

              <ol className="mt-2.5 space-y-1.5">
                {STEPS.map((step) => {
                  const isCurrent = step.num === currentStep;
                  const isDone = step.num < currentStep;
                  return (
                    <li
                      key={step.num}
                      className={`flex items-center gap-2 rounded-lg px-2 py-1.5 font-sans text-[11.5px] ${
                        isCurrent
                          ? 'bg-[var(--brand-soft)] font-medium text-[var(--brand)]'
                          : isDone
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {isDone ? (
                        <Check className="h-3 w-3 shrink-0 text-[var(--brand)]" aria-hidden="true" />
                      ) : (
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            isCurrent ? 'bg-[var(--brand)]' : 'bg-[var(--border-strong)]'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span>{step.label}</span>
                    </li>
                  );
                })}
              </ol>

              <div className="mt-3 flex flex-col gap-1.5 border-t border-[var(--border)] pt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (onToggleExplainMode) {
                      onToggleExplainMode();
                    } else {
                      window.dispatchEvent(new CustomEvent('briefready:toggle-explain'));
                    }
                    setIsOpen(false);
                  }}
                  className="flex h-7 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--brand)] px-2.5 font-sans text-[11.5px] font-semibold text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)]"
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  <span>{isExplainMode ? 'Exit Explain Mode' : 'Explain this screen (X-Ray pins)'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (onStartInteractiveDemo) {
                      onStartInteractiveDemo();
                    } else {
                      window.dispatchEvent(new CustomEvent('briefready:start-demo'));
                    }
                    setIsOpen(false);
                  }}
                  className="flex h-7 w-full items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)] px-2.5 font-sans text-[11.5px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)]"
                >
                  Start 60-second guided tour
                </button>

                <button
                  type="button"
                  onClick={() => {
                    resetOnboardingState();
                    writeTipsMuted(false);
                    if (onReplayOnboarding) {
                      onReplayOnboarding();
                    } else {
                      window.dispatchEvent(new CustomEvent('briefready:replay-onboarding'));
                    }
                    setIsOpen(false);
                  }}
                  className="flex h-7 w-full items-center justify-center rounded-lg border border-[var(--border)] bg-transparent px-2.5 font-sans text-[11.5px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  Replay welcome overview
                </button>

                <div className="flex items-center justify-end gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !hoverHidden;
                      setHoverHidden(next);
                      writeHoverTipsHidden(next);
                    }}
                    className="font-sans text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    {hoverHidden ? 'Show hover tips' : 'Hide hover tips'}
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
