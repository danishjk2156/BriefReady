'use client';

import React, { useState } from 'react';
import { Calendar, Check, Info, Sparkles } from 'lucide-react';
import { VoiceInputButton } from '@/components/intake/VoiceInputButton';
import type { ClientQuestion } from '@/types/brief';

export interface ClarityQuestionCardProps {
  question: ClientQuestion;
  value: string;
  onChange: (value: string, isCustom: boolean) => void;
  delegated?: boolean;
  onToggleDelegate?: () => void;
  index?: number;
  total?: number;
  error?: string;
  clarificationHint?: string;
  enableVoice?: boolean;
  languageCode?: string;
}

const DELEGATION_COPY = {
  en: {
    button: "Leave to freelancer's discretion",
    active: "Delegated to freelancer's professional discretion — you can still change this before submitting.",
  },
  ta: {
    button: 'ஃப்ரீலான்ஸரின் விருப்பத்திற்கு விடவும்',
    active: 'ஃப்ரீலான்ஸரின் தொழில்முறை முடிவுக்கு விடப்பட்டது — சமர்ப்பிக்கும் முன் மாற்றலாம்.',
  },
  hi: {
    button: 'फ्रीलांसर के विवेक पर छोड़ें',
    active: 'फ्रीलांसर के पेशेवर विवेक पर छोड़ा गया — आप सबमिट करने से पहले इसे बदल सकते हैं।',
  },
} as const;

const OTHER_PILL_REGEX = /^other(?:\s*\(please specify\))?$/i;

export function ClarityQuestionCard({
  question,
  value,
  onChange,
  delegated = false,
  onToggleDelegate,
  index,
  total,
  error,
  clarificationHint,
  enableVoice = false,
  languageCode = 'en-US',
}: ClarityQuestionCardProps) {
  const cleanedOptions = (question.options ?? []).filter((opt, _i, arr) => {
    if (arr.length <= 1) return true;
    return !OTHER_PILL_REGEX.test(opt.trim());
  });
  const hasOptions = cleanedOptions.length > 0;
  const hasTradeOffCards = Boolean(question.optionA && question.optionB);
  const canDelegate =
    Boolean(onToggleDelegate) &&
    !hasTradeOffCards &&
    question.inputType !== 'date_picker' &&
    !/budget|price|cost|quote|fee/i.test(question.question);
  const langKey = languageCode.startsWith('ta') ? 'ta' : languageCode.startsWith('hi') ? 'hi' : 'en';
  const delegationCopy = DELEGATION_COPY[langKey];
  const extraTradeOffOptions = hasTradeOffCards
    ? cleanedOptions.filter(
        (opt) => opt !== question.optionA && opt !== question.optionB
      )
    : [];

  const [customDraft, setCustomDraft] = useState('');
  const [usingCustom, setUsingCustom] = useState(
    question.inputType === 'text' && !hasOptions && !hasTradeOffCards
  );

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
        {typeof index === 'number' && typeof total === 'number' ? (
          <span className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
            {index + 1} of {total}
          </span>
        ) : null}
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

        {hasTradeOffCards ? (
          <div
            role="radiogroup"
            aria-label={question.question}
            className="space-y-2.5"
          >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[
                { tag: 'OPTION A', text: question.optionA! },
                { tag: 'OPTION B', text: question.optionB! },
              ].map((tradeOff) => {
                const selected = isSelectedOption(tradeOff.text);
                return (
                  <button
                    key={tradeOff.tag}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => handleOptionSelect(tradeOff.text)}
                    className={`flex flex-col items-start gap-1 rounded-[10px] border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border)] bg-[var(--bg-subtle)]/70 text-[var(--text-primary)] hover:border-[var(--brand)]'
                    }`}
                  >
                    <span className="font-mono text-[10px] font-bold tracking-wider text-[var(--brand)]">
                      {tradeOff.tag}
                    </span>
                    <span className="text-sm font-medium leading-snug">{tradeOff.text}</span>
                  </button>
                );
              })}
            </div>
            {extraTradeOffOptions.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {extraTradeOffOptions.map((option) => {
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
          </div>
        ) : hasOptions ? (
          <div
            role="radiogroup"
            aria-label={question.question}
            className={
              question.inputType === 'binary_toggle'
                ? 'grid grid-cols-1 gap-2 sm:grid-cols-2'
                : 'flex flex-wrap gap-2'
            }
          >
            {cleanedOptions.map((option) => {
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

        <div className={delegated ? 'pointer-events-none opacity-45 select-none space-y-3' : 'space-y-3'}>
        {/* Mandatory Custom Text Fallback (+ Optional Voice Dictation) */}
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {question.inputType === 'text' && !hasOptions && !hasTradeOffCards
              ? 'Your confirmation'
              : 'Or write / dictate a custom answer instead:'}
          </span>
          <input
            type="text"
            dir="auto"
            disabled={delegated}
            value={delegated ? '' : usingCustom ? value : customDraft}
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

        {canDelegate ? (
          <div className="pt-1">
            <button
              type="button"
              aria-pressed={delegated}
              onClick={onToggleDelegate}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                delegated
                  ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                  : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--brand)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{delegationCopy.button}</span>
            </button>
            {delegated ? (
              <p className="mt-2 rounded-[8px] border border-[var(--brand)]/30 bg-[var(--brand-soft)]/50 px-3 py-2 text-xs text-[var(--brand)]">
                {delegationCopy.active}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {clarificationHint ? (
        <p role="alert" className="mt-2.5 rounded-[8px] border px-3 py-2 text-xs font-medium tier-unclear">
          {clarificationHint}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-[var(--danger)]">
          {error}
        </p>
      ) : null}
    </section>
  );
}
