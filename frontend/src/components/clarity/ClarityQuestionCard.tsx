'use client';

import React, { useState } from 'react';
import { Calendar, Check, Info, Sparkles } from 'lucide-react';
import { VoiceInputButton } from '@/components/intake/VoiceInputButton';
import type { ClientQuestion } from '@/types/brief';

export interface ClarityQuestionCardProps {
  question: ClientQuestion;
  value: string;
  onChange: (value: string, isCustom: boolean) => void;
  error?: string;
  enableVoice?: boolean;
  languageCode?: string;
}

export function ClarityQuestionCard({
  question,
  value,
  onChange,
  error,
  enableVoice = false,
  languageCode = 'en-US',
}: ClarityQuestionCardProps) {
  const [customDraft, setCustomDraft] = useState('');
  const [usingCustom, setUsingCustom] = useState(question.inputType === 'text');

  const isSelectedOption = (opt: string) => !usingCustom && value === opt;

  const handleOptionSelect = (opt: string) => {
    setUsingCustom(false);
    setCustomDraft('');
    onChange(opt, false);
  };

  const handleCustomChange = (next: string) => {
    setUsingCustom(true);
    setCustomDraft(next);
    onChange(next, true);
  };

  const handleDateChange = (nextDate: string) => {
    setUsingCustom(false);
    setCustomDraft('');
    onChange(nextDate, false);
  };

  return (
    <section
      className={`rounded-[12px] border bg-[var(--bg-surface)] p-5 ${
        error ? 'border-[var(--danger)]' : 'border-[var(--border)]'
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
            question.priority === 'HIGH'
              ? 'tier-danger'
              : question.priority === 'MEDIUM'
              ? 'tier-unclear'
              : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
          }`}
        >
          {question.priority} PRIORITY
        </span>
        {question.isFollowUp ? (
          <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tier-proposed">
            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
            FOLLOW-UP
          </span>
        ) : null}
        {question.deferred ? (
          <span className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tier-missing">
            LEFT UNDECIDED
          </span>
        ) : null}
      </div>

      <h2 className="text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
        {question.question}
      </h2>

      {question.whyItMatters ? (
        <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-[var(--text-primary)]">Why it matters: </strong>
            {question.whyItMatters}
          </span>
        </p>
      ) : null}

      {question.quotedContext ? (
        <div className="mt-3 rounded-[8px] px-3 py-2 quote-block-unclear">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
            Your original message
          </p>
          <p dir="auto" className="mt-0.5 font-mono text-xs text-[var(--text-primary)]">
            &ldquo;{question.quotedContext}&rdquo;
          </p>
        </div>
      ) : null}

      <div className="mt-4 space-y-3">
        {question.inputType === 'date_picker' ? (
          <label className="flex flex-col gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <Calendar className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
              Select exact target date
            </span>
            <input
              type="date"
              value={!usingCustom ? value : ''}
              onChange={(e) => handleDateChange(e.target.value)}
              className="min-h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
            />
          </label>
        ) : null}

        {(question.inputType === 'option_pills' || question.inputType === 'binary_toggle') &&
        question.options &&
        question.options.length > 0 ? (
          <div
            role="radiogroup"
            aria-label={question.question}
            className={
              question.inputType === 'binary_toggle'
                ? 'grid grid-cols-1 gap-2 sm:grid-cols-2'
                : 'flex flex-wrap gap-2'
            }
          >
            {question.options.map((option) => {
              const selected = isSelectedOption(option);
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => handleOptionSelect(option)}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border px-4 py-2 text-left text-sm font-medium transition-colors ${
                    selected
                      ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--on-brand)]'
                      : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--brand)]'
                  }`}
                >
                  {selected ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
                  <span>{option}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Mandatory Custom Text Fallback (+ Optional Voice Dictation) */}
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {question.inputType === 'text'
              ? 'Your confirmation'
              : 'Or write / dictate a custom answer instead:'}
          </span>
          <input
            type="text"
            dir="auto"
            value={usingCustom ? value : customDraft}
            onChange={(e) => handleCustomChange(e.target.value)}
            placeholder="Type your exact preference..."
            className="min-h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </label>
        {enableVoice ? (
          <div className="pt-0.5">
            <VoiceInputButton
              languageCode={languageCode}
              maxDurationSec={30}
              onTranscript={(text, isFinal) => {
                if (!isFinal) return;
                const base = usingCustom ? value : customDraft;
                const sep = base.trim() ? ' ' : '';
                handleCustomChange(`${base}${sep}${text}`);
              }}
            />
          </div>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-[var(--danger)]">
          {error}
        </p>
      ) : null}
    </section>
  );
}
