import React from 'react';
import { CircleDashed } from 'lucide-react';
import { EvidenceText, type EvidenceMark } from '@/components/landing/EvidenceText';
import { DEMO_EXAMPLES } from '@/components/landing/demoData';
import { IllustrativeTag, LandingSection, SectionHeading } from '@/components/landing/LandingSection';
import { Reveal } from '@/components/landing/Reveal';
import { ScrollDepthStage } from '@/components/ui/ScrollDepthStage';
import { CardBody, CardContainer, CardItem } from '@/components/ui/ThreeDCard';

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
const FLAGGED: EvidenceMark[] = EXAMPLE.items
  .filter((item) => item.tier === 'UNCLEAR' && item.verifiedOffset)
  .map((item) => ({
    id: item.id,
    start: item.verifiedOffset!.start,
    end: item.verifiedOffset!.end,
    tone: 'UNCLEAR' as const,
  }));
const GAPS = EXAMPLE.items.filter((item) => item.tier === 'MISSING');

function BeforeAfter() {
  return (
    <div className="mt-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-xl font-bold tracking-tight">The same message, read two ways</h3>
        <IllustrativeTag>Illustrative sample message</IllustrativeTag>
      </div>
      <ScrollDepthStage className="mt-5">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
          <CardContainer tiltDivisor={28} containerClassName="h-full">
            <CardBody className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] p-5 shadow-sm transition-colors hover:border-[var(--text-muted)]">
              <CardItem as="p" translateZ={22} className="text-sm font-semibold">
                As it arrives
              </CardItem>
              <CardItem as="p" translateZ={30} dir="auto" className="mt-3 font-mono text-[14px] leading-[1.9]">
                {EXAMPLE.message}
              </CardItem>
              <CardItem as="p" translateZ={18} className="mt-4 text-sm text-[var(--text-secondary)]">
                It reads like a plan. Nothing says what is missing.
              </CardItem>
            </CardBody>
          </CardContainer>

          <CardContainer tiltDivisor={28} containerClassName="h-full">
            <CardBody className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] p-5 shadow-sm transition-colors hover:border-[var(--brand)]">
              <CardItem as="p" translateZ={22} className="text-sm font-semibold">
                After BriefReady reads it
              </CardItem>
              <CardItem translateZ={32} className="mt-3">
                <EvidenceText text={EXAMPLE.message} marks={FLAGGED} className="text-[14px]" />
              </CardItem>
              <CardItem translateZ={24} className="mt-4">
                <ul className="space-y-1.5" aria-label="Details the message never mentions">
                  {GAPS.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center gap-2 rounded-[10px] border border-dashed border-[var(--border)] px-3 py-2 text-sm text-[var(--text-secondary)]"
                    >
                      <CircleDashed className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        {item.label}: <span className="font-mono text-xs">To be confirmed</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </CardItem>
            </CardBody>
          </CardContainer>
        </div>
      </ScrollDepthStage>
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
        <BeforeAfter />
      </Reveal>
    </LandingSection>
  );
}
