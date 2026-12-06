'use client';

import React, { useMemo, useState } from 'react';
import { ClarityQuestionCard } from '@/components/clarity/ClarityQuestionCard';
import { LazyAtlas } from '@/components/atlas/LazyAtlas';
import { buildSampleAtlas } from '@/lib/atlas/sampleAtlas';
import { applyAnswer } from '@/lib/atlas/transform';
import { IllustrativeTag, SectionHeading } from '@/components/landing/LandingSection';
import { DEMO_EXAMPLES } from '@/components/landing/demoData';

const QUESTIONS = DEMO_EXAMPLES[0].questions.filter((q) => q.id === 'wq1' || q.id === 'wq2');

interface Focus {
  nodeId: string;
  nonce: number;
}

export function ClarificationDemo() {
  const base = useMemo(buildSampleAtlas, []);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [focus, setFocus] = useState<Focus | undefined>();

  const graph = useMemo(
    () =>
      Object.entries(answers).reduce(
        (current, [questionId, answer]) => (answer.trim() ? applyAnswer(current, `q:${questionId}`, answer) : current),
        base
      ),
    [answers, base]
  );

  const choose = (questionId: string, itemId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
    if (value.trim()) setFocus((prev) => ({ nodeId: `req:${itemId}`, nonce: (prev?.nonce ?? 0) + 1 }));
  };

  return (
    <div id="clarification" className="scroll-mt-24">
      <SectionHeading
        title="Ask the client only what is still open."
        lead="Every Unclear or Missing item gets a question. Pick a sample answer on the left and the matching card on the map changes to Confirmed."
      />
      <div className="mt-4">
        <IllustrativeTag>Illustrative sample, not a live result</IllustrativeTag>
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-3">
          {QUESTIONS.map((q) => (
            <ClarityQuestionCard
              key={q.id}
              question={q}
              value={answers[q.id] ?? ''}
              onChange={(value) => choose(q.id, q.itemId, value)}
            />
          ))}
          <button
            type="button"
            onClick={() => setAnswers({})}
            disabled={Object.keys(answers).length === 0}
            className="min-h-[44px] rounded-[8px] border border-[var(--border)] px-4 text-sm font-medium hover:bg-[var(--bg-subtle)] disabled:opacity-50"
          >
            Reset sample answers
          </button>
        </div>

        <LazyAtlas graph={graph} variant="hero" badge="Sample data" focusRequest={focus} />
      </div>
    </div>
  );
}
