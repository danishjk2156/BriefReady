'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  History,
  Link2,
  MessageCircle,
  Plus,
  Quote,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { apiClient } from '@/lib/apiClient';
import { copyToClipboard } from '@/lib/clipboard';
import { deriveActiveBeaconId, GuidanceBeacon } from './GuidanceBeacon';
import type {
  ActiveClarityLink,
  AuditItem,
  ClarityLinkHistoryItem,
  ClientQuestion,
  WorkspaceProject,
} from '@/types/brief';

export interface ClarifyEditorTabProps {
  project: WorkspaceProject;
  isPublishing: boolean;
  onPublishClarity: (
    questions: ClientQuestion[]
  ) => Promise<(ActiveClarityLink & { whatsAppInviteText?: string }) | null>;
  onSaveDraftAnswer?: (itemId: string, answer: string) => Promise<void>;
}

const OTHER_REGEX = /^other(?:\s*\(please specify\))?$/i;

function sanitizeOptions(opts?: string[] | null): string[] | undefined {
  if (!opts || opts.length === 0) return undefined;
  const cleaned = opts.filter((o, _idx, arr) =>
    arr.length > 1 ? !OTHER_REGEX.test(o.trim()) : true
  );
  return cleaned.length > 0 ? cleaned : undefined;
}

function ownershipMeta(item?: AuditItem): { label: string; shortLabel: string; tone: string } {
  if (!item) {
    return { label: 'Unresolved · Pending Client', shortLabel: 'Unresolved', tone: 'tier-unclear' };
  }
  if (item.confirmationState === 'CLIENT_CONFIRMED' && item.tier === 'CONFIRMED') {
    return { label: 'Client Confirmed', shortLabel: 'Confirmed', tone: 'tier-confirmed' };
  }
  if (item.confirmationState === 'CLIENT_DELEGATED') {
    return { label: 'Client Delegated', shortLabel: 'Delegated', tone: 'tier-confirmed' };
  }
  if (item.confirmationState === 'FREELANCER_ASSUMPTION') {
    return {
      label: 'Freelancer Proposed · Needs Approval',
      shortLabel: 'Draft',
      tone: 'tier-proposed',
    };
  }
  return { label: 'Unresolved · Pending Client', shortLabel: 'Unresolved', tone: 'tier-unclear' };
}

