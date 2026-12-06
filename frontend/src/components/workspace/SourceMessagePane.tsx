'use client';

import React from 'react';
import { FileText, Quote } from 'lucide-react';
import { getLanguageLabel } from '@/lib/i18n';

export interface SourceMessagePaneProps {
  rawMessage: string;
  detectedLanguage: string;
  activeOffset?: { start: number; end: number } | null;
  activeTier?: 'CONFIRMED' | 'UNCLEAR';
}

export function SourceMessagePane({
  rawMessage,
  detectedLanguage,
  activeOffset,
  activeTier = 'CONFIRMED',
}: SourceMessagePaneProps) {
  const hasValidRange =
    activeOffset &&
    activeOffset.start >= 0 &&
    activeOffset.end > activeOffset.start &&
    activeOffset.end <= rawMessage.length;

  const before = hasValidRange ? rawMessage.slice(0, activeOffset.start) : rawMessage;
  const highlighted = hasValidRange
    ? rawMessage.slice(activeOffset.start, activeOffset.end)
    : '';
  const after = hasValidRange ? rawMessage.slice(activeOffset.end) : '';

  const highlightClass =
    activeTier === 'UNCLEAR'
      ? 'tier-unclear rounded px-1 py-0.5 border font-medium'
      : 'tier-confirmed rounded px-1 py-0.5 border font-medium';

  return (
    <aside
      aria-label="Original client message"
      className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            Original Client Request
          </h2>
        </div>
        <span className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)]">
          {getLanguageLabel(detectedLanguage)}
        </span>
      </div>

      <p className="mb-3 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
        <Quote className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Hover or focus any audited item to trace its exact verbatim substring.
      </p>

      <div
        dir="auto"
        className="max-h-[60vh] overflow-y-auto whitespace-pre-wrap rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)]/70 p-4 font-mono text-[13px] leading-[1.7] text-[var(--text-primary)]"
      >
        {hasValidRange ? (
          <>
            <span>{before}</span>
            <mark className={highlightClass}>{highlighted}</mark>
            <span>{after}</span>
          </>
        ) : (
          rawMessage
        )}
      </div>
    </aside>
  );
}
