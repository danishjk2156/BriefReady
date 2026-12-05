'use client'

import React, { useState } from 'react'
import { ArrowDown, ArrowUp, Check, Copy, Pencil, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import type { ClientQuestion } from '@/types/brief'

export interface PrioritizedQuestionsListProps {
  questions: ClientQuestion[]
  disabled?: boolean
  onEditQuestion: (id: string, text: string) => void
  onMoveQuestion?: (id: string, direction: 'up' | 'down') => void
  onCopyAll: () => void
}

const PRIORITY_STYLE: Record<ClientQuestion['priority'], string> = {
  HIGH: 'border-[var(--tier-missing-border)] bg-[var(--tier-missing-bg)] text-[var(--tier-missing-text)]',
  MEDIUM:
    'border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] text-[var(--tier-unclear-text)]',
  LOW: 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
}

export function PrioritizedQuestionsList({
  questions,
  disabled = false,
  onEditQuestion,
  onMoveQuestion,
  onCopyAll,
}: PrioritizedQuestionsListProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftText, setDraftText] = useState('')

  return (
    <Card
      title="Prioritized Client Questions"
      badge={
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Copy className="h-3.5 w-3.5" />}
          onClick={onCopyAll}
          disabled={questions.length === 0}
        >
          Copy All Questions
        </Button>
      }
    >
      {questions.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">
          No open questions remain — all extracted scope items are confirmed.
        </p>
      ) : (
        <ul className="space-y-3">
          {questions.map((q, index) => (
            <li
              key={q.id}
              className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${PRIORITY_STYLE[q.priority]}`}
                  >
                    {q.priority}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {q.inputType}
                  </span>
                </div>

                {!disabled && (
                  <div className="flex items-center gap-1">
                    {onMoveQuestion && (
                      <>
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => onMoveQuestion(q.id, 'up')}
                          aria-label="Move question up"
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === questions.length - 1}
                          onClick={() => onMoveQuestion(q.id, 'down')}
                          aria-label="Move question down"
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(q.id)
                        setDraftText(q.question)
                      }}
                      aria-label="Edit question"
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--brand)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {editingId === q.id ? (
                <div className="mt-2 space-y-2">
                  <input
                    type="text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<X className="h-3.5 w-3.5" />}
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      leftIcon={<Check className="h-3.5 w-3.5" />}
                      onClick={() => {
                        if (draftText.trim()) {
                          onEditQuestion(q.id, draftText.trim())
                          setEditingId(null)
                        }
                      }}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              ) : (
                <p dir="auto" className="mt-2 text-sm font-medium text-[var(--text-primary)]">
                  {q.question}
                </p>
              )}

              {q.quotedContext && (
                <p
                  dir="auto"
                  className="mt-2 border-l-2 border-[var(--tier-unclear-border)] pl-2.5 font-mono text-xs text-[var(--text-muted)]"
                >
                  Source context: “{q.quotedContext}”
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
