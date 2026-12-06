import React from 'react';
import { LandingSection, SectionHeading } from '@/components/landing/LandingSection';
import { Reveal } from '@/components/landing/Reveal';
import { ScrollDepthStage } from '@/components/ui/ScrollDepthStage';
import { ScopeCollectibleCard, type ScopeDeckCardData } from '@/components/ui/ScopeCardDeck';

const PIPELINE_CARDS: ScopeDeckCardData[] = [
  {
    id: 'stage-1',
    title: 'Client Message',
    badge: 'Stage 01',
    tone: 'teal',
    eyebrow: 'Verbatim Intake',
    summary: 'Stored exactly as written in its original language without rewriting or silent assumptions.',
    stats: [
      { label: 'Rewrite', value: 'None', icon: 'shield' },
      { label: 'Languages', value: 'EN·TA·HI', icon: 'file' },
      { label: 'Inputs', value: 'Text·Voice', icon: 'sparkle' },
      { label: 'OCR', value: 'PDF·Img', icon: 'layers' },
    ],
    footerTag: 'BRIEFREADY · PIPELINE',
    edition: '1/4',
  },
  {
    id: 'stage-2',
    title: 'Structured Map',
    badge: 'Stage 02',
    tone: 'indigo',
    eyebrow: 'Deterministic Extraction',
    summary: 'Structured extraction maps deliverables, constraints, dates, responsibilities, and explicit gaps for human review.',
    stats: [
      { label: 'Structure', value: 'Strict', icon: 'check' },
      { label: 'Layout', value: '3D Atlas', icon: 'layers' },
      { label: 'Validation', value: 'Verified', icon: 'shield' },
      { label: 'Gaps', value: 'Flagged', icon: 'missing' },
    ],
    footerTag: 'BRIEFREADY · PIPELINE',
    edition: '2/4',
  },
  {
    id: 'stage-3',
    title: 'Quote Proof',
    badge: 'Stage 03',
    tone: 'amber',
    eyebrow: 'Offset Verifier',
    summary: 'Every quote is checked against exact character offsets; unverified claims are downgraded.',
    stats: [
      { label: 'Check', value: 'Exact', icon: 'check' },
      { label: 'Fallback', value: 'Downgrade', icon: 'warn' },
      { label: 'Offsets', value: 'Indexed', icon: 'file' },
      { label: 'Server', value: 'Verified', icon: 'shield' },
    ],
    footerTag: 'BRIEFREADY · PIPELINE',
    edition: '3/4',
  },
  {
    id: 'stage-4',
    title: 'Lock & Guard',
    badge: 'Stage 04',
    tone: 'teal',
    eyebrow: 'Baseline Seal',
    summary: 'Freelancer drafts stay distinct from client Clarity Link approvals; locking protects the agreed baseline from unreviewed edits.',
    stats: [
      { label: 'Lock', value: 'Protected', icon: 'lock' },
      { label: 'Link', value: '7-Day', icon: 'sparkle' },
      { label: 'Log', value: 'Append', icon: 'layers' },
      { label: 'Guard', value: 'Active', icon: 'shield' },
    ],
    footerTag: 'BRIEFREADY · PIPELINE',
    edition: '4/4',
  },
];

const GUARANTEES = [
  {
    title: 'Exact source evidence',
    body: 'Every requirement carries the client\'s own words, and the original message stays beside it, unedited.',
  },
  {
    title: 'Deterministic verification',
    body: 'A quote only counts if it is verified in the message at an exact character offset. Unverified claims are never passed through as Confirmed.',
  },
  {
    title: 'Server-enforced Baseline Lock',
    body: 'Nothing becomes an approved baseline until you press Lock Baseline. Once locked, direct edits and new Clarity Links are blocked on the server while ScopeGuard compares later requests against the locked baseline.',
  },
  {
    title: 'Append-only decision history',
    body: 'Every extraction, freelancer draft, undecided deferral, Clarity Link answer, baseline lock, and ScopeGuard check is logged with timestamps and previous values.',
  },
];

export function TrustSection() {
  return (
    <LandingSection id="trust" tone="ink">
      <SectionHeading
        tone="ink"
        title="Every requirement should have evidence. Every item should say where it came from."
        lead="The analysis proposes. A position check and a person decide. It does not claim to be right; it shows its working so you can tell."
      />

      <ScrollDepthStage className="mt-12">
        <Reveal>
          <ol className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PIPELINE_CARDS.map((card) => (
              <li key={card.id} className="h-full">
                <ScopeCollectibleCard card={card} compact className="h-full" />
              </li>
            ))}
          </ol>

          <ul className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 md:grid-cols-2">
            {GUARANTEES.map((item) => (
              <li key={item.title} className="border-t border-[var(--ink-border)] pt-5">
                <h3 className="font-display text-lg font-bold text-[var(--on-ink)]">{item.title}</h3>
                <p className="mt-1.5 max-w-md text-[15px] leading-[1.65] text-[var(--on-ink-muted)]">
                  {item.body}
                </p>
              </li>
            ))}
          </ul>

          <p className="mt-12 max-w-2xl rounded-[14px] border border-[var(--ink-border)] p-5 text-[15px] leading-[1.65] text-[var(--on-ink-muted)]">
            BriefReady can misread a message. When it is unsure, it marks the item Unclear instead of
            guessing, and nothing counts as confirmed until there is a quote, a client answer or your
            own labelled edit behind it.
          </p>
        </Reveal>
      </ScrollDepthStage>
    </LandingSection>
  );
}
