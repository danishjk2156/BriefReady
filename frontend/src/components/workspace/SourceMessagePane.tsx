'use client'

import React from 'react'
import { FileText, Quote } from 'lucide-react'
import { sliceByVerifiedOffset } from '@/lib/readiness'
import type { VerifiedOffset } from '@/types/brief'

export interface SourceMessagePaneProps {
  rawMessage: string
  detectedLanguage: string
  activeOffset?: VerifiedOffset | null
  activeTier?: 'CONFIRMED' | 'UNCLEAR'
}

export function SourceMessagePane({
  rawMessage,
  detectedLanguage,
  activeOffset,
  activeTier,
}: SourceMessagePaneProps) {
  const segments = sliceByVerifiedOffset(rawMessage, activeOffset)

  const highlightClass =
    activeTier === 'UNCLEAR'
      ? 'rounded bg-[var(--tier-unclear-bg)] px-0.5 text-[var(--tier-unclear-text)] underline decoration-amber-400/70'
      : 'rounded bg-[var(--tier-confirmed-bg)] px-0.5 text-[var(--tier-confirmed-text)] underline decoration-emerald-400/70'

  return (
    <aside
      aria-label="Original Client Request"
      className="br-surface-card flex flex-col p-5 lg:sticky lg:top-20"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[var(--brand)]" />
          <h2 className="text-[16px] font-bold text-[var(--text-primary)]">Original Request</h2>
        </div>
        <span className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-[11px] uppercase text-[var(--text-muted)]">
          {detectedLanguage}
        </span>
      </div>

      <p className="mt-2.5 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
        <Quote className="h-3.5 w-3.5 text-[var(--brand)]" />
        Hover any audit item to highlight its verbatim quote below.
      </p>

      <div
        dir="auto"
        className="mt-3 max-h-[62vh] overflow-y-auto whitespace-pre-wrap rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-4 text-[14px] leading-[1.6] text-[var(--text-primary)]"
      >
        {segments ? (
          <>
            <span>{segments.before}</span>
            <mark className={highlightClass}>{segments.highlighted}</mark>
            <span>{segments.after}</span>
          </>
        ) : (
          rawMessage
        )}
      </div>
    </aside>
  )
}
