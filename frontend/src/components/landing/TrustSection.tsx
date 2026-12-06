import React from 'react';
import { LandingSection, SectionHeading } from '@/components/landing/LandingSection';
import { Reveal } from '@/components/landing/Reveal';
import { ScrollDepthStage } from '@/components/ui/ScrollDepthStage';
import { CardBody, CardContainer, CardItem } from '@/components/ui/ThreeDCard';

const PIPELINE = [
  { name: 'Client message', note: 'Stored verbatim in its original language without rewriting.' },
  { name: 'Structured extraction', note: 'Gemini API (when configured) or deterministic rules map requirements, design, dependencies, risks, and gaps.' },
  { name: 'Quote verification', note: 'Every quote is verified via exact and normalized position checks; unverified claims are downgraded.' },
  { name: 'Human approval & lock', note: 'Freelancer drafts stay separate from client Clarity Link confirmations; locking enforces 409 on edits.' },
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
    body: 'Nothing is a baseline until you press Lock Baseline. Once locked, the server rejects direct edits and new Clarity Links (HTTP 409) and ScopeGuard diffs later messages against it.',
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
          <ol className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-4">
            {PIPELINE.map((step, index) => (
              <li key={step.name} className="h-full">
                <CardContainer tiltDivisor={18} containerClassName="h-full">
                  <CardBody className="rounded-[14px] border border-[var(--ink-border)] bg-[var(--ink-raised)] p-5 transition-colors hover:border-[#3E4C4F]">
                    <CardItem as="p" translateZ={24} className="font-mono text-xs text-[#2BC0AE]">
                      Stage {index + 1}
                    </CardItem>
                    <CardItem as="h3" translateZ={30} className="mt-2 font-display text-lg font-bold text-[var(--on-ink)]">
                      {step.name}
                    </CardItem>
                    <CardItem as="p" translateZ={18} className="mt-1 text-sm leading-[1.6] text-[var(--on-ink-muted)]">
                      {step.note}
                    </CardItem>
                  </CardBody>
                </CardContainer>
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
