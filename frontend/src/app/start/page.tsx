'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { OptionCard } from '@/components/onboarding/OptionCard';
import { StepProgress } from '@/components/onboarding/StepProgress';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { SOURCE_LANGUAGES } from '@/lib/i18n';
import {
  BRIEF_LANGUAGES,
  EMPTY_PREFERENCES,
  PROJECT_TYPES,
  REQUEST_SOURCES,
  WORK_ROLES,
  loadPreferences,
  savePreferences,
  type UserPreferences,
} from '@/lib/preferences';

interface StepOption {
  id: string;
  label: string;
}

type StepKey = 'role' | 'projectTypes' | 'requestSources' | 'outputLanguage';

interface StepConfig {
  key: StepKey;
  title: string;
  hint: string;
  mode: 'single' | 'multiple';
  options: readonly StepOption[];
}

const LANGUAGE_OPTIONS: StepOption[] = SOURCE_LANGUAGES.filter((l) =>
  (BRIEF_LANGUAGES as readonly string[]).includes(l.code)
).map((l) => ({ id: l.code, label: `${l.label} · ${l.nativeLabel}` }));

const STEPS: StepConfig[] = [
  {
    key: 'role',
    title: 'What best describes your work?',
    hint: 'Pick one.',
    mode: 'single',
    options: WORK_ROLES,
  },
  {
    key: 'projectTypes',
    title: 'What type of projects do you usually handle?',
    hint: 'Select all that apply.',
    mode: 'multiple',
    options: PROJECT_TYPES,
  },
  {
    key: 'requestSources',
    title: 'Where do your client requests usually arrive?',
    hint: 'Select all that apply. This only personalises your experience; nothing is connected.',
    mode: 'multiple',
    options: REQUEST_SOURCES,
  },
  {
    key: 'outputLanguage',
    title: 'Preferred brief language',
    hint: 'Questions and briefs use this language. Client messages are still auto-detected.',
    mode: 'single',
    options: LANGUAGE_OPTIONS,
  },
];

export default function StartPage() {
  const router = useRouter();
  const [answers, setAnswers] = useState<UserPreferences>(EMPTY_PREFERENCES);
  const [hasSaved, setHasSaved] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [isDone, setIsDone] = useState(false);

  useEffect(() => {
    const saved = loadPreferences();
    setAnswers(saved);
    setHasSaved(saved.completedAt !== null || saved.skipped);
  }, []);

  const step = STEPS[stepIndex];
  const isLastStep = stepIndex === STEPS.length - 1;

  const isSelected = (id: string): boolean => {
    const value = answers[step.key];
    return Array.isArray(value) ? (value as string[]).includes(id) : value === id;
  };

  const toggle = (id: string) => {
    setAnswers((prev) => {
      if (step.mode === 'single') {
        return { ...prev, [step.key]: prev[step.key] === id ? null : id };
      }
      const current = prev[step.key] as string[];
      const next = current.includes(id) ? current.filter((v) => v !== id) : [...current, id];
      return { ...prev, [step.key]: next };
    });
  };

  const skipSetup = () => {
    savePreferences({ ...answers, skipped: true });
    router.push('/new');
  };

  const finishSetup = () => {
    savePreferences({ ...answers, skipped: false, completedAt: new Date().toISOString() });
    setIsDone(true);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-app)]">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-5 sm:px-6">
        <BrandMark />
        <div className="flex items-center gap-2">
          {isDone ? null : (
            <button
              type="button"
              onClick={skipSetup}
              className="rounded-[8px] px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              Skip setup
            </button>
          )}
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 pb-16 sm:px-6">
        {isDone ? (
          <section className="step-in text-center" aria-live="polite">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </span>
            <h1 className="mt-5 font-display text-[30px] font-extrabold leading-[1.15] tracking-tight text-[var(--text-primary)]">
              Your workspace is ready.
            </h1>
            <p className="mt-3 text-[15px] leading-[1.65] text-[var(--text-secondary)]">
              Let&apos;s make your next project scope clearer.
            </p>
            <Link
              href="/new"
              className="mt-7 inline-flex h-12 items-center justify-center gap-2 rounded-[10px] bg-[var(--brand)] px-6 text-[15px] font-semibold text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
            >
              Create Your First Brief
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <p className="mt-4 text-xs text-[var(--text-muted)]">
              Preferences stay in this browser. You can edit them any time from the intake page.
            </p>
          </section>
        ) : (
          <>
            {hasSaved ? (
              <p className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm text-[var(--text-secondary)]">
                <span>Your preferences are saved. Edit them below or skip ahead.</span>
                <Link href="/new" className="font-semibold text-[var(--brand)] hover:underline">
                  Go to a new brief
                </Link>
              </p>
            ) : null}

            <StepProgress current={stepIndex + 1} total={STEPS.length} />

            <section key={step.key} className="step-in mt-8" aria-labelledby="step-title">
              <h1
                id="step-title"
                className="font-display text-[26px] font-extrabold leading-[1.2] tracking-tight text-[var(--text-primary)] sm:text-[32px]"
              >
                {step.title}
              </h1>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">{step.hint}</p>

              <div
                role={step.mode === 'single' ? 'radiogroup' : 'group'}
                aria-labelledby="step-title"
                className="mt-6 grid gap-2.5 sm:grid-cols-2"
              >
                {step.options.map((option) => (
                  <OptionCard
                    key={option.id}
                    label={option.label}
                    mode={step.mode}
                    selected={isSelected(option.id)}
                    onToggle={() => toggle(option.id)}
                  />
                ))}
              </div>
            </section>

            <div className="mt-8 flex items-center justify-between gap-3">
              <Button
                variant="ghost"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
                disabled={stepIndex === 0}
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              >
                Previous
              </Button>
              {isLastStep ? (
                <Button size="lg" onClick={finishSetup}>
                  Finish Setup
                </Button>
              ) : (
                <Button size="lg" onClick={() => setStepIndex((i) => i + 1)}>
                  Continue
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
