import React from 'react'
import { AlertCircle, HelpCircle } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import type { UnsettledDecision } from '@/types/brief'

export interface UnsettledDecisionsPanelProps {
  vagueTerms: { term: string; quote: string; risk: string }[]
  decisions: UnsettledDecision[]
}

export function UnsettledDecisionsPanel({
  vagueTerms,
  decisions,
}: UnsettledDecisionsPanelProps) {
  if (vagueTerms.length === 0 && decisions.length === 0) {
    return null
  }

  return (
    <Card
      title="Flagged Vague Terms & Unsettled Decisions"
      badge={
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {vagueTerms.length + decisions.length} risk items
        </span>
      }
    >
      <div className="space-y-4">
        {vagueTerms.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--tier-unclear-text)]">
              <AlertCircle className="h-3.5 w-3.5" />
              Subjective / Vague Language
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {vagueTerms.map((vt, idx) => (
                <div
                  key={`${vt.term}-${idx}`}
                  className="rounded-[8px] border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] p-3"
                >
                  <p className="font-mono text-xs font-bold text-[var(--tier-unclear-text)]">
                    “{vt.term}”
                  </p>
                  <p dir="auto" className="mt-1 font-mono text-[11px] text-[var(--text-primary)]">
                    From: “{vt.quote}”
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{vt.risk}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {decisions.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <HelpCircle className="h-3.5 w-3.5 text-[var(--brand)]" />
              Unsettled Decisions
            </h3>
            <ul className="space-y-2">
              {decisions.map((decision) => (
                <li
                  key={decision.id}
                  className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2.5"
                >
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {decision.topic}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {decision.whyItMatters}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  )
}
