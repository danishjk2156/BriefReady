import React from 'react';
import { Lock } from 'lucide-react';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { calculateReadinessScore } from '@/lib/readiness';

export interface ScopeReadinessMeterProps {
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  isLocked: boolean;
}

export function ScopeReadinessMeter({
  confirmedCount,
  unclearCount,
  missingCount,
  isLocked,
}: ScopeReadinessMeterProps) {
  const score = calculateReadinessScore(confirmedCount, unclearCount, missingCount);

  return (
    <section
      aria-live="polite"
      className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Scope Readiness Meter
          </p>
          <div className="mt-1 flex items-baseline gap-2.5">
            <span className="font-mono text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              {score}%
            </span>
            <span className="text-xs text-[var(--text-secondary)]">
              {score >= 85
                ? 'Ready to lock baseline & issue quote'
                : score >= 50
                ? 'Send Clarity Link to close remaining gaps'
                : 'High ambiguity — resolve open gaps before quoting'}
            </span>
          </div>
        </div>

        {isLocked ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-semibold tier-confirmed">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Baseline Locked
          </span>
        ) : null}
      </div>

      <ProgressBar value={score} label={`Scope readiness ${score}%`} className="mt-3.5" />

      <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
        <div className="rounded-[8px] border px-2.5 py-2 tier-confirmed">
          <div className="font-mono text-lg font-bold leading-none">{confirmedCount}</div>
          <div className="mt-1 text-[11px] font-medium">Confirmed</div>
        </div>
        <div className="rounded-[8px] border px-2.5 py-2 tier-unclear">
          <div className="font-mono text-lg font-bold leading-none">{unclearCount}</div>
          <div className="mt-1 text-[11px] font-medium">Unclear</div>
        </div>
        <div className="rounded-[8px] border px-2.5 py-2 tier-missing">
          <div className="font-mono text-lg font-bold leading-none">{missingCount}</div>
          <div className="mt-1 text-[11px] font-medium">Missing</div>
        </div>
      </div>
    </section>
  );
}
