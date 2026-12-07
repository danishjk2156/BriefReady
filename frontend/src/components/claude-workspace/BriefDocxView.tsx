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
  const confirmedItems = briefData.items.filter((i) => i.tier === 'CONFIRMED');
  const openItems = briefData.items.filter((i) => i.tier !== 'CONFIRMED');
  const exclusions = briefData.explicitExclusions ?? [];

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftVal, setDraftVal] = useState('');
  const [addingExclusion, setAddingExclusion] = useState(false);
  const [exclusionDraft, setExclusionDraft] = useState('');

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
      <header className="mb-8">
        <h1 className="font-editorial text-3xl font-medium tracking-tight text-[var(--text-primary)] mb-1.5">
          {project.title}
        </h1>
        <p className="font-sans text-sm italic text-[var(--text-secondary)] opacity-80">
          {archetypeLabel} · {statusLabel} · {confirmedItems.length} confirmed, {openItems.length} open
        </p>
      </header>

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
      <section className="mt-8">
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
                            <span className="ml-2 text-xs italic text-[var(--brand)]">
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

      {/* 3. Open Decisions */}
      <section className="mt-8">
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
    </article>
  );
}
