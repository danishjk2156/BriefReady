'use client';

import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type {
  AuditItem,
  ExplicitExclusion,
  ProjectType,
  WorkspaceProject,
} from '@/types/brief';

const PROJECT_TYPE_NAMES: Record<ProjectType, string> = {
  GENERAL: 'General Website',
  PORTFOLIO_BROCHURE: 'Portfolio / Brochure',
  ECOMMERCE: 'E-Commerce Store',
  BOOKING_SERVICE: 'Booking / Service',
  SAAS_WEB_APP: 'SaaS / Web App',
  CONTENT_CMS: 'Content / CMS',
};

export interface BriefDocxViewProps {
  project: WorkspaceProject;
  changedIds: Set<string>;
  isEditing?: boolean;
  onSaveItemEdit: (itemId: string, newValue: string) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onAddExclusion: (text: string, origin?: ExplicitExclusion['origin']) => Promise<void>;
  onRemoveExclusion: (id: string) => Promise<void>;
}

export function BriefDocxView({
  project,
  changedIds,
  isEditing = true,
  onSaveItemEdit,
  onDeleteItem,
  onAddExclusion,
  onRemoveExclusion,
}: BriefDocxViewProps) {
  const { briefData } = project;
  const isLocked = project.status === 'locked' || Boolean(briefData.isLocked);
  const canEdit = isEditing && !isLocked;
  const confirmedItems = briefData.items.filter((i) => i.tier === 'CONFIRMED' && i.category !== 'TECHNICAL');
  const technicalItems = briefData.items.filter((i) => i.category === 'TECHNICAL');
  const openItems = briefData.items.filter((i) => i.tier !== 'CONFIRMED' && i.category !== 'TECHNICAL');
  const exclusions = briefData.explicitExclusions ?? [];
  const formatted = briefData.formattedDocument ?? null;

  const [viewMode, setViewMode] = useState<'formatted' | 'items'>(formatted ? 'formatted' : 'items');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftVal, setDraftVal] = useState('');
  const [addingExclusion, setAddingExclusion] = useState(false);
  const [exclusionDraft, setExclusionDraft] = useState('');

  React.useEffect(() => {
    if (formatted) {
      setViewMode('formatted');
    }
  }, [formatted?.synthesizedAt]);

  const archetypeLabel = PROJECT_TYPE_NAMES[briefData.projectType ?? 'GENERAL'] ?? 'General Website';
  const statusLabel = isLocked ? `Locked v${project.version}` : `Draft v${project.version}`;

  const objectiveText =
    project.rawMessage?.trim()
      ? project.rawMessage.trim().split(/(?<=[.!?])\s+/).slice(0, 2).join(' ')
      : null;

  const commitEdit = async (item: AuditItem) => {
    const trimmed = draftVal.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    await onSaveItemEdit(item.id, trimmed);
    setEditingId(null);
  };

  const commitExclusion = async () => {
    const trimmed = exclusionDraft.trim();
    if (!trimmed) {
      setAddingExclusion(false);
      return;
    }
    await onAddExclusion(trimmed, 'Manual Edit');
    setExclusionDraft('');
    setAddingExclusion(false);
  };

  return (
    <article className="mx-auto max-w-[660px] px-7 py-8 text-[var(--text-primary)] sm:px-10 sm:py-10">
      {/* Large Clean Serif Title & Italic Subtitle */}
      <header className="mb-8 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-editorial text-3xl font-medium tracking-tight text-[var(--text-primary)] mb-1.5">
            {project.title}
          </h1>
          <p className="font-sans text-sm italic text-[var(--text-secondary)] opacity-80">
            {archetypeLabel} · {statusLabel} · {confirmedItems.length + technicalItems.filter((i) => i.tier === 'CONFIRMED').length} confirmed, {openItems.length} open
          </p>
        </div>
        {formatted ? (
          <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('formatted')}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                viewMode === 'formatted'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Formatted Brief
            </button>
            <button
              type="button"
              onClick={() => setViewMode('items')}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                viewMode === 'items'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Edit Items
            </button>
          </div>
        ) : null}
      </header>

      {formatted && viewMode === 'formatted' ? (
        <div className="space-y-8">
          <section>
            <h2 className="font-editorial text-xl font-medium text-[var(--text-primary)] mb-3">
              1. Executive Summary
            </h2>
            <p className="font-sans text-[14.5px] leading-relaxed text-[var(--text-secondary)]">
              {formatted.executiveSummary}
            </p>
          </section>

          <section data-tour="confirmed-quote" data-explain="confirmed-scope">
            <h2 className="font-editorial text-xl font-medium text-[var(--text-primary)] mb-3">
              2. Confirmed Scope
            </h2>
            {formatted.confirmedScopeGroups.length === 0 ? (
              <p className="font-sans text-[14.5px] italic leading-relaxed text-[var(--text-muted)]">
                No confirmed scope groups yet.
              </p>
            ) : (
              <div className="space-y-5">
                {formatted.confirmedScopeGroups.map((group) => (
                  <div key={group.groupTitle}>
                    <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                      {group.groupTitle}
                    </h3>
                    <ul className="list-disc space-y-2 pl-5 text-[14.5px] leading-relaxed">
                      {group.items
                        .filter((it) => it.detail.trim() && it.detail.trim().toLowerCase() !== 'to be confirmed')
                        .map((it, idx) => {
                          const showDetail = it.detail.trim().toLowerCase() !== it.label.trim().toLowerCase();
                          return (
                            <li key={`${it.label}-${idx}`}>
                              <span className="font-medium text-[var(--text-primary)]">{it.label}</span>
                              {showDetail ? (
                                <span className="text-[var(--text-secondary)]"> — {it.detail}</span>
                              ) : null}
                              {it.isClientDelegated ? (
                                <span className="ml-2 inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-400">
                                  (Client delegated)
                                </span>
                              ) : null}
                              {it.quote ? (
                                <span className="block text-xs text-[var(--text-muted)]">
                                  &ldquo;{it.quote}&rdquo;
                                </span>
                              ) : null}
                            </li>
                          );
                        })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          {formatted.technicalRequirements.length > 0 ? (
            <section>
              <h2 className="font-editorial text-xl font-medium text-[var(--text-primary)] mb-3">
                Technical Requirements
              </h2>
              <ul className="list-disc space-y-2 pl-5 text-[14.5px] leading-relaxed">
                {formatted.technicalRequirements.map((tech, idx) => (
                  <li key={`${tech.label}-${idx}`}>
                    <span className="font-medium text-[var(--text-primary)]">{tech.label}</span>
                    <span className="text-[var(--text-secondary)]"> — {tech.detail}</span>
                    {tech.isClientDelegated ? (
                      <span className="ml-2 inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-400">
                        (Client delegated)
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section>
            <h2 className="font-editorial text-xl font-medium text-[var(--text-primary)] mb-3">
              3. Deliverables &amp; Timeline
            </h2>
            {formatted.deliverablesAndTimeline.length === 0 ? (
              <p className="font-sans text-[14.5px] italic leading-relaxed text-[var(--text-muted)]">
                Pending deliverable and timeline confirmation.
              </p>
            ) : (
              <ul className="list-disc space-y-2 pl-5 text-[14.5px] leading-relaxed">
                {formatted.deliverablesAndTimeline.map((del, idx) => (
                  <li key={`${del.label}-${idx}`}>
                    <span className="font-medium text-[var(--text-primary)]">{del.label}</span>
                    <span className="text-[var(--text-secondary)]"> — {del.detail}</span>
                    {del.isClientDelegated ? (
                      <span className="ml-2 inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-400">
                        (Client delegated)
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section data-explain="exclusions">
            <h2 className="font-editorial text-xl font-medium text-[var(--text-primary)] mb-3">
              4. Explicit Exclusions
            </h2>
            {formatted.explicitExclusions.length === 0 ? (
              <p className="font-sans text-[14.5px] italic leading-relaxed text-[var(--text-muted)]">
                No explicit exclusions added yet.
              </p>
            ) : (
              <ul className="list-disc space-y-2 pl-5 text-[14.5px] leading-relaxed text-[var(--text-secondary)]">
                {formatted.explicitExclusions.map((exc, idx) => (
                  <li key={`${exc}-${idx}`}>{exc}</li>
                ))}
              </ul>
            )}
          </section>

          {formatted.remainingOpenDecisions.length > 0 ? (
            <section data-tour="open-decisions" data-explain="open-decisions">
              <h2 className="font-editorial text-xl font-medium text-[var(--text-primary)] mb-3">
                5. Remaining Open Decisions
              </h2>
              <ul className="list-disc space-y-2 pl-5 text-[14.5px] leading-relaxed">
                {formatted.remainingOpenDecisions.map((op, idx) => (
                  <li key={`${op.label}-${idx}`}>
                    <span className="font-medium text-[var(--text-primary)]">{op.label}</span>
                    <span className="text-[var(--text-muted)]"> — {op.detail}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {formatted.clientSignOff ? (
            <section className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-500/25 dark:bg-emerald-500/10">
              <h2 className="font-editorial text-lg font-medium text-emerald-900 dark:text-emerald-200 mb-1.5">
                Client Sign-Off
              </h2>
              <p className="font-sans text-sm text-emerald-800 dark:text-emerald-300">
                Confirmed by{' '}
                <strong>{formatted.clientSignOff.signerName || 'Client'}</strong>
                {formatted.clientSignOff.signerRole ? ` (${formatted.clientSignOff.signerRole})` : ''}
                {formatted.clientSignOff.submittedAt
                  ? ` on ${new Date(formatted.clientSignOff.submittedAt).toLocaleString()}`
                  : ''}
                .
              </p>
              {formatted.clientSignOff.summaryNote ? (
                <p className="mt-1 font-sans text-xs text-emerald-700/90 dark:text-emerald-300/80">
                  {formatted.clientSignOff.summaryNote}
                </p>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : (
        <>

      {/* 1. Project Objective */}
      <section className="mt-8">
        <h2 className="font-editorial text-xl font-medium text-[var(--text-primary)] mb-3">
          1. Project Objective
        </h2>
        {objectiveText ? (
          <p className="font-sans text-[14.5px] leading-relaxed text-[var(--text-secondary)]">
            {objectiveText}
          </p>
        ) : (
          <p className="font-sans text-[14.5px] italic leading-relaxed text-[var(--text-muted)]">
            Paste a client request or dictate notes in chat to populate this scope brief.
          </p>
        )}
      </section>

      {/* 2. Confirmed Scope */}
      <section data-tour="confirmed-quote" data-explain="confirmed-scope" className="mt-8">
        <h2 className="font-editorial text-xl font-medium text-[var(--text-primary)] mb-3">
          2. Confirmed Scope
        </h2>
        {confirmedItems.length === 0 ? (
          <p className="font-sans text-[14.5px] italic leading-relaxed text-[var(--text-muted)]">
            No confirmed deliverables or requirements yet.
          </p>
        ) : (
          <ul className="list-disc space-y-2.5 pl-5 text-[14.5px] leading-relaxed">
            {confirmedItems.map((item) => {
              const isHighlighted = changedIds.has(item.id);
              const displayVal =
                item.value.trim().toLowerCase() === 'to be confirmed'
                  ? item.translatedGloss || item.verbatimQuote || item.label
                  : item.value;
              const showSeparateVal =
                displayVal.trim().toLowerCase() !== item.label.trim().toLowerCase();

              return (
                <li
                  key={item.id}
                  className={`group rounded-md transition-colors duration-300 ${
                    isHighlighted ? 'bg-[var(--brand-soft)]/50 px-2 py-0.5' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="font-medium text-[var(--text-primary)]">{item.label}</span>
                      {editingId === item.id ? (
                        <div className="mt-1.5 flex items-center gap-1.5">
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
                            className="h-8 flex-1 rounded-md border border-[var(--brand)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)] focus:outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => void commitEdit(item)}
                            className="h-8 rounded-md bg-[var(--brand)] px-3 text-xs font-medium text-[var(--on-brand)]"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <>
                          {showSeparateVal ? (
                            <span className="text-[var(--text-secondary)]"> — {displayVal}</span>
                          ) : null}
                          {item.confirmationState === 'CLIENT_DELEGATED' ? (
                            <span className="ml-2 inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-400">
                              (Client delegated)
                            </span>
                          ) : null}
                          {item.verbatimQuote ? (
                            <span className="block text-xs text-[var(--text-muted)]">
                              &ldquo;{item.verbatimQuote}&rdquo;
                            </span>
                          ) : null}
                        </>
                      )}
                    </div>

                    {canEdit && editingId !== item.id ? (
                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        <button
                          type="button"
                          aria-label={`Edit ${item.label}`}
                          onClick={() => {
                            setDraftVal(displayVal);
                            setEditingId(item.id);
                          }}
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${item.label}`}
                          onClick={() => void onDeleteItem(item.id)}
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Technical Requirements (rendered ONLY when at least one technical requirement is present) */}
      {technicalItems.length > 0 ? (
        <section className="mt-8">
          <h2 className="font-editorial text-xl font-medium text-[var(--text-primary)] mb-3">
            Technical Requirements
          </h2>
          <ul className="list-disc space-y-2.5 pl-5 text-[14.5px] leading-relaxed">
            {technicalItems.map((item) => {
              const displayVal =
                item.value.trim().toLowerCase() === 'to be confirmed'
                  ? item.translatedGloss || item.verbatimQuote || item.label
                  : item.value;
              return (
                <li key={item.id}>
                  <span className="font-medium text-[var(--text-primary)]">{item.label}</span>
                  <span className="text-[var(--text-secondary)]"> — {displayVal}</span>
                  {item.confirmationState === 'CLIENT_DELEGATED' ? (
                    <span className="ml-2 inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-400">
                      (Client delegated)
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* 3. Open Decisions */}
      <section data-tour="open-decisions" data-explain="open-decisions" className="mt-8">
        <h2 className="font-editorial text-xl font-medium text-[var(--text-primary)] mb-3">
          3. Open Decisions
        </h2>
        {openItems.length === 0 ? (
          <p className="font-sans text-[14.5px] italic leading-relaxed text-[var(--text-muted)]">
            All open decisions have been confirmed.
          </p>
        ) : (
          <ul className="list-disc space-y-2.5 pl-5 text-[14.5px] leading-relaxed">
            {openItems.map((item) => {
              const isHighlighted = changedIds.has(item.id);
              return (
                <li
                  key={item.id}
                  className={`group rounded-md transition-colors duration-300 ${
                    isHighlighted ? 'bg-[var(--brand-soft)]/50 px-2 py-0.5' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="font-medium text-[var(--text-primary)]">{item.label}</span>
                      <span className="text-[var(--text-muted)]"> — To be confirmed</span>
                      {item.verbatimQuote ? (
                        <span className="block text-xs text-[var(--text-muted)]">
                          &ldquo;{item.verbatimQuote}&rdquo;
                        </span>
                      ) : null}

                      {editingId === item.id ? (
                        <div className="mt-1.5 flex items-center gap-1.5">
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
                            placeholder={`Confirm ${item.label}…`}
                            className="h-8 flex-1 rounded-md border border-[var(--brand)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)] focus:outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => void commitEdit(item)}
                            className="h-8 rounded-md bg-[var(--brand)] px-3 text-xs font-medium text-[var(--on-brand)]"
                          >
                            Save
                          </button>
                        </div>
                      ) : null}
                    </div>

                    {canEdit && editingId !== item.id ? (
                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        <button
                          type="button"
                          aria-label={`Resolve ${item.label}`}
                          onClick={() => {
                            setDraftVal('');
                            setEditingId(item.id);
                          }}
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${item.label}`}
                          onClick={() => void onDeleteItem(item.id)}
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 4. Exclusions */}
      <section className="mt-8">
        <div className="mt-8 mb-3 flex items-center justify-between gap-2">
          <h2 className="font-editorial text-xl font-medium text-[var(--text-primary)]">
            4. Exclusions
          </h2>
          {canEdit ? (
            <button
              type="button"
              onClick={() => setAddingExclusion((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--brand)]"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              Add
            </button>
          ) : null}
        </div>

        {addingExclusion ? (
          <div className="mb-3 flex items-center gap-1.5">
            <input
              type="text"
              value={exclusionDraft}
              onChange={(e) => setExclusionDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void commitExclusion();
                } else if (e.key === 'Escape') {
                  setAddingExclusion(false);
                }
              }}
              placeholder="e.g., Automated shipping tax calculation"
              className="h-8 flex-1 rounded-md border border-[var(--brand)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)] focus:outline-none"
              autoFocus
            />
            <button
              type="button"
              onClick={() => void commitExclusion()}
              className="h-8 rounded-md bg-[var(--brand)] px-3 text-xs font-medium text-[var(--on-brand)]"
            >
              Add
            </button>
          </div>
        ) : null}

        {exclusions.length === 0 ? (
          <p className="font-sans text-[14.5px] italic leading-relaxed text-[var(--text-muted)]">
            No explicit exclusions added yet.
          </p>
        ) : (
          <ul className="list-disc space-y-2 pl-5 text-[14.5px] leading-relaxed text-[var(--text-secondary)]">
            {exclusions.map((exc) => (
              <li key={exc.id} className="group">
                <div className="flex items-start justify-between gap-2">
                  <span>{exc.text}</span>
                  {canEdit && !exc.locked ? (
                    <button
                      type="button"
                      aria-label={`Remove exclusion ${exc.text}`}
                      onClick={() => void onRemoveExclusion(exc.id)}
                      className="rounded p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
        </>
      )}
    </article>
  );
}
