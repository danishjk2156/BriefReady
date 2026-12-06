'use client';

import React, { useMemo, useState } from 'react';
import { LazyAtlas } from '@/components/atlas/LazyAtlas';
import { ChangeOrderReplyCard } from '@/components/guard/ChangeOrderReplyCard';
import { EvidenceText, type EvidenceMark } from '@/components/landing/EvidenceText';
import { IllustrativeTag, SectionHeading } from '@/components/landing/LandingSection';
import { SCOPE_GUARD_DEMO } from '@/components/landing/demoData';
import { buildScopeGuardAtlas } from '@/components/landing/scopeGuardAtlas';
import { ScopeCardDeck, type ScopeDeckCardData } from '@/components/ui/ScopeCardDeck';

function marksFor(text: string, pick: (d: (typeof SCOPE_GUARD_DEMO.diffs)[number]) => string | null | undefined) {
  const marks: EvidenceMark[] = [];
  for (const diff of SCOPE_GUARD_DEMO.diffs) {
    const quote = pick(diff);
    if (!quote) continue;
    const start = text.indexOf(quote);
    if (start < 0) continue;
    marks.push({ id: diff.id, start, end: start + quote.length, tone: diff.verdict });
  }
  return marks;
}

const BASELINE_MARKS = marksFor(SCOPE_GUARD_DEMO.baseline, (d) => d.baselineQuote);
const NEW_MARKS = marksFor(SCOPE_GUARD_DEMO.newMessage, (d) => d.newMessageQuote);

const VERDICT_DECK_CARDS: [ScopeDeckCardData, ScopeDeckCardData, ScopeDeckCardData] = [
  {
    id: SCOPE_GUARD_DEMO.diffs[0].id,
    title: 'In-Scope',
    badge: 'Covered',
    tone: 'teal',
    eyebrow: SCOPE_GUARD_DEMO.diffs[0].requestedText,
    quote: SCOPE_GUARD_DEMO.diffs[0].newMessageQuote,
    summary: SCOPE_GUARD_DEMO.diffs[0].rationale,
    highlights: [`Baseline match: "${SCOPE_GUARD_DEMO.diffs[0].baselineQuote}"`],
    stats: [
      { label: 'Verdict', value: 'In-Scope', icon: 'check' },
      { label: 'Impact', value: 'None', icon: 'layers' },
      { label: 'Baseline', value: 'Matched', icon: 'lock' },
      { label: 'Action', value: 'Include', icon: 'file' },
    ],
    footerTag: 'BRIEFREADY · SCOPEGUARD',
    edition: '1/3',
  },
  {
    id: SCOPE_GUARD_DEMO.diffs[2].id,
    title: 'Out-of-Scope',
    badge: 'Blocked',
    tone: 'crimson',
    eyebrow: SCOPE_GUARD_DEMO.diffs[2].requestedText,
    quote: SCOPE_GUARD_DEMO.diffs[2].newMessageQuote,
    summary: SCOPE_GUARD_DEMO.diffs[2].rationale,
    highlights: ['No matching requirement in locked baseline'],
    stats: [
      { label: 'Verdict', value: 'Out', icon: 'shield' },
      { label: 'Impact', value: 'New Quote', icon: 'warn' },
      { label: 'Baseline', value: 'Unmatched', icon: 'missing' },
      { label: 'Action', value: 'Change Order', icon: 'file' },
    ],
    footerTag: 'BRIEFREADY · SCOPEGUARD',
    edition: '2/3',
  },
  {
    id: SCOPE_GUARD_DEMO.diffs[1].id,
    title: 'Grey Area',
    badge: 'Clarify',
    tone: 'amber',
    eyebrow: SCOPE_GUARD_DEMO.diffs[1].requestedText,
    quote: SCOPE_GUARD_DEMO.diffs[1].newMessageQuote,
    summary: SCOPE_GUARD_DEMO.diffs[1].rationale,
    highlights: [`Partial overlap: "${SCOPE_GUARD_DEMO.diffs[1].baselineQuote}"`],
    stats: [
      { label: 'Verdict', value: 'Grey Area', icon: 'warn' },
      { label: 'Impact', value: 'Estimate', icon: 'layers' },
      { label: 'Baseline', value: 'Partial', icon: 'lock' },
      { label: 'Action', value: 'Clarify', icon: 'sparkle' },
    ],
    footerTag: 'BRIEFREADY · SCOPEGUARD',
    edition: '3/3',
  },
];

type VerdictView = 'cards' | 'atlas';

export function ScopeGuardShowcase() {
  const [view, setView] = useState<VerdictView>('cards');
  const graph = useMemo(buildScopeGuardAtlas, []);

  return (
    <div id="scope-guard" className="scroll-mt-24">
      <SectionHeading
        title="After the agreement, every new request gets checked against it."
        lead="Lock the baseline, paste the client's next message, and see which parts are covered, which are unclear and which are new work. Each verdict shows the words from both sides."
      />

      <div className="mt-10 flex justify-end">
        <IllustrativeTag />
      </div>

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
          <p className="text-sm font-semibold">Locked baseline</p>
          <EvidenceText
            text={SCOPE_GUARD_DEMO.baseline}
            marks={BASELINE_MARKS}
            className="mt-3 text-[13px]"
          />
        </div>
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
          <p className="text-sm font-semibold">New client message</p>
          <EvidenceText
            text={SCOPE_GUARD_DEMO.newMessage}
            marks={NEW_MARKS}
            className="mt-3 text-[13px]"
          />
        </div>
      </div>

      <div role="group" aria-label="Verdict view" className="mt-6 inline-flex rounded-full border border-[var(--border)] p-1">
        {(['cards', 'atlas'] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={view === option}
            onClick={() => setView(option)}
            className={`min-h-[44px] rounded-full px-4 text-sm font-semibold sm:min-h-9 ${
              view === option ? 'bg-[var(--brand)] text-[var(--on-brand)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            {option === 'cards' ? 'Card Deck' : 'Scope Atlas'}
          </button>
        ))}
      </div>

      {view === 'cards' ? (
        <div className="mt-6">
          <ScopeCardDeck
            cards={VERDICT_DECK_CARDS}
            defaultActiveIndex={1}
            ariaLabel="ScopeGuard verdict card deck"
          />
        </div>
      ) : (
        <div className="mt-4">
          <LazyAtlas graph={graph} variant="section" badge="Sample data" />
        </div>
      )}

      <div className="mt-8">
        <ChangeOrderReplyCard initialReply={SCOPE_GUARD_DEMO.changeOrderReply} />
      </div>
      <p className="mt-3 text-sm text-[var(--text-muted)]">
        The reply is a draft. BriefReady never sends it for you.
      </p>
    </div>
  );
}
