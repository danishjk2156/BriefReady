import React from 'react';

export type EvidenceTone = 'CONFIRMED' | 'UNCLEAR' | 'IN_SCOPE' | 'GREY_AREA' | 'OUT_OF_SCOPE';

export interface EvidenceMark {
  id: string;
  start: number;
  end: number;
  tone: EvidenceTone;
}

export interface EvidenceTextProps {
  text: string;
  marks: EvidenceMark[];
  activeId?: string | null;
  className?: string;
}

const TONE_CLASS: Record<EvidenceTone, string> = {
  CONFIRMED: 'tier-confirmed',
  IN_SCOPE: 'tier-confirmed',
  UNCLEAR: 'tier-unclear',
  GREY_AREA: 'tier-unclear',
  OUT_OF_SCOPE: 'tier-danger',
};

/**
 * Renders `text` with highlighted ranges by slicing, never by injecting HTML.
 * Out-of-range or overlapping marks are skipped rather than guessed at.
 */
export function EvidenceText({ text, marks, activeId, className = '' }: EvidenceTextProps) {
  const sorted = [...marks].sort((a, b) => a.start - b.start);
  const parts: React.ReactNode[] = [];
  let cursor = 0;

  for (const mark of sorted) {
    const valid = mark.start >= cursor && mark.end > mark.start && mark.end <= text.length;
    if (!valid) continue;
    if (mark.start > cursor) parts.push(text.slice(cursor, mark.start));
    const isActive = mark.id === activeId;
    parts.push(
      <mark
        key={mark.id}
        className={`rounded border px-1 py-0.5 font-medium transition-shadow duration-300 ${TONE_CLASS[mark.tone]} ${
          isActive ? 'shadow-[0_0_0_3px_var(--brand-soft)]' : ''
        }`}
      >
        {text.slice(mark.start, mark.end)}
      </mark>
    );
    cursor = mark.end;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));

  return (
    <p dir="auto" className={`font-mono leading-[1.9] ${className}`}>
      {parts}
    </p>
  );
}
