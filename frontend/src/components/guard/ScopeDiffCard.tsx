import React from 'react';
import { ShieldOff } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { ScopeDiffItem } from '@/types/brief';

export interface ScopeDiffCardProps {
  diff: ScopeDiffItem;
}

export function ScopeDiffCard({ diff }: ScopeDiffCardProps) {
  return (
    <article className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tier={diff.verdict} />
          {diff.matchedExclusionText ? (
            <span className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold tier-danger">
              <ShieldOff className="h-3 w-3" aria-hidden="true" />
              Matched Explicit Exclusion
            </span>
          ) : null}
        </div>
        <span className="font-mono text-[11px] text-[var(--text-muted)]">
          {diff.suggestedImpact}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div
          className={`rounded-[8px] px-3 py-2 ${
            diff.verdict === 'IN_SCOPE' ? 'quote-block-confirmed' : 'quote-block-unclear'
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            New Client Message Quote
          </p>
          <p dir="auto" className="mt-1 font-mono text-xs text-[var(--text-primary)]">
            &ldquo;{diff.newMessageQuote}&rdquo;
          </p>
        </div>

        <div
          className={`rounded-[8px] border px-3 py-2 ${
            diff.matchedExclusionText
              ? 'tier-danger'
              : 'border-[var(--border)] bg-[var(--bg-subtle)]/60'
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            {diff.matchedExclusionText ? 'Matched Explicit Exclusion' : 'Locked Baseline Quote'}
          </p>
          {diff.baselineQuote ? (
            <p dir="auto" className="mt-1 font-mono text-xs text-[var(--text-primary)]">
              &ldquo;{diff.baselineQuote}&rdquo;
            </p>
          ) : (
            <p className="mt-1 font-mono text-xs italic text-[var(--text-muted)]">
              No matching requirement in locked baseline.
            </p>
          )}
        </div>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
        <strong>Evidence Rationale:</strong> {diff.rationale}
      </p>
    </article>
  );
}
