'use client'

import React, { useState } from 'react'
import { History } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { ProvenanceTag } from '@/components/ui/ProvenanceTag'
import { StatusBadge } from '@/components/ui/StatusBadge'
import type { AuditItem, ProvenanceSource } from '@/types/brief'

interface ProvenanceTrailTabProps {
  items: AuditItem[]
}

const SOURCE_FILTERS: Array<'ALL' | ProvenanceSource> = [
  'ALL',
  'Original Request',
  'Clarity Link',
  'Manual Edit',
  'Change Order',
]

export function ProvenanceTrailTab({ items }: ProvenanceTrailTabProps) {
  const [filter, setFilter] = useState<'ALL' | ProvenanceSource>('ALL')

  const filtered = items.filter(
    (item) => filter === 'ALL' || item.provenance.source === filter
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {SOURCE_FILTERS.map((source) => (
          <button
            key={source}
            type="button"
            onClick={() => setFilter(source)}
            className={`rounded-full border px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
              filter === source
                ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
            }`}
          >
            {source}
          </button>
        ))}
      </div>

      <Card
        title="Immutable Provenance Trail"
        badge={
          <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--text-muted)]">
            <History className="h-3.5 w-3.5 text-[var(--brand)]" />
            {filtered.length} entries
          </span>
        }
      >
        {filtered.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            No items match the selected provenance origin filter.
          </p>
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                      {item.category}
                    </span>
                    <StatusBadge tier={item.tier} />
                  </div>
                  <ProvenanceTag
                    source={item.provenance.source}
                    timestamp={item.provenance.timestamp}
                  />
                </div>
                <h3 className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                  {item.label}
                </h3>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{item.value}</p>
                {item.verbatimQuote && (
                  <p dir="auto" className="mt-2 font-mono text-xs text-[var(--text-muted)]">
                    “{item.verbatimQuote}”
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
