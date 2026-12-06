'use client';

import React, { useState } from 'react';
import { Check, ChevronDown, Pencil, Quote, ShieldAlert, Sparkles, Trash2 } from 'lucide-react';
import { ExclusionsAndDonePanel } from '@/components/workspace/ExclusionsAndDonePanel';
import type {
  AcceptanceCriterion,
  AuditItem,
  ExplicitExclusion,
  ProjectType,
  WorkspaceProject,
} from '@/types/brief';

const PROJECT_TYPE_LABELS: { value: ProjectType; label: string }[] = [
  { value: 'GENERAL', label: 'General Website' },
  { value: 'PORTFOLIO_BROCHURE', label: 'Portfolio / Brochure' },
  { value: 'ECOMMERCE', label: 'E-Commerce Store' },
  { value: 'BOOKING_SERVICE', label: 'Booking / Service' },
  { value: 'SAAS_WEB_APP', label: 'SaaS / Web App' },
  { value: 'CONTENT_CMS', label: 'Content / CMS' },
];

export interface BriefDocxViewProps {
  project: WorkspaceProject;
  changedIds: Set<string>;
  onSaveItemEdit: (itemId: string, newValue: string) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onAddExclusion: (text: string, origin?: ExplicitExclusion['origin']) => Promise<void>;
  onRemoveExclusion: (id: string) => Promise<void>;
  onSaveAcceptance: (criterion: AcceptanceCriterion) => Promise<void>;
  onChangeProjectType?: (projectType: ProjectType) => Promise<void>;
}

