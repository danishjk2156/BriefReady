import React from 'react';
import { EvidenceText, type EvidenceMark } from '@/components/landing/EvidenceText';
import { CANONICAL_DEMO_TITLE, DEMO_EXAMPLES } from '@/components/landing/demoData';
import { IllustrativeTag, LandingSection, SectionHeading } from '@/components/landing/LandingSection';
import { Reveal } from '@/components/landing/Reveal';
import { ScopeCardDeck, type ScopeDeckCardData } from '@/components/ui/ScopeCardDeck';
import { summarizeReadiness } from '@/lib/readiness';

const PROBLEMS = [
  {
    title: 'Vague requirements',
    body: 'Words like "modern" and "simple" mean one thing to the client and another to you. Neither of you notices until the first review.',
    quote: 'make it clean and modern',
  },
  {
    title: 'Missing details',
    body: 'Who writes the copy? Which pages? Nobody asked, so each side assumed the other had it.',
    quote: 'we can sort the content later',
  },
  {
    title: 'Unverified assumptions',
    body: 'A generic summary fills gaps with plausible guesses. They read like requirements, and nobody can tell which parts the client actually said.',
    quote: null,
  },
  {
    title: 'Scope creep',
    body: 'Each "quick extra" sounds small. With nothing agreed to compare it against, none of them can be called out.',
    quote: 'can you also add a blog',
  },
  {
    title: 'Lost client decisions',
    body: 'When the client says "I thought that was included", a scrolling chat thread is all you have to point at.',
    quote: 'I thought that was included',
  },
] as const;

const EXAMPLE = DEMO_EXAMPLES[0];
const READINESS = summarizeReadiness(EXAMPLE.items);
const CONFIRMED_ITEMS = EXAMPLE.items.filter((i) => i.tier === 'CONFIRMED');
const UNCLEAR_ITEMS = EXAMPLE.items.filter((i) => i.tier === 'UNCLEAR');
const MISSING_ITEMS = EXAMPLE.items.filter((i) => i.tier === 'MISSING');

const ALL_MARKS: EvidenceMark[] = EXAMPLE.items
  .filter((item) => item.tier !== 'MISSING' && item.verifiedOffset)
  .map((item) => ({
    id: item.id,
    start: item.verifiedOffset!.start,
    end: item.verifiedOffset!.end,
    tone: item.tier === 'CONFIRMED' ? ('CONFIRMED' as const) : ('UNCLEAR' as const),
  }));

const DECK_CARDS: [ScopeDeckCardData, ScopeDeckCardData, ScopeDeckCardData] = [
  {
    id: 'tier-unclear',
    title: 'Unclear Signals',
    badge: 'Flagged',
    tone: 'amber',
    eyebrow: 'Subjective phrasing caught',
    quotes: UNCLEAR_ITEMS.map((i) => i.verbatimQuote).filter((q): q is string => Boolean(q)),
    summary: 'Subjective words are flagged for clarification rather than silently interpreted as concrete deliverables.',
    highlights: UNCLEAR_ITEMS.map((i) => `${i.label}: ${i.value}`),
    stats: [
      { label: 'Flagged', value: String(READINESS.unclearCount), icon: 'warn' },
      { label: 'Offsets', value: 'Verified', icon: 'check' },
      { label: 'Risk', value: 'High', icon: 'shield' },
      { label: 'Action', value: 'Clarify', icon: 'sparkle' },
    ],
    footerTag: 'BRIEFREADY · AUDIT',
    edition: '1/3',
  },
  {
    id: 'tier-confirmed',
    title: 'Confirmed Scope',
    badge: 'Verified',
    tone: 'teal',
    eyebrow: CANONICAL_DEMO_TITLE,
    quotes: CONFIRMED_ITEMS.map((i) => i.verbatimQuote).filter((q): q is string => Boolean(q)),
    summary: 'Each confirmed requirement links directly to an individual verified quotation from the client message.',
    highlights: CONFIRMED_ITEMS.map((i) => i.label),
    stats: [
      { label: 'Confirmed', value: String(READINESS.confirmedCount), icon: 'check' },
      { label: 'Offsets', value: 'Verified', icon: 'layers' },
      { label: 'Source', value: 'Verbatim', icon: 'file' },
      { label: 'Readiness', value: `${READINESS.score}%`, icon: 'lock' },
    ],
    footerTag: 'BRIEFREADY · AUDIT',
    edition: '2/3',
  },
  {
    id: 'tier-missing',
    title: 'Missing Details',
    badge: 'Unstated',
    tone: 'indigo',
    eyebrow: 'Explicit gap tracking',
    quote: null,
    summary: 'Important omissions that never appeared in the source message stay marked To be confirmed until answered.',
    highlights: MISSING_ITEMS.map((i) => i.label),
    stats: [
      { label: 'Missing', value: String(READINESS.missingCount), icon: 'missing' },
      { label: 'Evidence', value: 'Unstated', icon: 'shield' },
      { label: 'Questions', value: String(EXAMPLE.questions.length), icon: 'sparkle' },
      { label: 'Sign-off', value: 'Clarity Link', icon: 'lock' },
    ],
    footerTag: 'BRIEFREADY · AUDIT',
    edition: '3/3',
  },
];

function BeforeAfterDeck() {
  return (
    <div className="mt-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-2xl font-bold tracking-tight">
            One raw message, split into three verifiable cards.
          </h3>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Click any card in the deck to inspect what was confirmed, what was vague, and what was left out.
          </p>
        </div>
        <IllustrativeTag>{`Illustrative sample · ${CANONICAL_DEMO_TITLE}`}</IllustrativeTag>
      </div>

      {/* Original client message strip */}
      <div className="mt-5 rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] px-5 py-4">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
          Original Client Message
        </p>
        <div className="mt-2">
          <EvidenceText text={EXAMPLE.message} marks={ALL_MARKS} className="text-[14px]" />
        </div>
      </div>

      {/* Fanned Collectible 3-Card Deck */}
      <div className="mt-8">
        <ScopeCardDeck
          cards={DECK_CARDS}
          defaultActiveIndex={1}
          ariaLabel="Three-tier scope audit card deck"
        />
      </div>
    </div>
  );
}

export function ProblemSection() {
  return (
    <LandingSection id="problem">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <SectionHeading
          title="Scope creep starts before the first task."
          lead="Most disputes about what was agreed trace back to the first message, where everyone was in a hurry and nobody wrote anything down."
          className="lg:sticky lg:top-28 lg:self-start"
        />

        <Reveal>
          <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {PROBLEMS.map((problem) => (
              <li key={problem.title} className="py-7">
                <h3 className="font-display text-xl font-bold tracking-tight">{problem.title}</h3>
                <p className="mt-2 max-w-xl text-[15px] leading-[1.7] text-[var(--text-secondary)]">
                  {problem.body}
                </p>
                {problem.quote ? (
                  <p className="mt-3 inline-block border-s-[3px] border-[var(--tier-unclear-border)] bg-[var(--bg-subtle)] px-3 py-1.5 font-mono text-[13px] text-[var(--text-primary)]">
                    &ldquo;{problem.quote}&rdquo;
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>

      <Reveal>
        <BeforeAfterDeck />
      </Reveal>
    </LandingSection>
  );
}
