import React from 'react'
import { Quote } from 'lucide-react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import type { ScopeDiffItem } from '@/types/brief'

interface ScopeDiffCardProps {
  item: ScopeDiffItem
}

export function ScopeDiffCard({ item }: ScopeDiffCardProps) {
  return (
    <article className="br-surface-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">{item.title}</h3>
        <StatusBadge tier={item.verdict} />
      </div>

      <p className="mt-2 text-sm text-[var(--text-secondary)]">{item.summary}</p>
      <p className="mt-1 text-xs text-[var(--text-muted)]">{item.rationale}</p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="br-quote-block border-l-[3px] border-l-amber-400 p-3">
          <p className="flex items-center gap-1 font-sans text-[11px] font-semibold uppercase text-[var(--text-muted)]">
            <Quote className="h-3 w-3" />
            New Message Quote
          </p>
          <p dir="auto" className="mt-1 text-xs text-[var(--text-primary)]">
            “{item.newMessageQuote}”
          </p>
        </div>

        <div className="br-quote-block border-l-[3px] border-l-emerald-500 p-3">
          <p className="flex items-center gap-1 font-sans text-[11px] font-semibold uppercase text-[var(--text-muted)]">
            <Quote className="h-3 w-3" />
            Locked Brief Quote
          </p>
          <p dir="auto" className="mt-1 text-xs text-[var(--text-primary)]">
            {item.lockedBriefQuote ? `“${item.lockedBriefQuote}”` : 'Not included in locked baseline.'}
          </p>
        </div>
      </div>
    </article>
  )
}
