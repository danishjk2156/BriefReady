'use client';

import React, { useState } from 'react';
import { ClarityQuestionCard } from '@/components/clarity/ClarityQuestionCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { IllustrativeTag, SectionHeading } from '@/components/landing/LandingSection';
import { DEMO_EXAMPLES } from '@/components/landing/demoData';

const EXAMPLE = DEMO_EXAMPLES[0];
const QUESTIONS = EXAMPLE.questions.filter((q) => q.id === 'wq3' || q.id === 'wq4');

const FACTS = [
  'The client sees only the decisions still open, not your whole brief.',
  'No login and no app. One link, opened on a phone.',
  'The link uses a long random token and expires after 7 days.',
  'Anything left unanswered stays unconfirmed. It is never filled in for them.',
];

interface Answer {
  value: string;
  isCustom: boolean;
}

export function ClarityShowcase() {
  const [answers, setAnswers] = useState<Record<string, Answer>>({});

  const answered = QUESTIONS.filter((q) => answers[q.id]?.value.trim());

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-12 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <div>
        <SectionHeading
          title="Clients answer on their phone. No account needed."
          lead="Send one link for everything the audit could not settle. Their answers come back labelled as coming from the Clarity Link, kept apart from your own edits."
        />
        <ul className="mt-8 space-y-3">
          {FACTS.map((fact) => (
            <li key={fact} className="flex gap-3 text-[15px] leading-[1.6] text-[var(--text-secondary)]">
              <span
                aria-hidden="true"
                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand)]"
              />
              {fact}
            </li>
          ))}
        </ul>

        <div className="mt-8 rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">What you see after they answer</p>
            <IllustrativeTag>Updates as you try the phone</IllustrativeTag>
          </div>
          {answered.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--text-muted)]">
              Answer a question on the phone and it appears here with its source.
            </p>
          ) : (
            <ul className="mt-3 space-y-2" aria-live="polite">
              {answered.map((q) => (
                <li
                  key={q.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-[var(--bg-app)] px-3 py-2 text-sm"
                >
                  <span>
                    <span className="block text-[var(--text-secondary)]">{q.question}</span>
                    <span className="block font-semibold">{answers[q.id].value}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">[Clarity Link]</span>
                    <StatusBadge tier="CONFIRMED" />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div
        role="group"
        aria-label="Illustrative client phone screen"
        className="mx-auto w-full max-w-[360px] rounded-[40px] border-[9px] border-[var(--ink)] bg-[var(--bg-app)] p-4 shadow-[var(--shadow-float)]"
      >
        <p className="font-display text-[17px] font-extrabold tracking-tight">BriefReady</p>
        <h3 className="mt-3 font-display text-[22px] font-extrabold leading-[1.2] tracking-tight">
          Let&apos;s make sure we&apos;re aligned.
        </h3>
        <p className="mt-1 text-[13px] leading-[1.5] text-[var(--text-secondary)]">
          Your responses help clarify the project details before work begins.
        </p>
        <div className="mt-4 space-y-3">
          {QUESTIONS.map((q) => (
            <ClarityQuestionCard
              key={q.id}
              question={q}
              value={answers[q.id]?.value ?? ''}
              onChange={(value, isCustom) =>
                setAnswers((prev) => ({ ...prev, [q.id]: { value, isCustom } }))
              }
            />
          ))}
        </div>
      </div>
    </div>
  );
}
