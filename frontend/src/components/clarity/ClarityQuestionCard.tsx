'use client'

import React, { useState } from 'react'
import { Calendar } from 'lucide-react'
import type { ClientQuestion } from '@/types/brief'

export interface ClarityQuestionCardProps {
  question: ClientQuestion
  value: string
  onChange: (value: string, isCustom: boolean) => void
  error?: string
}

export function ClarityQuestionCard({
  question,
  value,
  onChange,
  error,
}: ClarityQuestionCardProps) {
  const [useCustomText, setUseCustomText] = useState(question.inputType === 'text')

  const options = question.options ?? []

  return (
    <div className="br-surface-card p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--brand)]">
          {question.priority} PRIORITY
        </span>
      </div>

      <h2 dir="auto" className="mt-2.5 text-[16px] font-semibold leading-[1.4] text-[var(--text-primary)]">
        {question.question}
      </h2>

      {question.quotedContext && (
        <blockquote
          dir="auto"
          className="br-quote-block mt-3 border-l-[3px] border-l-amber-400 px-3 py-2 text-[12px] text-[var(--text-secondary)]"
        >
          Your wording: “{question.quotedContext}”
        </blockquote>
      )}

      <div className="mt-4 space-y-3">
        {question.inputType === 'date_picker' && !useCustomText && (
          <div className="relative">
            <Calendar className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--brand)]" />
            <input
              type="date"
              value={value}
              onChange={(e) => onChange(e.target.value, false)}
              className="min-h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] py-2 pr-3 pl-10 text-sm text-[var(--text-primary)]"
            />
          </div>
        )}

        {question.inputType === 'binary_toggle' && !useCustomText && (
          <div className="grid grid-cols-2 gap-2.5">
            {['Yes', 'No'].map((choice) => {
              const selected = value === choice
              return (
                <button
                  key={choice}
                  type="button"
                  onClick={() => onChange(choice, false)}
                  className={`min-h-[44px] rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                    selected
                      ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                      : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--brand)]'
                  }`}
                >
                  {choice}
                </button>
              )
            })}
          </div>
        )}

        {question.inputType === 'option_pills' && options.length > 0 && !useCustomText && (
          <div className="flex flex-wrap gap-2">
            {options.map((opt) => {
              const selected = value === opt
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onChange(opt, false)}
                  className={`min-h-[44px] rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                    selected
                      ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                      : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--brand)]'
                  }`}
                >
                  {opt}
                </button>
              )
            })}
          </div>
        )}

        {(question.inputType === 'text' || useCustomText) && (
          <textarea
            dir="auto"
            rows={3}
            value={value}
            onChange={(e) => onChange(e.target.value, question.inputType !== 'text')}
            placeholder="Write your clarification or custom answer…"
            className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-3 text-sm text-[var(--text-primary)]"
          />
        )}

        {question.inputType !== 'text' && (
          <button
            type="button"
            onClick={() => {
              const next = !useCustomText
              setUseCustomText(next)
              onChange('', next)
            }}
            className="min-h-[36px] text-xs font-medium text-[var(--brand)] hover:underline"
          >
            {useCustomText ? 'Switch back to quick choices' : 'Prefer a custom text answer?'}
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-[var(--tier-missing-text)]">
          {error}
        </p>
      )}
    </div>
  )
}
