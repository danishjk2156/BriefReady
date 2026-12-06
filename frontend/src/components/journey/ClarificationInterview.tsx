'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Link2,
  Lock,
} from 'lucide-react';
import { ClarityQuestionCard } from '@/components/clarity/ClarityQuestionCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { orderQuestions } from '@/lib/journey/questions';
import type { AuditItem, ClientQuestion } from '@/types/brief';

export interface ClarificationInterviewProps {
  questions: ClientQuestion[];
  items?: AuditItem[];
  isLocked: boolean;
  languageCode?: string;
  /** Resolves once the freelancer draft answer is stored (and follow-ups fetched). */
  onSave: (itemId: string, value: string) => Promise<void>;
  /** Marks the question explicitly undecided without fabricating an answer. */
  onLeaveUndecided?: (itemId: string) => Promise<void>;
  onFocusItem: (itemId: string) => void;
  onHighlightEvidence?: (item: AuditItem | null) => void;
  onAskClient: () => void;
  onCopyQuestion: (question: ClientQuestion) => void;
}

/**
 * Adaptive one-at-a-time clarification interview in priority order.
 * Freelancer answers are stored as Proposed Drafts — never falsely marked Client-Confirmed.
 */
export function ClarificationInterview({
  questions,
  items = [],
  isLocked,
  languageCode = 'en-US',
  onSave,
  onLeaveUndecided,
  onFocusItem,
  onHighlightEvidence,
  onAskClient,
  onCopyQuestion,
}: ClarificationInterviewProps) {
  const ordered = useMemo(() => {
    const sorted = orderQuestions(questions);
    // Keep non-deferred questions ahead of deferred ones, and follow-ups up front
    return [...sorted].sort((a, b) => {
      if (Boolean(a.deferred) !== Boolean(b.deferred)) return a.deferred ? 1 : -1;
      if (Boolean(a.isFollowUp) !== Boolean(b.isFollowUp)) return a.isFollowUp ? -1 : 1;
      return 0;
    });
  }, [questions]);

  const [index, setIndex] = useState(0);
  const [value, setValue] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeferring, setIsDeferring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const position = Math.min(index, Math.max(ordered.length - 1, 0));
  const current = ordered[position] ?? null;
  const currentId = current?.id ?? null;
  const currentItemId = current?.itemId ?? null;
  const relatedItem = useMemo(
    () => (currentItemId ? items.find((i) => i.id === currentItemId) ?? null : null),
    [items, currentItemId]
  );
  const first = useRef(true);
  const panel = useRef<HTMLDivElement>(null);

  // Sync active question with the 3D Atlas camera and verbatim source highlighting.
  useEffect(() => {
    setValue('');
    setError(null);
    onHighlightEvidence?.(relatedItem);
    if (first.current) {
      first.current = false;
      return;
    }
    if (currentItemId) onFocusItem(currentItemId);
    // onFocusItem & onHighlightEvidence are fresh closures each render; question id is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId]);

  const whyItMatters = useMemo(() => {
    if (!relatedItem) return 'Clarifying this removes hidden assumptions before work starts.';
    if (relatedItem.tier === 'UNCLEAR') {
      return relatedItem.vagueTerm
        ? `Replaces vague phrasing (“${relatedItem.vagueTerm}”) with an explicit, verifiable decision.`
        : `Turns an ambiguous statement (${relatedItem.value}) into a clear baseline item.`;
    }
    if (relatedItem.tier === 'MISSING') {
      return `The original request did not specify "${relatedItem.label}". Clarifying prevents rework later.`;
    }
    return `Refines ${relatedItem.label} without altering client-verified evidence.`;
  }, [relatedItem]);

  const move = (step: number) => setIndex((position + step + ordered.length) % ordered.length);

  const save = async () => {
    if (!current || !value.trim()) return;
    setIsSaving(true);
    setError(null);
    try {
      await onSave(current.itemId, value.trim());
      panel.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The answer could not be saved.');
    } finally {
      setIsSaving(false);
    }
  };

  const leaveUndecided = async () => {
    if (!current || !onLeaveUndecided) return;
    setIsDeferring(true);
    setError(null);
    try {
      await onLeaveUndecided(current.itemId);
      if (ordered.length > 1) move(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not defer question.');
    } finally {
      setIsDeferring(false);
    }
  };

  return (
    <div id="interview" ref={panel} tabIndex={-1} className="scroll-mt-24 focus:outline-none">
      <Card title="Adaptive Clarification Interview">
        {current ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-xs text-[var(--text-muted)]" aria-live="polite">
                Question {position + 1} of {ordered.length}
              </p>
              <button
                type="button"
                onClick={() => onFocusItem(current.itemId)}
                className="font-mono text-[11px] font-medium text-[var(--brand)] hover:underline"
              >
                Focus in 3D Atlas
              </button>
            </div>

            {relatedItem ? (
              <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-tertiary)]">
                    {relatedItem.category}
                  </span>
                  <span className="font-medium text-[var(--text-primary)]">{relatedItem.label}</span>
                </div>
                {relatedItem.verbatimQuote ? (
                  <p className="mt-1.5 border-s-2 border-[var(--tier-unclear-border)] ps-2.5 font-mono text-[11px] text-[var(--text-primary)]">
                    &ldquo;{relatedItem.verbatimQuote}&rdquo;
                  </p>
                ) : (
                  <p className="mt-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                    Not mentioned in original request
                  </p>
                )}
                <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">
                  <strong className="font-semibold text-[var(--text-primary)]">Why it matters:</strong>{' '}
                  {whyItMatters}
                </p>
              </div>
            ) : null}

            <ClarityQuestionCard
              key={current.id}
              question={current}
              value={value}
              onChange={(v) => setValue(v)}
              enableVoice={!isLocked}
              languageCode={languageCode}
            />

            {isLocked ? (
              <p className="flex items-start gap-2 rounded-[8px] border p-2.5 text-xs tier-unclear">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Baseline locked. Answering is disabled on this brief.
              </p>
            ) : null}

            {error ? (
              <p role="alert" className="rounded-[8px] border p-2.5 text-xs font-medium tier-danger">
                {error} Your answer is still in the box. Press Save Draft Answer to retry.
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                isLoading={isSaving}
                disabled={isLocked || !value.trim()}
                onClick={() => void save()}
              >
                Save Draft Answer
              </Button>
              {onLeaveUndecided ? (
                <Button
                  size="sm"
                  variant="secondary"
                  isLoading={isDeferring}
                  disabled={isLocked}
                  leftIcon={<Clock className="h-3.5 w-3.5" />}
                  onClick={() => void leaveUndecided()}
                >
                  Leave undecided
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                disabled={ordered.length < 2}
                leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                onClick={() => move(-1)}
              >
                Prev
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={ordered.length < 2}
                leftIcon={<ChevronRight className="h-3.5 w-3.5" />}
                onClick={() => move(1)}
              >
                Skip
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
                disabled={isLocked}
                leftIcon={<Link2 className="h-3.5 w-3.5" />}
                onClick={onAskClient}
              >
                Ask client via Clarity Link
              </Button>
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<Copy className="h-3.5 w-3.5" />}
                onClick={() => onCopyQuestion(current)}
              >
                Copy question
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-[8px] border p-3.5 text-sm tier-confirmed">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>All open clarifying questions have been addressed.</span>
          </div>
        )}

        <p className="mt-4 border-t border-[var(--border)] pt-3 text-xs leading-relaxed text-[var(--text-muted)]">
          Answers saved here are recorded as <strong className="text-[var(--text-secondary)]">Freelancer Drafts (Proposed)</strong> and never marked client-confirmed until verified via Clarity Link. Contextual follow-ups appear automatically when a detail still needs grounding.
        </p>
      </Card>
    </div>
  );
}
