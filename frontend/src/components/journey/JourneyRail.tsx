import React from 'react';
import Link from 'next/link';
import { Check, ChevronRight } from 'lucide-react';
import { currentStepId, deriveJourney, JOURNEY_PHASES } from '@/lib/journey/steps';
import type { BriefDetail } from '@/types/brief';

export interface JourneyRailProps {
  brief: BriefDetail | null;
}

/**
 * Streamlined 5-phase horizontal progress stepper derived cleanly from `deriveJourney(brief)`.
 * Keeps the workspace calm and readable in a single horizontal bar instead of 14 scattered pills.
 */
export function JourneyRail({ brief }: JourneyRailProps) {
  const steps = deriveJourney(brief);
  const activeStep = currentStepId(steps);

  const phases = JOURNEY_PHASES.map((phase, idx) => {
    const group = steps.filter((s) => s.phase === phase);
    const required = group.filter((s) => !s.optional);
    const done = required.length > 0 && required.every((s) => s.done);
    const isCurrent = group.some((s) => s.id === activeStep);
    const primaryHref =
      group.find((s) => s.id === activeStep && s.href)?.href ??
      group.find((s) => s.href)?.href;
    const summary =
      group.find((s) => s.id === activeStep)?.detail ??
      group.find((s) => s.detail && s.id !== 'saved')?.detail ??
      null;

    return { phase, num: idx + 1, done, isCurrent, href: primaryHref, summary };
  });

  return (
    <nav
      aria-label="Project journey"
      className="mb-5 overflow-x-auto rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2"
    >
      <ol className="flex items-center gap-1.5 sm:gap-2">
        {phases.map((p, idx) => {
          const badgeClass = p.done
            ? 'bg-[var(--tier-confirmed-bg)] text-[var(--tier-confirmed-text)] border-[var(--tier-confirmed-border)]'
            : p.isCurrent
            ? 'bg-[var(--brand)] text-[var(--on-brand)] border-[var(--brand)]'
            : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border)]';

          const content = (
            <span
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-[8px] px-2.5 py-1.5 max-md:min-h-11 text-xs font-semibold transition-colors ${
                p.isCurrent
                  ? 'bg-[var(--brand-soft)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] font-bold ${badgeClass}`}
              >
                {p.done ? <Check className="h-3 w-3" aria-hidden="true" /> : p.num}
              </span>
              <span>{p.phase}</span>
              {p.summary ? (
                <span className="hidden font-mono text-[10px] font-normal text-[var(--text-muted)] xl:inline">
                  · {p.summary}
                </span>
              ) : null}
            </span>
          );

          return (
            <React.Fragment key={p.phase}>
              <li className="shrink-0">
                {p.href ? (
                  <Link href={p.href} aria-current={p.isCurrent ? 'step' : undefined}>
                    {content}
                  </Link>
                ) : (
                  <span aria-current={p.isCurrent ? 'step' : undefined}>{content}</span>
                )}
              </li>
              {idx < phases.length - 1 ? (
                <li aria-hidden="true" className="shrink-0 text-[var(--border)]">
                  <ChevronRight className="h-3.5 w-3.5" />
                </li>
              ) : null}
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
