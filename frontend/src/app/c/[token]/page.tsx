'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, Globe, List, ShieldCheck } from 'lucide-react';
import { ClarityQuestionCard } from '@/components/clarity/ClarityQuestionCard';
import { ChangeOrderSignOff } from '@/components/clarity/ChangeOrderSignOff';
import { ExpiredLinkView } from '@/components/clarity/ExpiredLinkView';
import { ReceiptSummary } from '@/components/clarity/ReceiptSummary';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { useToast } from '@/components/ui/Toast';
import { ApiError, apiClient } from '@/lib/apiClient';
import type {
  ClarityLanguage,
  ClarityLinkLoadResponse,
  ClarityReceiptEntry,
  ClientQuestion,
} from '@/types/brief';

const CLIENT_LANGS: { code: ClarityLanguage; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'தமிழ் (Tamil)' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
];

export default function ClarityLinkPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;
  const { showToast } = useToast();

  const [data, setData] = useState<ClarityLinkLoadResponse | null>(null);
  const [activeLang, setActiveLang] = useState<ClarityLanguage>('en');
  const [isLoading, setIsLoading] = useState(true);
  const [isExpired, setIsExpired] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [answers, setAnswers] = useState<
    Record<string, { value: string; isCustom: boolean; delegated?: boolean }>
  >({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [clarificationHints, setClarificationHints] = useState<Record<string, string>>({});
  const [signerName, setSignerName] = useState('');
  const [signerRole, setSignerRole] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [showAllMode, setShowAllMode] = useState(false);
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    submittedAt: string;
    receipt: ClarityReceiptEntry[];
    signerName?: string | null;
    signerRole?: string | null;
  } | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      try {
        const res = await apiClient.getClarityLink(token);
        if (cancelled) return;
        setData(res);
        if (res.outputLanguage === 'ta' || res.outputLanguage === 'hi' || res.outputLanguage === 'en') {
          setActiveLang(res.outputLanguage);
        }
        if (res.status === 'SUBMITTED' && res.receipt) {
          setSubmittedReceipt({
            submittedAt: res.submittedAt ?? new Date().toISOString(),
            receipt: res.receipt,
            signerName: res.signerName ?? null,
            signerRole: res.signerRole ?? null,
          });
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 410 || err.status === 404)) {
          setIsExpired(true);
        } else {
          setLoadError(err instanceof Error ? err.message : 'Unable to load Clarity Link.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const displayQuestions = useMemo<ClientQuestion[]>(() => {
    if (!data) return [];
    const variants = data.translations?.[activeLang];
    if (!variants || variants.length === 0) return data.questions;
    const byId = new Map(variants.map((v) => [v.id, v]));
    const byItem = new Map(variants.map((v) => [v.itemId, v]));
    return data.questions.map((q) => {
      const tr = byId.get(q.id) ?? byItem.get(q.itemId);
      if (!tr) return q;
      return {
        ...q,
        question: tr.question || q.question,
        options: tr.options?.length ? tr.options : q.options,
      };
    });
  }, [data, activeLang]);

  const handleAnswerChange = (questionId: string, value: string, isCustom: boolean) => {
    setAnswers((prev) => ({ ...prev, [questionId]: { value, isCustom, delegated: false } }));
    setFieldErrors((prev) => {
      if (!prev[questionId]) return prev;
      const copy = { ...prev };
      delete copy[questionId];
      return copy;
    });
  };

  const handleToggleDelegate = (questionId: string) => {
    setAnswers((prev) => {
      const currentlyDelegated = Boolean(prev[questionId]?.delegated);
      if (currentlyDelegated) {
        return { ...prev, [questionId]: { value: '', isCustom: false, delegated: false } };
      }
      return {
        ...prev,
        [questionId]: {
          value: "Delegated to freelancer's professional discretion",
          isCustom: false,
          delegated: true,
        },
      };
    });
    setFieldErrors((prev) => {
      if (!prev[questionId]) return prev;
      const copy = { ...prev };
      delete copy[questionId];
      return copy;
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!data || !token) return;

    const nextErrors: Record<string, string> = {};
    const payloadAnswers: {
      questionId: string;
      itemId: string;
      value: string;
      answer: string;
      isCustom: boolean;
      delegatedToFreelancer?: boolean;
      language: ClarityLanguage;
    }[] = [];

    for (const q of displayQuestions) {
      const entry = answers[q.id];
      const val = entry?.value.trim() ?? '';
      const isDelegated = Boolean(entry?.delegated);
      if (!val && !isDelegated) {
        nextErrors[q.id] = 'Please pick an option or enter a brief custom note.';
      } else {
        payloadAnswers.push({
          questionId: q.id,
          itemId: q.itemId,
          value: isDelegated ? "Delegated to freelancer's professional discretion" : val,
          answer: isDelegated ? "Delegated to freelancer's professional discretion" : val,
          isCustom: isDelegated ? false : Boolean(entry?.isCustom),
          delegatedToFreelancer: isDelegated,
          language: activeLang,
        });
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      const firstMissingIdx = displayQuestions.findIndex((q) => Boolean(nextErrors[q.id]));
      if (firstMissingIdx >= 0) setStepIndex(firstMissingIdx);
      showToast('Please confirm all open items before submitting.', 'error');
      return;
    }

    if (!signerName.trim() || !signerRole.trim() || !acknowledged) {
      showToast(
        'Please enter your Full Name, Role / Decision-Maker, and check the scope alignment box.',
        'error'
      );
      return;
    }

    setClarificationHints({});
    setIsSubmitting(true);
    try {
      const res = await apiClient.submitClarityLink(token, {
        answers: payloadAnswers,
        signerName: signerName.trim(),
        signerRole: signerRole.trim(),
        acknowledged: true,
        requireSignOff: true,
      });
      if (res.status === 'needs_clarification') {
        const hints: Record<string, string> = {};
        for (const f of res.flaggedFields ?? []) {
          hints[f.questionId ?? f.itemId] = f.reason;
        }
        setClarificationHints(hints);
        const firstFlagIdx = displayQuestions.findIndex(
          (q) => Boolean(hints[q.id] || hints[q.itemId])
        );
        if (firstFlagIdx >= 0) setStepIndex(firstFlagIdx);
        showToast(
          'One or more custom notes still look ambiguous — please clarify highlighted fields.',
          'error'
        );
        return;
      }
      setSubmittedReceipt({
        submittedAt: res.submittedAt ?? new Date().toISOString(),
        receipt: res.receipt ?? [],
        signerName: res.signerName ?? signerName.trim(),
        signerRole: res.signerRole ?? signerRole.trim(),
      });
      showToast('Confirmations saved! Your freelancer workspace has been updated.', 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 410) {
        setIsExpired(true);
      } else if (err instanceof ApiError && err.status === 409) {
        try {
          const latest = await apiClient.getClarityLink(token);
          setData(latest);
          if (latest.status === 'SUBMITTED' && latest.receipt) {
            setSubmittedReceipt({
              submittedAt: latest.submittedAt ?? new Date().toISOString(),
              receipt: latest.receipt,
              signerName: latest.signerName ?? null,
              signerRole: latest.signerRole ?? null,
            });
          }
        } catch {
          showToast('This Clarity Link has already been submitted and closed.', 'info');
        }
      } else {
        showToast(err instanceof Error ? err.message : 'Failed to submit answers.', 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[640px] px-4 py-8 sm:py-10">
      {isLoading ? (
        <div className="space-y-4">
          <div className="skeleton-shimmer h-28 rounded-[12px]" />
          <div className="skeleton-shimmer h-44 rounded-[12px]" />
          <div className="skeleton-shimmer h-44 rounded-[12px]" />
        </div>
      ) : isExpired ? (
        <ExpiredLinkView />
      ) : loadError || !data ? (
        <Card className="p-6 text-center">
          <p className="text-sm font-medium text-[var(--danger)]">
            {loadError ?? 'Unable to load Clarity Link.'}
          </p>
        </Card>
      ) : data.linkType === 'change_order' ? (
        <ChangeOrderSignOff
          token={token}
          data={data}
          initialLang={activeLang}
          onExpired={() => setIsExpired(true)}
        />
      ) : submittedReceipt ? (
        <ReceiptSummary
          briefTitle={data.briefTitle}
          submittedAt={submittedReceipt.submittedAt}
          receipt={submittedReceipt.receipt}
          signerName={submittedReceipt.signerName}
          signerRole={submittedReceipt.signerRole}
          language={activeLang}
        />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <header className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5 font-mono font-medium text-[var(--brand)]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                NO-LOGIN CLARITY LINK
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {data.questions.length} open item
                {data.questions.length === 1 ? '' : 's'} to confirm
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-bold leading-snug text-[var(--text-primary)]">
              {data.briefTitle}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              Please confirm these remaining scope details so we can lock your quote with zero
              surprises. Every question accepts a quick tap or your own custom note.
            </p>
            {data.translations ? (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[var(--text-muted)]">
                  <Globe className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                  View &amp; answer in:
                </span>
                <div role="group" aria-label="Clarity Link language" className="flex flex-wrap gap-1.5">
                  {CLIENT_LANGS.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      aria-pressed={activeLang === lang.code}
                      onClick={() => setActiveLang(lang.code)}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                        activeLang === lang.code
                          ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--on-brand)]'
                          : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--brand)]'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {displayQuestions.length > 0 ? (() => {
              const answeredCount = displayQuestions.filter(
                (q) => Boolean(answers[q.id]?.value?.trim())
              ).length;
              const pct = Math.round((answeredCount / displayQuestions.length) * 100);
              return (
                <div className="mt-4 space-y-1.5 border-t border-[var(--border)] pt-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text-secondary)]">
                      Answered {answeredCount} of {displayQuestions.length}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[var(--brand)]">
                      {pct}%
                    </span>
                  </div>
                  <ProgressBar value={pct} label={`Answered ${answeredCount} of ${displayQuestions.length}`} />
                </div>
              );
            })() : null}
          </header>

          {displayQuestions.length === 0 ? (
            <Card>
              <p className="text-sm text-[var(--text-secondary)]">
                All scope items for this project have already been confirmed!
              </p>
            </Card>
          ) : (
            <div className="space-y-4 pb-12">
              {/* Mobile-First One-Question-at-a-Time Step Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs">
                <span className="font-mono text-[11px] font-medium text-[var(--text-secondary)]">
                  {showAllMode
                    ? `All ${displayQuestions.length} questions`
                    : stepIndex < displayQuestions.length
                      ? `Question ${stepIndex + 1} of ${displayQuestions.length}`
                      : 'Final step · Client Sign-Off'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllMode((v) => !v)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--bg-canvas)] px-2.5 text-[11.5px] font-medium text-[var(--text-primary)] hover:border-[var(--brand)]"
                >
                  <List className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                  {showAllMode ? 'One at a time' : 'Review all'}
                </button>
              </div>

              {showAllMode ? (
                <div className="space-y-4">
                  {displayQuestions.map((question, idx) => (
                    <ClarityQuestionCard
                      key={`${question.id}-${activeLang}`}
                      question={question}
                      index={idx}
                      total={displayQuestions.length}
                      value={answers[question.id]?.value ?? ''}
                      delegated={Boolean(answers[question.id]?.delegated)}
                      onToggleDelegate={() => handleToggleDelegate(question.id)}
                      onChange={(val, isCustom) => handleAnswerChange(question.id, val, isCustom)}
                      languageCode={activeLang === 'ta' ? 'ta-IN' : activeLang === 'hi' ? 'hi-IN' : 'en-US'}
                      error={fieldErrors[question.id]}
                      clarificationHint={clarificationHints[question.id]}
                    />
                  ))}
                </div>
              ) : stepIndex < displayQuestions.length ? (
                (() => {
                  const activeQuestion = displayQuestions[stepIndex];
                  const isCurrentAnswered = Boolean(
                    answers[activeQuestion.id]?.value?.trim() ||
                      answers[activeQuestion.id]?.delegated
                  );
                  return (
                    <div className="space-y-4">
                      <ClarityQuestionCard
                        key={`${activeQuestion.id}-${activeLang}`}
                        question={activeQuestion}
                        index={stepIndex}
                        total={displayQuestions.length}
                        value={answers[activeQuestion.id]?.value ?? ''}
                        delegated={Boolean(answers[activeQuestion.id]?.delegated)}
                        onToggleDelegate={() => handleToggleDelegate(activeQuestion.id)}
                        onChange={(val, isCustom) =>
                          handleAnswerChange(activeQuestion.id, val, isCustom)
                        }
                        languageCode={
                          activeLang === 'ta' ? 'ta-IN' : activeLang === 'hi' ? 'hi-IN' : 'en-US'
                        }
                        error={fieldErrors[activeQuestion.id]}
                        clarificationHint={clarificationHints[activeQuestion.id]}
                      />

                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          disabled={stepIndex === 0}
                          onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--brand)] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                          Previous
                        </button>

                        <Button
                          type="button"
                          size="lg"
                          onClick={() => setStepIndex((i) => Math.min(displayQuestions.length, i + 1))}
                          className="min-h-[44px] gap-1.5"
                        >
                          <span>
                            {stepIndex === displayQuestions.length - 1
                              ? isCurrentAnswered
                                ? 'Continue to Sign-Off'
                                : 'Review Sign-Off'
                              : 'Next Question'}
                          </span>
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  );
                })()
              ) : null}

              {showAllMode || stepIndex >= displayQuestions.length ? (
                <>
                  <Card title="Sign-Off Attestation" className="space-y-3">
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                      Your responses will be saved as{' '}
                      <strong className="text-[var(--text-primary)]">Client-Confirmed</strong>{' '}
                      decisions with a read-only timestamped receipt.
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="block space-y-1 text-xs">
                        <span className="font-semibold text-[var(--text-primary)]">
                          Confirmed by (Full Name) *
                        </span>
                        <input
                          type="text"
                          required
                          value={signerName}
                          onChange={(e) => setSignerName(e.target.value)}
                          placeholder="e.g., Maya Patel"
                          className="min-h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                        />
                      </label>
                      <label className="block space-y-1 text-xs">
                        <span className="font-semibold text-[var(--text-primary)]">
                          Role / Decision-Maker *
                        </span>
                        <input
                          type="text"
                          required
                          value={signerRole}
                          onChange={(e) => setSignerRole(e.target.value)}
                          placeholder="e.g., Founder / Owner"
                          className="min-h-[44px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                        />
                      </label>
                    </div>
                    <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={acknowledged}
                        onChange={(e) => setAcknowledged(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-[var(--border)] accent-[var(--brand)]"
                      />
                      <span>
                        I confirm these answers represent an <strong>Aligned Scope Baseline</strong>{' '}
                        (practical project alignment — not a formal legal contract).
                      </span>
                    </label>
                  </Card>

                  <div className="flex flex-col gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-4 shadow-subtle sm:flex-row sm:items-center sm:justify-between">
                    {!showAllMode ? (
                      <button
                        type="button"
                        onClick={() => setStepIndex(Math.max(0, displayQuestions.length - 1))}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg-canvas)] px-4 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand)]"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        Back to Questions
                      </button>
                    ) : null}
                    <Button
                      type="submit"
                      size="lg"
                      isLoading={isSubmitting}
                      leftIcon={<CheckCircle2 className="h-4 w-4" />}
                      className="min-h-[46px] flex-1"
                    >
                      Confirm &amp; Lock Scope Answers
                    </Button>
                  </div>
                </>
              ) : null}
            </div>
          )}
        </form>
      )}
    </div>
  );
}
