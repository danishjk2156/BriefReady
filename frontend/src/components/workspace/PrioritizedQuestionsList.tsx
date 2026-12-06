'use client';

import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, Pencil, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { ClientQuestion, PriorityLevel } from '@/types/brief';

export interface PrioritizedQuestionsListProps {
  questions: ClientQuestion[];
  onEditQuestion: (id: string, text: string) => void;
  onCopyAll: () => void;
}

const PRIORITY_STYLE: Record<PriorityLevel, string> = {
  HIGH: 'tier-danger',
  MEDIUM: 'tier-unclear',
  LOW: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border)]',
};

export function PrioritizedQuestionsList({
  questions,
  onEditQuestion,
  onCopyAll,
}: PrioritizedQuestionsListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  return (
    <Card
      title="Prioritized Clarifying Questions"
      badge={
        questions.length > 0 ? (
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<Copy className="h-3.5 w-3.5" />}
            onClick={onCopyAll}
          >
            Copy All Questions
          </Button>
        ) : null
      }
    >
      {questions.length === 0 ? (
        <div className="flex items-center gap-2.5 rounded-[8px] border p-3.5 text-sm tier-confirmed">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>All open clarifying questions have been resolved.</span>
        </div>
      ) : (
        <ol className="space-y-3">
          {questions.map((q, idx) => {
            const isEditing = editingId === q.id;
            return (
              <li
                key={q.id}
                className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)]/40 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--text-muted)]">
                      #{idx + 1}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${PRIORITY_STYLE[q.priority]}`}
                    >
                      {q.priority}
                    </span>
                    <span className="rounded bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)] border border-[var(--border)]">
                      {q.inputType.replace('_', ' ')}
                    </span>
                  </div>
                  {!isEditing ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(q.id);
                        setDraft(q.question);
                      }}
                      aria-label="Edit question"
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>

                {isEditing ? (
                  <div className="mt-2.5 space-y-2">
                    <textarea
                      rows={2}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      className="w-full rounded-[8px] border border-[var(--brand)] bg-[var(--bg-surface)] p-2.5 text-sm text-[var(--text-primary)]"
                      autoFocus
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        leftIcon={<Check className="h-3.5 w-3.5" />}
                        onClick={() => {
                          if (draft.trim()) {
                            onEditQuestion(q.id, draft.trim());
                          }
                          setEditingId(null);
                        }}
                      >
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        leftIcon={<X className="h-3.5 w-3.5" />}
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-primary)]">
                    {q.question}
                  </p>
                )}

                {q.quotedContext ? (
                  <p
                    dir="auto"
                    className="mt-2 rounded-[6px] px-2.5 py-1.5 font-mono text-xs text-[var(--text-secondary)] quote-block-unclear"
                  >
                    Client wrote: &ldquo;{q.quotedContext}&rdquo;
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
