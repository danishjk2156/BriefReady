import React from 'react';
import { FileCheck2, MessageSquarePlus, Scale, ShieldOff } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { ScopeDiffItem } from '@/types/brief';

export interface ScopeDiffCardProps {
  diff: ScopeDiffItem;
  approvedBaselineTitle?: string;
}

export function ScopeDiffCard({ diff, approvedBaselineTitle }: ScopeDiffCardProps) {
  return (
    <article className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
      {/* 1. New Request · 2. Approved Baseline · 3. Classification */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tier={diff.verdict} />
            {diff.matchedExclusionText ? (
              <span className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold tier-danger">
                <ShieldOff className="h-3 w-3" aria-hidden="true" />
                Matched Explicit Exclusion
              </span>
            ) : null}
          </div>
          <p className="text-sm font-semibold text-[var(--text-primary)]">{diff.requestedText}</p>
          {approvedBaselineTitle ? (
            <p className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
              <FileCheck2 className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
              Compared against approved baseline:{' '}
              <strong className="font-medium text-[var(--text-primary)]">
                {approvedBaselineTitle}
              </strong>
            </p>
          ) : null}
        </div>
        <span className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--border)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-[10.5px] font-medium text-[var(--text-secondary)]">
          <Scale className="h-3 w-3 text-[var(--brass)]" aria-hidden="true" />
          {diff.suggestedImpact}
        </span>
      </div>

      {/* 4. Both Source Quotations */}
      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div
          className={`rounded-[9px] px-3 py-2.5 ${
            diff.verdict === 'IN_SCOPE' ? 'quote-block-confirmed' : 'quote-block-unclear'
          }`}
        >
          <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            <MessageSquarePlus className="h-3 w-3 text-[var(--brass)]" aria-hidden="true" />
            New Request Quotation
          </p>
          <p dir="auto" className="mt-1 font-mono text-xs leading-relaxed text-[var(--text-primary)]">
            &ldquo;{diff.newMessageQuote}&rdquo;
          </p>
        </div>

        <div
          className={`rounded-[9px] border px-3 py-2.5 ${
            diff.matchedExclusionText
              ? 'tier-danger'
              : 'border-[var(--border)] bg-[var(--bg-canvas)]'
          }`}
        >
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            {diff.matchedExclusionText
              ? 'Approved Baseline Exclusion Quotation'
              : 'Approved Baseline Quotation'}
          </p>
          {diff.baselineQuote ? (
            <p dir="auto" className="mt-1 font-mono text-xs leading-relaxed text-[var(--text-primary)]">
              &ldquo;{diff.baselineQuote}&rdquo;
            </p>
          ) : (
            <p className="mt-1 font-mono text-xs italic text-[var(--text-secondary)]">
              No matching requirement in the approved baseline.
            </p>
          )}
        </div>
      </div>

      {/* 5. Explanation */}
      <div className="mt-3 rounded-[9px] border border-[var(--border)] bg-[var(--bg-canvas)] px-3 py-2 text-xs leading-relaxed text-[var(--text-secondary)]">
        <strong className="font-semibold text-[var(--text-primary)]">Explanation:</strong>{' '}
        {diff.rationale}
      </div>
    </article>
  );
}
