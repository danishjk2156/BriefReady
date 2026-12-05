import React from 'react'
import type { ProvenanceSource } from '@/types/brief'
import { formatIsoTimestamp } from '@/lib/readiness'

interface ProvenanceTagProps {
  source: ProvenanceSource
  timestamp?: string
}

export function ProvenanceTag({ source, timestamp }: ProvenanceTagProps) {
  const formatted = formatIsoTimestamp(timestamp)
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 font-mono text-[12px] font-medium text-[var(--text-muted)]">
      <span className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[var(--text-secondary)]">
        [{source}]
      </span>
      {formatted && <span>{formatted}</span>}
    </span>
  )
}
