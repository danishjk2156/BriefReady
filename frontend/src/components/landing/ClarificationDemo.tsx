'use client';

import React, { useMemo, useState } from 'react';
import { CheckCircle2, Quote, RotateCcw, UserCheck } from 'lucide-react';
import { ClarityQuestionCard } from '@/components/clarity/ClarityQuestionCard';
import { LazyAtlas } from '@/components/atlas/LazyAtlas';
import { DEMO_EXAMPLES } from '@/components/landing/demoData';
import { IllustrativeTag, SectionHeading } from '@/components/landing/LandingSection';
import { buildSampleAtlas } from '@/lib/atlas/sampleAtlas';
import { applyAnswer } from '@/lib/atlas/transform';

const QUESTIONS = DEMO_EXAMPLES[0].questions;

interface Focus {
  nodeId: string;
  nonce: number;
}

export function ClarificationDemo() {
  const base = useMemo(buildSampleAtlas, []);
  const [activeIndex, setActiveIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [focus, setFocus] = useState<Focus | undefined>();

  const activeQuestion = QUESTIONS[activeIndex] ?? QUESTIONS[0];
  const activeAnswer = activeQuestion ? answers[activeQuestion.id] ?? '' : '';

  const graph = useMemo(
    () =>
      Object.entries(answers).reduce(
        (current, [questionId, answer]) =>
          answer.trim() ? applyAnswer(current, `q:${questionId}`, answer) : current,
        base
      ),
    [answers, base]
  );

  const selectQuestion = (index: number) => {
    setActiveIndex(index);
    const q = QUESTIONS[index];
    if (q) {
      setFocus((prev) => ({ nodeId: `req:${q.itemId}`, nonce: (prev?.nonce ?? 0) + 1 }));
    }
  };

  const choose = (questionId: string, itemId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
    if (value.trim()) {
      setFocus((prev) => ({ nodeId: `req:${itemId}`, nonce: (prev?.nonce ?? 0) + 1 }));
    }
  };

  const answeredCount = QUESTIONS.filter((q) => Boolean(answers[q.id]?.trim())).length;

  return (
    <div id="clarification" className="scroll-mt-24">
      <SectionHeading
        title="Ask the client only what is still open."
        lead="Every Unclear or Missing item enters a focused question queue with its supporting evidence. Confirm an answer and only the linked 3D node and connectors update."
      />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <IllustrativeTag>Illustrative sample, not a live result</IllustrativeTag>
        <span className="font-mono text-xs text-[var(--text-secondary)]">
          Resolved {answeredCount} of {QUESTIONS.length} open items
        </span>
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-4">
          {/* Question Queue */}
          <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-canvas)] p-3">
            <p className="mb-2 px-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Question Queue ({QUESTIONS.length})
            </p>
            <div className="space-y-1.5" role="listbox" aria-label="Sample clarification queue">
              {QUESTIONS.map((q, idx) => {
                const isAnswered = Boolean(answers[q.id]?.trim());
                const isCurrent = idx === activeIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    role="option"
                    aria-selected={isCurrent}
                    onClick={() => selectQuestion(idx)}
                    className={`flex w-full items-center justify-between gap-2 rounded-[8px] border px-3 py-2 text-left text-xs transition-colors ${
                      isCurrent
                        ? 'border-[var(--brand)] bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)]'
                        : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]/70'
                    }`}
                  >
                    <span className="truncate">
                      <span className="mr-1.5 font-mono text-[10px] font-bold text-[var(--brand)]">
                        Q{idx + 1}
                      </span>
                      {q.question}
                    </span>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold ${
                        isAnswered ? 'tier-confirmed' : 'tier-unclear'
                      }`}
                    >
                      {isAnswered ? 'Confirmed' : 'Pending'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Question + Ownership + Supporting Evidence */}
          {activeQuestion ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                  <UserCheck className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                  Approval State:
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] font-semibold ${
                    activeAnswer.trim() ? 'tier-confirmed' : 'tier-unclear'
                  }`}
                >
                  {activeAnswer.trim() ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Client Confirmed (Sample)
                    </>
                  ) : (
                    'Pending Client Confirmation'
                  )}
                </span>
              </div>

              {activeQuestion.quotedContext ? (
                <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
                  <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    <Quote className="h-3 w-3 text-[var(--brass)]" aria-hidden="true" />
                    Supporting Evidence
                  </p>
                  <p className="mt-1 font-mono text-xs text-[var(--text-primary)]">
                    &ldquo;{activeQuestion.quotedContext}&rdquo;
                  </p>
                </div>
              ) : null}

              <ClarityQuestionCard
                question={activeQuestion}
                value={activeAnswer}
                onChange={(value) => choose(activeQuestion.id, activeQuestion.itemId, value)}
              />
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setAnswers({})}
            disabled={answeredCount === 0}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand)] disabled:opacity-45"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset sample answers
          </button>
        </div>

        <LazyAtlas graph={graph} variant="hero" badge="Synced 3D Scope Atlas · Sample" focusRequest={focus} />
      </div>
    </div>
  );
}
