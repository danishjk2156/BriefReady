'use client';

import React from 'react';
import { ArrowRight, Check, ChevronUp, Minus, X } from 'lucide-react';
import type { ClarityLinkHistoryItem, WorkspaceProject } from '@/types/brief';
import {
  deriveOnboardingProgress,
  type OnboardingStepId,
} from '@/lib/onboardingState';

export interface OnboardingChecklistWidgetProps {
  project: WorkspaceProject;
  clarityLinks?: ClarityLinkHistoryItem[];
  collapsed: boolean;
  dismissed: boolean;
  docked?: boolean;
  onToggleCollapse: () => void;
  onDismiss: () => void;
  onActionStep: (stepId: OnboardingStepId) => void;
  onStartFreshProject: () => void;
  onStartGuidedTour?: () => void;
}

const ACTION_LABELS: Record<OnboardingStepId, string> = {
  audit: 'Paste input →',
  clarity: 'Open Clarify →',
  lock: 'Lock Baseline →',
  guard: 'Test Scope Guard →',
};

export function OnboardingChecklistWidget({
  project,
  clarityLinks,
  collapsed,
  dismissed,
  docked = false,
  onToggleCollapse,
  onDismiss,
  onActionStep,
  onStartFreshProject,
  onStartGuidedTour,
}: OnboardingChecklistWidgetProps) {
  if (dismissed || project.briefData.items.length === 0) return null;

  const progress = deriveOnboardingProgress(project, clarityLinks);
  const wrapperClass = docked ? 'w-full' : 'fixed bottom-5 left-5 z-30';

  if (collapsed) {
    const r = 7;
    const circ = 2 * Math.PI * r;
    const dashOffset = circ - (progress.percent / 100) * circ;
    return (
      <div className={wrapperClass}>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand getting started checklist"
          className={`onboarding-card-in inline-flex items-center gap-2.5 border border-[var(--border)] font-sans text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--brand)] ${
            docked
              ? 'w-full justify-between rounded-xl bg-[var(--bg-canvas)] px-3 py-2'
              : 'rounded-full bg-[var(--bg-surface)] px-3.5 py-2 shadow-[var(--shadow-float)]'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" className="-rotate-90 shrink-0">
              <circle
                cx="9"
                cy="9"
                r={r}
                fill="none"
                stroke="var(--border)"
                strokeWidth="2.2"
              />
              <circle
                cx="9"
                cy="9"
                r={r}
                fill="none"
                stroke="var(--brand)"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={dashOffset}
                className="onboarding-progress-bar"
              />
            </svg>
            <span className="font-mono text-[11.5px] tabular-nums">
              Getting started · {progress.completedCount}/{progress.totalCount}
            </span>
          </span>
          <ChevronUp className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Getting started checklist"
      className={`${wrapperClass} onboarding-card-in border border-[var(--border)] ${
        docked
          ? 'rounded-xl bg-[var(--bg-canvas)] p-2.5'
          : 'w-[316px] max-w-[calc(100vw-2.5rem)] rounded-2xl bg-[var(--bg-surface)] p-3.5 shadow-[var(--shadow-float)]'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-sans text-xs font-semibold text-[var(--text-primary)]">
            Getting started
          </span>
          <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-[var(--text-secondary)]">
            {progress.completedCount} / {progress.totalCount}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse checklist"
            className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss checklist"
            className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Progress track */}
      <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
        <div
          className="onboarding-progress-bar h-full rounded-full bg-[var(--brand)]"
          style={{ width: `${progress.percent}%` }}
        />
      </div>

      {/* Steps */}
      <ol className="mt-3 space-y-1.5">
        {progress.steps.map((step, idx) => {
          const isActive = step.id === progress.activeStepId;
          return (
            <li
              key={step.id}
              className={`rounded-xl px-2.5 py-2 transition-colors ${
                isActive ? 'bg-[var(--bg-subtle)]/60' : ''
              }`}
            >
              <div className="flex items-start gap-2.5">
                {step.completed ? (
                  <span
                    className="onboarding-check-pop mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--tier-confirmed-bg)] text-[var(--tier-confirmed-text)]"
                    aria-hidden="true"
                  >
                    <Check className="h-2.5 w-2.5 stroke-[2.75]" />
                  </span>
                ) : (
                  <span
                    className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold tabular-nums ${
                      isActive
                        ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                        : 'border border-[var(--border-strong)] text-[var(--text-muted)]'
                    }`}
                  >
                    {idx + 1}
                  </span>
                )}

                <div className="min-w-0 flex-1">
                  <p
                    className={`font-sans text-xs font-medium ${
                      step.completed
                        ? 'text-[var(--text-muted)] line-through'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {step.title}
                  </p>
                  {isActive ? (
                    <div className="mt-1 space-y-2">
                      <p className="font-sans text-[11px] leading-snug text-[var(--text-secondary)]">
                        {step.subtitle}
                      </p>
                      <button
                        type="button"
                        onClick={() => onActionStep(step.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-2.5 py-1 font-sans text-[11px] font-semibold text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)]"
                      >
                        <span>{ACTION_LABELS[step.id]}</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {/* Completion banner */}
      {progress.isAllDone ? (
        <div className="mt-3 rounded-xl border border-[var(--tier-confirmed-border)] bg-[var(--tier-confirmed-bg)] p-2.5">
          <p className="font-sans text-[11.5px] font-semibold text-[var(--tier-confirmed-text)]">
            All set — you&apos;re ready to scope real clients
          </p>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={onStartFreshProject}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-2.5 py-1 font-sans text-[11px] font-semibold text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)]"
            >
              <span>Start a fresh project</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-lg px-2 py-1 font-sans text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : onStartGuidedTour ? (
        <div className="mt-2.5 border-t border-[var(--border)]/60 pt-2 text-right">
          <button
            type="button"
            onClick={onStartGuidedTour}
            className="font-sans text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--brand)]"
          >
            Start guided tour →
          </button>
        </div>
      ) : null}
    </aside>
  );
}
