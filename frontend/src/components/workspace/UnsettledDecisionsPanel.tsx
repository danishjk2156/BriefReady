import React from 'react';
import { AlertTriangle, CheckCircle2, Scale } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import type { UnsettledDecision } from '@/types/brief';

export interface UnsettledDecisionsPanelProps {
  vagueTerms: { term: string; quote: string; risk: string }[];
  decisions: UnsettledDecision[];
}

export function UnsettledDecisionsPanel({
  vagueTerms,
  decisions,
}: UnsettledDecisionsPanelProps) {
  if (vagueTerms.length === 0 && decisions.length === 0) {
    return (
      <Card title="Vague Terms & Unsettled Decisions">
        <div className="flex items-center gap-2.5 rounded-[8px] border p-3.5 text-sm tier-confirmed">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>No open vague terms or unsettled decisions remain. Ready to lock baseline!</span>
        </div>
      </Card>
    );
  }

  return (
    <Card
      title="Vague Terms & Unsettled Decisions"
      badge={
        <span className="rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold tier-unclear">
          {vagueTerms.length} vague · {decisions.length} open
        </span>
      }
    >
      <div className="space-y-5">
        {vagueTerms.length > 0 ? (
          <div className="space-y-2.5">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <AlertTriangle className="h-3.5 w-3.5 text-[var(--tier-unclear-text)]" aria-hidden="true" />
              Flagged Subjective / Risky Terms
            </h4>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {vagueTerms.map((entry, idx) => (
                <div
                  key={`${entry.term}-${idx}`}
                  className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)]/50 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border px-2 py-0.5 font-mono text-xs font-semibold tier-unclear">
                      &ldquo;{entry.term}&rdquo;
                    </span>
                  </div>
                  <p
                    dir="auto"
                    className="mt-2 font-mono text-xs text-[var(--text-secondary)]"
                  >
                    &ldquo;{entry.quote}&rdquo;
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {entry.risk}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {decisions.length > 0 ? (
          <div className="space-y-2.5">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Scale className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
              Open Decisions Before Quoting
            </h4>
            <ul className="space-y-2">
              {decisions.map((dec) => (
                <li
                  key={dec.id}
                  className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-2.5"
                >
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{dec.topic}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {dec.whyItMatters}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
