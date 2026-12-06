'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { copyToClipboard } from '@/lib/clipboard';
import type { ActiveClarityLink, ClientQuestion, WorkspaceProject } from '@/types/brief';

export interface ClarifyEditorTabProps {
  project: WorkspaceProject;
  isPublishing: boolean;
  onPublishClarity: (
    questions: ClientQuestion[]
  ) => Promise<(ActiveClarityLink & { whatsAppInviteText?: string }) | null>;
}

const OTHER_REGEX = /^other(?:\s*\(please specify\))?$/i;

function sanitizeOptions(opts?: string[] | null): string[] | undefined {
  if (!opts || opts.length === 0) return undefined;
  const cleaned = opts.filter((o, _idx, arr) =>
    arr.length > 1 ? !OTHER_REGEX.test(o.trim()) : true
  );
  return cleaned.length > 0 ? cleaned : undefined;
}

export function ClarifyEditorTab({
  project,
  isPublishing,
  onPublishClarity,
}: ClarifyEditorTabProps) {
  const [questions, setQuestions] = useState<ClientQuestion[]>([]);
  const [newPillByQ, setNewPillByQ] = useState<Record<string, string>>({});
  const [publishedInvite, setPublishedInvite] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);
  const activeLink = project.activeClarityLink;

  useEffect(() => {
    const unresolvedIds = new Set(
      project.briefData.items.filter((i) => i.tier !== 'CONFIRMED').map((i) => i.id)
    );
    const baseQs =
      unresolvedIds.size > 0
        ? project.briefData.questions.filter((q) => unresolvedIds.has(q.itemId))
        : project.briefData.questions;

    const openCollisions = (project.briefData.collisions ?? []).filter(
      (c) => c.status === 'open' && c.type !== 'UNVERIFIABLE_DONE'
    );
    const colQs: ClientQuestion[] = openCollisions
      .filter((c) => !baseQs.some((q) => q.collisionId === c.id))
      .map((col) => ({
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
      }));

    setQuestions(
      [...colQs, ...baseQs].map((q) => ({
        ...q,
        options: sanitizeOptions(q.options),
      }))
    );
  }, [project.version, project.briefData.items, project.briefData.questions, project.briefData.collisions]);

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
  };

  return (
    <div className="space-y-4">
      {activeLink ? (
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                activeLink.status === 'SUBMITTED' ? 'tier-confirmed' : 'tier-unclear'
              }`}
            >
              Clarity Link: {activeLink.status}
            </span>
            <Link
              href={`/c/${activeLink.token}`}
              target="_blank"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand)] hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Client Form
            </Link>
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
                  `Hi! Here is a quick 60-second Clarity Link for "${project.title}" (no login required, available in English, Tamil & Hindi):`,
                  activeLink.url,
                ].join('\n');
              if (await copyToClipboard(txt)) {
                setCopiedInvite(true);
                window.setTimeout(() => setCopiedInvite(false), 2000);
              }
            }}
          >
            {copiedInvite ? 'Copied WhatsApp / Email Text' : '1-Click Copy WhatsApp / Email Text'}
          </Button>
        </div>
      ) : null}

      <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Review Open Questions ({questions.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Edit phrasing or customize quick-tap pills, then publish in EN · தமிழ் · हिन्दी.
            </p>
          </div>
          {!isLocked && questions.length > 0 ? (
            <Button
              size="sm"
              isLoading={isPublishing}
              leftIcon={<Link2 className="h-3.5 w-3.5" />}
              onClick={() => void handlePublish()}
            >
              {activeLink?.status === 'ACTIVE' ? 'Re-Publish Link' : 'Publish & Share Clarity Link'}
            </Button>
          ) : null}
        </div>

        {questions.length === 0 ? (
          <p className="rounded-[8px] border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--text-muted)]">
            All open items are confirmed — zero Clarity Link questions remain!
          </p>
        ) : (
          <div className="space-y-3">
            {questions.map((q, idx) => (
              <div
                key={q.id}
                className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)]/40 p-3 text-xs"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                    Q{idx + 1} · {q.inputType.replace('_', ' ')}
                  </span>
                  {!isLocked ? (
                    <button
                      type="button"
                      aria-label="Remove question"
                      onClick={() => setQuestions((prev) => prev.filter((item) => item.id !== q.id))}
                      className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>

                <input
                  type="text"
                  disabled={isLocked}
                  value={q.question}
                  onChange={(e) =>
                    setQuestions((prev) =>
                      prev.map((item) =>
                        item.id === q.id ? { ...item, question: e.target.value } : item
                      )
                    )
                  }
                  className="w-full rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                />

                {q.options && q.options.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {q.options.map((opt, optIdx) => (
                      <span
                        key={`${q.id}-opt-${optIdx}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px]"
                      >
                        {opt}
                        {!isLocked ? (
                          <button
                            type="button"
                            aria-label={`Remove option ${opt}`}
                            onClick={() => removeOption(q.id, optIdx)}
                            className="text-[var(--text-muted)] hover:text-[var(--danger)]"
                          >
                            ×
                          </button>
                        ) : null}
                      </span>
                    ))}
                  </div>
                ) : null}

                {!isLocked && q.inputType === 'option_pills' ? (
                  <div className="mt-2 flex gap-1.5">
                    <input
                      type="text"
                      value={newPillByQ[q.id] ?? ''}
                      onChange={(e) =>
                        setNewPillByQ((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addOption(q.id);
                        }
                      }}
                      placeholder="Add option pill..."
                      className="h-7 flex-1 rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] px-2 text-[11px]"
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<Plus className="h-3 w-3" />}
                      onClick={() => addOption(q.id)}
                    >
                      Add Pill
                    </Button>
                  </div>
                ) : q.inputType === 'date_picker' ? (
                  <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                    Uses calendar date picker + custom note on client form.
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