export function BriefDocxView({
  project,
  changedIds,
  onSaveItemEdit,
  onDeleteItem,
  onAddExclusion,
  onRemoveExclusion,
  onSaveAcceptance,
  onChangeProjectType,
}: BriefDocxViewProps) {
  const { briefData } = project;
  const isLocked = project.status === 'locked' || Boolean(briefData.isLocked);
  const confirmed = briefData.items.filter((i) => i.tier === 'CONFIRMED');
  const openItems = briefData.items.filter((i) => i.tier !== 'CONFIRMED');
  const openCollisions = (briefData.collisions ?? []).filter((c) => c.status === 'open');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftVal, setDraftVal] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const recentChanges = [...project.provenanceLogs].reverse().slice(0, 4);

  const commitEdit = async (item: AuditItem) => {
    const trimmed = draftVal.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    await onSaveItemEdit(item.id, trimmed);
    setEditingId(null);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="flex items-center justify-between rounded-[9px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2 shadow-subtle">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[var(--success)]" aria-hidden="true" />
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Live document
          </span>
          <span className="text-[10px] text-[var(--text-muted)]">Auto-saved · v{project.version}</span>
        </div>
        <span className="font-mono text-[10px] text-[var(--text-muted)]">
          {isLocked ? 'Read only' : 'Click text to edit'}
        </span>
      </div>

      {/* Paper Sheet */}
      <article className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border)] pb-4">
          <div className="space-y-1.5">
            <p className="font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              LIVE SCOPE DOCUMENT · v{project.version}
            </p>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              {project.title}
            </h2>
            {onChangeProjectType ? (
              <div className="flex items-center gap-1.5 pt-0.5">
                <label
                  htmlFor="brief-project-type"
                  className="text-[11px] text-[var(--text-muted)]"
                >
                  Archetype:
                </label>
                <select
                  id="brief-project-type"
                  disabled={isLocked}
                  value={briefData.projectType ?? 'GENERAL'}
                  onChange={(e) => void onChangeProjectType(e.target.value as ProjectType)}
                  className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] focus:border-[var(--brand)] focus:outline-none disabled:opacity-60"
                >
                  {PROJECT_TYPE_LABELS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
          <span
            className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${
              isLocked ? 'tier-confirmed' : 'tier-unclear'
            }`}
          >
            {isLocked ? 'LOCKED BASELINE' : 'DRAFT BRIEF'}
          </span>
        </div>

        {/* Section 1: Confirmed Scope */}
        <section className="mt-5 space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            1. Confirmed Scope &amp; Verbatim Citations ({confirmed.length})
          </h3>
          {confirmed.length === 0 ? (
            <p className="rounded-[8px] border border-dashed border-[var(--border)] p-3 text-xs text-[var(--text-muted)]">
              Send a client brief or instruction in chat to populate verified scope items.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]/70">
              {confirmed.map((item) => {
                const isHighlighted = changedIds.has(item.id);
                const displayVal =
                  item.value.trim().toLowerCase() === 'to be confirmed'
                    ? item.translatedGloss || item.verbatimQuote || item.label
                    : item.value;
                return (
                  <div
                    key={item.id}
                    className={`group py-3 transition-colors duration-500 ${
                      isHighlighted ? 'rounded-[6px] bg-[var(--brand-soft)]/45 px-2' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-secondary)]">
                            {item.category}
                          </span>
                          <span className="text-[13px] font-medium text-[var(--text-primary)]">
                            {item.label}
                          </span>
                          {item.confirmationState === 'CLIENT_DELEGATED' ? (
                            <span className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium tier-proposed">
                              Client Delegated
                            </span>
                          ) : item.matchStatus ? (
                            <span
                              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${
                                item.matchStatus === 'paraphrased' ? 'tier-unclear' : 'tier-confirmed'
                              }`}
                            >
                              {item.matchStatus === 'paraphrased' ? 'Paraphrased' : 'Verified'}
                            </span>
                          ) : null}
                        </div>
                        {editingId === item.id ? (
                          <div className="mt-2 flex items-center gap-1.5">
                            <input
                              type="text"
                              value={draftVal}
                              onChange={(e) => setDraftVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void commitEdit(item);
                                } else if (e.key === 'Escape') {
                                  setEditingId(null);
                                }
                              }}
                              className="h-8 flex-1 rounded-[6px] border border-[var(--brand)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-primary)]"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => void commitEdit(item)}
                              aria-label="Save edit"
                              className="inline-flex h-8 items-center gap-1 rounded-[6px] bg-[var(--brand)] px-2.5 text-xs font-medium text-[var(--on-brand)]"
                            >
                              <Check className="h-3 w-3" />
                              Save
                            </button>
                          </div>
                        ) : displayVal.trim().toLowerCase() !== item.label.trim().toLowerCase() ? (
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]">
                            {displayVal}
                          </p>
                        ) : null}
                        {item.verbatimQuote ? (
                          <p className="mt-1.5 flex items-start gap-1 font-mono text-[10px] text-[var(--text-muted)]">
                            <Quote className="mt-0.5 h-3 w-3 shrink-0" />
                            <span>
                              &ldquo;{item.verbatimQuote}&rdquo; · [{item.provenance?.source ?? 'Original Request'}]
                            </span>
                          </p>
                        ) : null}
                      </div>
                      {!isLocked && editingId !== item.id ? (
                        <div className="flex items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
                          <button
                            type="button"
                            aria-label={`Edit ${item.label}`}
                            onClick={() => {
                              setDraftVal(displayVal);
                              setEditingId(item.id);
                            }}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${item.label}`}
                            onClick={() => void onDeleteItem(item.id)}
                            className="rounded p-1 text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 2: Open Items / To Be Confirmed */}
        {openItems.length > 0 || openCollisions.length > 0 ? (
          <section className="mt-5 space-y-2 border-t border-[var(--border)] pt-4">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              2. Open Decisions &amp; Collisions ({openItems.length + openCollisions.length})
            </h3>
            {openCollisions.map((col) => (
              <div
                key={col.id}
                className={`rounded-[8px] border p-2.5 text-xs ${
                  col.severity === 'CRITICAL' ? 'tier-danger' : 'tier-unclear'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    [{col.severity}] {col.title}
                  </span>
                </div>
                <p className="mt-1 text-[11px] opacity-90">{col.description}</p>
              </div>
            ))}
            <div className="divide-y divide-[var(--border)]/70">
              {openItems.map((item) => {
                const isHighlighted = changedIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    className={`py-2.5 transition-colors duration-500 ${
                      isHighlighted ? 'rounded-[6px] bg-[var(--brand-soft)]/45 px-2' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${
                            item.tier === 'UNCLEAR' ? 'tier-unclear' : 'tier-missing'
                          }`}
                        >
                          {item.tier}
                        </span>
                        <span className="text-[13px] font-medium text-[var(--text-primary)]">
                          {item.label}
                        </span>
                      </div>
                    {!isLocked && editingId !== item.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Resolve ${item.label}`}
                          onClick={() => {
                            setDraftVal('');
                            setEditingId(item.id);
                          }}
                          className="text-[11px] font-medium text-[var(--brand)] hover:underline"
                        >
                          + Fill Answer
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${item.label}`}
                          onClick={() => void onDeleteItem(item.id)}
                          className="rounded p-1 text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                  {editingId === item.id ? (
                    <div className="mt-2 flex items-center gap-1.5">
                      <input
                        type="text"
                        value={draftVal}
                        onChange={(e) => setDraftVal(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void commitEdit(item);
                          } else if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        placeholder={`Confirm ${item.label}...`}
                        className="h-8 flex-1 rounded-[6px] border border-[var(--brand)] bg-[var(--bg-surface)] px-2 text-xs"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => void commitEdit(item)}
                        className="inline-flex h-8 items-center gap-1 rounded-[6px] bg-[var(--brand)] px-2.5 text-xs font-medium text-[var(--on-brand)]"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                      {item.value}
                      {item.verbatimQuote ? ` · "${item.verbatimQuote}"` : ''}
                    </p>
                  )}
                </div>
              );
            })}
            </div>
          </section>
        ) : null}
      </article>

      {recentChanges.length > 0 ? (
        <section className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Original → Current
            </span>
            <span className="text-[10px] text-[var(--text-muted)]">latest {recentChanges.length}</span>
          </div>
          <div className="space-y-1.5">
            {recentChanges.map((log) => {
              const isRemoved = log.newValue.startsWith('Removed:');
              const isAdded = !log.previousValue;
              return (
                <div key={`diff-${log.id}`} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-[11px]">
                  <span className={isRemoved ? 'text-[var(--danger)] line-through' : 'text-[var(--text-muted)]'}>
                    {log.previousValue ?? '—'}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">→</span>
                  <span className={isRemoved ? 'font-medium text-[var(--danger)] line-through' : isAdded ? 'font-medium text-[var(--success)]' : 'font-medium text-[var(--text-primary)]'}>
                    {isRemoved ? log.newValue.replace(/^Removed:\s*/, '') : log.newValue}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Exclusions & Pass/Fail Definition of Done */}
      <ExclusionsAndDonePanel
        items={briefData.items}
        exclusions={briefData.explicitExclusions ?? []}
        acceptanceCriteria={briefData.acceptanceCriteria ?? []}
        isLocked={isLocked}
        onAddExclusion={onAddExclusion}
        onRemoveExclusion={onRemoveExclusion}
        onSaveCriterion={onSaveAcceptance}
      />

      {/* Collapsible Provenance & Clarity Receipt */}
      <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)]">
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[var(--brand)]" />
            Provenance &amp; Client Sign-Off History ({project.provenanceLogs.length})
          </span>
          <ChevronDown
            className={`h-4 w-4 transition-transform ${showHistory ? 'rotate-180' : ''}`}
          />
        </button>
        {showHistory ? (
          <div className="max-h-56 space-y-2 overflow-y-auto border-t border-[var(--border)] p-4 text-xs">
            {project.clarityReceipt.length > 0 ? (
              <div className="mb-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)]/50 p-3">
                <p className="font-semibold text-[var(--brand)]">
                  Client Clarity Receipt ({project.clarityReceipt.length} verified answers)
                </p>
                {project.clarityReceipt.map((r) => (
                  <p key={r.questionId} className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    <strong>{r.question}</strong> → {r.englishGloss ?? r.answer}
                  </p>
                ))}
              </div>
            ) : null}
            {project.provenanceLogs.length === 0 ? (
              <p className="text-[var(--text-muted)]">No edits recorded yet.</p>
            ) : (
              [...project.provenanceLogs]
                .reverse()
                .map((log) => (
                  <div key={log.id} className="flex items-start justify-between gap-2 text-[11px]">
                    <div>
                      <span className="font-mono font-semibold text-[var(--brand)]">
                        [{log.sourceTag}]
                      </span>{' '}
                      <span className="text-[var(--text-primary)]">{log.newValue}</span>
                      {log.previousValue ? (
                        <span className="text-[var(--text-muted)]"> (was: {log.previousValue})</span>
                      ) : null}
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                      {new Date(log.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