export function ClarifyEditorTab({
  project,
  isPublishing,
  onPublishClarity,
  onSaveDraftAnswer,
}: ClarifyEditorTabProps) {
  const [questions, setQuestions] = useState<ClientQuestion[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [newPillByQ, setNewPillByQ] = useState<Record<string, string>>({});
  const [draftAnswer, setDraftAnswer] = useState('');
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [publishedInvite, setPublishedInvite] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [linksHistory, setLinksHistory] = useState<ClarityLinkHistoryItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [expandedToken, setExpandedToken] = useState<string | null>(null);
  const [revokingToken, setRevokingToken] = useState<string | null>(null);
  const [copiedHistoryToken, setCopiedHistoryToken] = useState<string | null>(null);

  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);
  const isViewer = project.currentUserRole === 'viewer';
  const activeLink = project.activeClarityLink;

  const refreshHistory = useCallback(async () => {
    try {
      const list = await apiClient.listProjectClarityLinks(project.id);
      setLinksHistory(list);
    } catch {
      // ignore transient errors
    }
  }, [project.id]);

  useEffect(() => {
    void refreshHistory();
  }, [refreshHistory, project.version, project.status, activeLink?.token, activeLink?.status]);

  useEffect(() => {
    const unresolvedIds = new Set(
      project.briefData.items.filter((i) => i.tier !== 'CONFIRMED').map((i) => i.id)
    );
    const baseQs =
      unresolvedIds.size > 0
        ? project.briefData.questions.filter((q) => unresolvedIds.has(q.itemId))
        : project.briefData.questions;

    const openCollisions = (project.briefData.collisions ?? []).filter((c) => c.status === 'open');
    const colQs: ClientQuestion[] = openCollisions
      .filter((c) => !baseQs.some((q) => q.collisionId === c.id))
      .map((col) =>
        col.type === 'UNVERIFIABLE_DONE'
          ? {
              id: `q_col_${col.id.slice(0, 12)}`,
              itemId: col.clauseAId,
              priority: 'HIGH',
              question: `Define acceptance criteria for: ${col.title.replace(/^Missing pass\/fail Done criteria for\s*/i, '')}`,
              quotedContext: col.clauseAQuote ?? null,
              inputType: 'option_pills',
              options: [
                'Staging demo + mobile check signed off by Client Lead',
                'Lighthouse >= 90 & zero console errors verified by Project Owner',
              ],
              whyItMatters: col.description,
              collisionId: col.id,
            }
          : {
              id: `q_col_${col.id.slice(0, 12)}`,
              itemId: col.clauseAId,
              priority: 'HIGH',
              question: `Resolve trade-off: ${col.title}`,
              quotedContext: col.clauseAQuote ?? col.clauseBQuote ?? null,
              inputType: 'option_pills',
              options: [
                col.optionA ?? 'Option A: Prioritize original timeline & trim scope',
                col.optionB ?? 'Option B: Keep full scope & adjust launch date',
              ],
              whyItMatters: col.description,
              optionA: col.optionA ?? 'Option A: Prioritize original timeline & trim scope',
              optionB: col.optionB ?? 'Option B: Keep full scope & adjust launch date',
              collisionId: col.id,
            }
      );

    const nextQuestions = [...colQs, ...baseQs].map((q) => ({
      ...q,
      options: sanitizeOptions(q.options),
    }));
    setQuestions(nextQuestions);
    setActiveId((prev) =>
      nextQuestions.some((q) => q.id === prev) ? prev : nextQuestions[0]?.id ?? ''
    );
  }, [project.version, project.briefData.items, project.briefData.questions, project.briefData.collisions]);

  const activeQuestion = questions.find((q) => q.id === activeId) ?? questions[0] ?? null;
  const linkedItem = activeQuestion
    ? project.briefData.items.find((i) => i.id === activeQuestion.itemId)
    : undefined;
  const ownership = ownershipMeta(linkedItem);
  const evidenceQuote = activeQuestion?.quotedContext ?? linkedItem?.verbatimQuote ?? null;

  useEffect(() => {
    setDraftAnswer(
      linkedItem &&
        linkedItem.value.trim().toLowerCase() !== 'to be confirmed' &&
        linkedItem.confirmationState === 'FREELANCER_ASSUMPTION'
        ? linkedItem.value
        : ''
    );
  }, [activeQuestion?.id, linkedItem]);

  const withAddedOption = (q: ClientQuestion, rawVal: string): ClientQuestion => {
    const val = rawVal.trim();
    if (!val) return q;
    const prev = q.options ?? [];
    if (prev.includes(val)) return q;
    return {
      ...q,
      inputType: q.inputType === 'text' ? 'option_pills' : q.inputType,
      options: [...prev, val],
    };
  };

  const addOption = (qId: string) => {
    const val = (newPillByQ[qId] ?? '').trim();
    if (!val) return;
    setQuestions((prev) => prev.map((q) => (q.id === qId ? withAddedOption(q, val) : q)));
    setNewPillByQ((prev) => ({ ...prev, [qId]: '' }));
  };

  const removeOption = (qId: string, idx: number) => {
    setQuestions((prev) =>
      prev.map((q) =>
        q.id === qId
          ? { ...q, options: (q.options ?? []).filter((_, i) => i !== idx) }
          : q
      )
    );
  };

  const handleSaveFreelancerDraft = async (value: string) => {
    if (!activeQuestion || !onSaveDraftAnswer || !value.trim() || isLocked) return;
    setIsSavingDraft(true);
    try {
      await onSaveDraftAnswer(activeQuestion.itemId, value.trim());
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handlePublish = async () => {
    const flushed = questions.map((q) =>
      newPillByQ[q.id] ? withAddedOption(q, newPillByQ[q.id]!) : q
    );
    setQuestions(flushed);
    setNewPillByQ({});
    const res = await onPublishClarity(flushed);
    if (res?.whatsAppInviteText) {
      setPublishedInvite(res.whatsAppInviteText);
    }
    await refreshHistory();
  };

  const openCollisions = (project.briefData.collisions ?? []).filter((c) => c.status === 'open');

  return (
    <div className="space-y-4">
      {openCollisions.length > 0 ? (
        <div className="space-y-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-3.5">
          <p className="flex items-center gap-1.5 font-sans text-xs font-semibold text-[var(--danger)]">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Open Scope Collisions ({openCollisions.length})
          </p>
          <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
            {openCollisions.map((col) => (
              <li key={col.id}>
                <span className="font-semibold text-[var(--text-primary)]">
                  [{col.severity}] {col.title}:
                </span>{' '}
                {col.description}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Published Clarity Link Banner */}
      {activeLink ? (
        <div className="space-y-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                activeLink.status === 'SUBMITTED' ? 'tier-confirmed' : 'tier-unclear'
              }`}
            >
              Clarity Link: {activeLink.status}
            </span>
            <div className="relative inline-flex">
              <Link
                href={`/c/${activeLink.token}`}
                target="_blank"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand)] hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Client Form
              </Link>
              <GuidanceBeacon
                id="preview_clarity"
                activeBeacon={deriveActiveBeaconId(project)}
                title="Your client link is live."
                description="Share it with your client—or preview the EN / தமிழ் / हिन्दी sign-off flow yourself."
              />
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2">
            <code className="flex-1 truncate font-mono text-[11px] text-[var(--text-primary)]">
              {activeLink.url}
            </code>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={copiedUrl ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              onClick={async () => {
                if (await copyToClipboard(activeLink.url)) {
                  setCopiedUrl(true);
                  window.setTimeout(() => setCopiedUrl(false), 2000);
                }
              }}
            >
              {copiedUrl ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="w-full"
            leftIcon={copiedInvite ? <Check className="h-3.5 w-3.5" /> : <MessageCircle className="h-3.5 w-3.5" />}
            onClick={async () => {
              const txt =
                publishedInvite ??
                [
                  `Hi! Here is a Clarity Link for "${project.title}" (${questions.length} open item${questions.length === 1 ? '' : 's'} — no login required, available in English, Tamil & Hindi):`,
                  activeLink.url,
                ].join('\n');
              if (await copyToClipboard(txt)) {
                setCopiedInvite(true);
                window.setTimeout(() => setCopiedInvite(false), 2000);
              }
            }}
          >
            {copiedInvite ? 'Copied WhatsApp / Email Text' : 'Copy Client Invite Text'}
          </Button>
        </div>
      ) : null}

      {/* Clarification Header & Publish Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3.5">
        <div className="min-w-0">
          <h3 className="font-sans text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Clarification Studio ({questions.length} open item{questions.length === 1 ? '' : 's'})
          </h3>
          <p className="mt-0.5 font-sans text-[12.5px] leading-[1.5] text-[var(--text-secondary)]">
            Review one decision at a time with source evidence, propose a draft, or publish a Clarity Link.
          </p>
        </div>
        {!isLocked && !isViewer && questions.length > 0 ? (
          <Button
            variant="appPrimary"
            size="md"
            isLoading={isPublishing}
            leftIcon={<Link2 className="h-4 w-4" />}
            onClick={() => void handlePublish()}
          >
            {linksHistory.length > 0
              ? `Publish Clarity Link #${linksHistory.length + 1}`
              : 'Publish Clarity Link'}
          </Button>
        ) : null}
      </div>

      {questions.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-[12px] border border-dashed border-[var(--border)] bg-[var(--bg-surface)] p-6 text-center">
          <CheckCircle2 className="h-6 w-6 text-[var(--brand)]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            All open items are resolved
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Zero clarification questions remain. Review your brief and lock the baseline when ready.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* 1. Question Queue */}
          <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-3">
            <p className="mb-2 px-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Question Queue ({questions.length})
            </p>
            <div className="space-y-1.5" role="listbox" aria-label="Clarification question queue">
              {questions.map((q, idx) => {
                const item = project.briefData.items.find((i) => i.id === q.itemId);
                const meta = ownershipMeta(item);
                const selected = q.id === activeQuestion?.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => setActiveId(q.id)}
                    className={`flex w-full items-start justify-between gap-2 rounded-[9px] border px-3 py-2 text-left transition-colors ${
                      selected
                        ? 'border-[var(--brand)] bg-[var(--brand-soft)]/50'
                        : 'border-transparent bg-[var(--bg-canvas)] hover:border-[var(--border)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold text-[var(--brand)]">
                          Q{idx + 1}
                        </span>
                        <span
                          className={`rounded-full border px-1.5 py-0 font-mono text-[9.5px] font-semibold ${
                            q.priority === 'HIGH' ? 'tier-danger' : 'tier-unclear'
                          }`}
                        >
                          {q.priority}
                        </span>
                        {item ? (
                          <span className="truncate font-mono text-[10px] text-[var(--text-secondary)]">
                            {item.label}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-xs font-medium text-[var(--text-primary)]">
                        {q.question}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold ${meta.tone}`}
                    >
                      {meta.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Active Question Detail Workspace */}
          {activeQuestion ? (
            <div className="space-y-4 rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
              {/* Ownership & Approval State Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] font-semibold ${ownership.tone}`}
                  >
                    <UserCheck className="h-3 w-3" aria-hidden="true" />
                    {ownership.label}
                  </span>
                  {linkedItem ? (
                    <span className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                      {linkedItem.category}
                    </span>
                  ) : null}
                </div>
                {!isLocked ? (
                  <button
                    type="button"
                    aria-label="Remove active question"
                    onClick={() => {
                      const remaining = questions.filter((item) => item.id !== activeQuestion.id);
                      setQuestions(remaining);
                      setActiveId(remaining[0]?.id ?? '');
                    }}
                    className="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-3 w-3" />
                    Dismiss
                  </button>
                ) : null}
              </div>

              {/* Active Question Phrasing */}
              <div className="space-y-1.5">
                <label
                  htmlFor={`q-text-${activeQuestion.id}`}
                  className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
                >
                  Active Question
                </label>
                <textarea
                  id={`q-text-${activeQuestion.id}`}
                  rows={2}
                  disabled={isLocked}
                  value={activeQuestion.question}
                  onChange={(e) =>
                    setQuestions((prev) =>
                      prev.map((item) =>
                        item.id === activeQuestion.id
                          ? { ...item, question: e.target.value }
                          : item
                      )
                    )
                  }
                  className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-canvas)] px-3 py-2 text-sm font-medium text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-none disabled:opacity-60"
                />
              </div>

              {/* Supporting Evidence */}
              <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-canvas)] p-3">
                <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  <Quote className="h-3 w-3 text-[var(--brass)]" aria-hidden="true" />
                  Supporting Evidence
                </p>
                {evidenceQuote ? (
                  <blockquote
                    dir="auto"
                    className="mt-1.5 border-s-2 border-[var(--brass)] ps-2.5 font-mono text-xs text-[var(--text-primary)]"
                  >
                    &ldquo;{evidenceQuote}&rdquo;
                  </blockquote>
                ) : (
                  <p className="mt-1.5 font-mono text-xs italic text-[var(--text-secondary)]">
                    No source quotation — this detail was omitted from the client&apos;s original message.
                  </p>
                )}
                {activeQuestion.whyItMatters ? (
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">Why it matters:</strong>{' '}
                    {activeQuestion.whyItMatters}
                  </p>
                ) : null}
              </div>

              {/* Answer Controls (Freelancer Draft vs Client Clarity Link Options) */}
              {!isLocked && onSaveDraftAnswer ? (
                <div className="space-y-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg-canvas)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                      Record Freelancer Draft Answer
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                      Remains Draft until client confirms
                    </span>
                  </div>

                  {activeQuestion.options && activeQuestion.options.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {activeQuestion.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setDraftAnswer(opt)}
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                            draftAnswer === opt
                              ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--on-brand)]'
                              : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand)]'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <div className="flex gap-2">
                    <input
                      type={activeQuestion.inputType === 'date_picker' ? 'date' : 'text'}
                      value={draftAnswer}
                      onChange={(e) => setDraftAnswer(e.target.value)}
                      placeholder="Propose a draft answer for client approval…"
                      className="h-8 flex-1 rounded-[7px] border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-none"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      isLoading={isSavingDraft}
                      disabled={!draftAnswer.trim()}
                      onClick={() => void handleSaveFreelancerDraft(draftAnswer)}
                    >
                      Save Draft
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* Client Clarity Link Option Pills Editor */}
              {!isLocked && activeQuestion.inputType === 'option_pills' ? (
                <div className="space-y-2 border-t border-[var(--border)] pt-3">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Clarity Link Quick-Tap Options
                  </p>
                  {activeQuestion.options && activeQuestion.options.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {activeQuestion.options.map((opt, optIdx) => (
                        <span
                          key={`${activeQuestion.id}-opt-${optIdx}`}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-canvas)] px-2.5 py-0.5 text-[11px] text-[var(--text-primary)]"
                        >
                          {opt}
                          <button
                            type="button"
                            aria-label={`Remove option ${opt}`}
                            onClick={() => removeOption(activeQuestion.id, optIdx)}
                            className="text-[var(--text-secondary)] hover:text-[var(--danger)]"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : null}
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newPillByQ[activeQuestion.id] ?? ''}
                      onChange={(e) =>
                        setNewPillByQ((prev) => ({
                          ...prev,
                          [activeQuestion.id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addOption(activeQuestion.id);
                        }
                      }}
                      placeholder="Add client option pill…"
                      className="h-8 flex-1 rounded-[7px] border border-[var(--border)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<Plus className="h-3 w-3" />}
                      onClick={() => addOption(activeQuestion.id)}
                    >
                      Add Option
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      {/* Clarity Link History */}
      {linksHistory.length > 0 ? (
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)]">
          <button
            type="button"
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
          >
            <span className="inline-flex items-center gap-2 font-sans text-xs font-semibold text-[var(--text-primary)]">
              <History className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
              Clarity Link History ({linksHistory.length})
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-[var(--text-muted)] transition-transform ${
                historyOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {historyOpen ? (
            <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {linksHistory.map((item) => {
                const pillCls =
                  item.status === 'SUBMITTED'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : item.status === 'ACTIVE'
                      ? 'border-[var(--brand)]/40 bg-[var(--brand-soft)] text-[var(--brand)]'
                      : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-muted)]';
                const statusLabel =
                  item.status === 'SUBMITTED'
                    ? 'Submitted'
                    : item.status === 'ACTIVE'
                      ? 'Active'
                      : item.status === 'REVOKED'
                        ? 'Revoked'
                        : 'Expired';
                const isExpanded = expandedToken === item.token;

                return (
                  <div key={item.id} className="space-y-2 px-4 py-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="font-sans font-semibold text-[var(--text-primary)]">
                          Clarity Link #{item.roundNumber}
                        </span>
                        {item.label ? (
                          <span className="truncate text-[11px] text-[var(--text-secondary)]">
                            · {item.label}
                          </span>
                        ) : null}
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${pillCls}`}
                        >
                          {statusLabel}
                        </span>
                      </div>

                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        {item.questionCount} question{item.questionCount === 1 ? '' : 's'} ·{' '}
                        {new Date(item.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    {item.status === 'SUBMITTED' && item.signerName ? (
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Signed by <strong className="text-[var(--text-primary)]">{item.signerName}</strong>
                        {item.signerRole ? ` (${item.signerRole})` : ''}
                        {item.submittedAt ? ` · ${new Date(item.submittedAt).toLocaleString()}` : ''}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {!isViewer && item.status === 'ACTIVE' ? (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              if (await copyToClipboard(item.url)) {
                                setCopiedHistoryToken(item.token);
                                window.setTimeout(() => setCopiedHistoryToken(null), 1800);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--brand)]"
                          >
                            {copiedHistoryToken === item.token ? (
                              <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            {copiedHistoryToken === item.token ? 'Copied' : 'Copy Link'}
                          </button>
                          <Link
                            href={`/c/${item.token}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[11px] font-medium text-[var(--brand)] hover:border-[var(--brand)]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Open
                          </Link>
                          <button
                            type="button"
                            disabled={revokingToken === item.token}
                            onClick={async () => {
                              setRevokingToken(item.token);
                              try {
                                await apiClient.revokeProjectClarityLink(project.id, item.id);
                                await refreshHistory();
                              } finally {
                                setRevokingToken(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[11px] font-medium text-[var(--danger)] hover:border-[var(--danger)] disabled:opacity-50"
                          >
                            <Ban className="h-3 w-3" />
                            {revokingToken === item.token ? 'Revoking…' : 'Revoke'}
                          </button>
                        </>
                      ) : null}

                      {item.status === 'SUBMITTED' ? (
                        <>
                          <Link
                            href={`/c/${item.token}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[11px] font-medium text-[var(--brand)] hover:border-[var(--brand)]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            View Receipt
                          </Link>
                          {item.questionLabels.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => setExpandedToken(isExpanded ? null : item.token)}
                              className="text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            >
                              {isExpanded ? 'Hide questions' : 'Show questions'}
                            </button>
                          ) : null}
                        </>
                      ) : null}
                    </div>

                    {isExpanded && item.questionLabels.length > 0 ? (
                      <ul className="list-disc space-y-1 pl-4 text-[11px] text-[var(--text-secondary)]">
                        {item.questionLabels.map((ql, idx) => (
                          <li key={idx}>{ql}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
