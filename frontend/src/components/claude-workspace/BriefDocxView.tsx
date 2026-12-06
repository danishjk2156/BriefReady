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

type BriefGroupKey =
  | 'deliverables'
  | 'features'
  | 'payments'
  | 'integrations'
  | 'design'
  | 'operations';

const BRIEF_GROUP_ORDER: { key: BriefGroupKey; title: string }[] = [
  { key: 'deliverables', title: '1. Deliverables' },
  { key: 'features', title: '2. Features' },
  { key: 'payments', title: '3. Payments' },
  { key: 'integrations', title: '4. Integrations' },
  { key: 'design', title: '5. Design' },
  { key: 'operations', title: '6. Operations and Constraints' },
];

function classifyBriefGroup(item: AuditItem): BriefGroupKey {
  const haystack = `${item.label} ${item.value} ${item.verbatimQuote ?? ''}`.toLowerCase();
  if (/(payment|razorpay|stripe|upi|checkout|billing|gateway|invoice|card\s+pay)/.test(haystack)) {
    return 'payments';
  }
  if (/(integrat|webhook|crm|whatsapp\s+api|mailchimp|analytics|smtp|third[-\s]?party|api\b)/.test(haystack)) {
    return 'integrations';
  }
  if (item.category === 'DESIGN' || /\b(design|theme|dark\s+mode|brand|typography|colour|color|aesthetic|ui\/ux)\b/.test(haystack)) {
    return 'design';
  }
  if (item.category === 'DELIVERABLE') return 'deliverables';
  if (item.category === 'FEATURE') return 'features';
  return 'operations';
}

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
  const allItems = briefData.items;
  const openCollisions = (briefData.collisions ?? []).filter((c) => c.status === 'open');

  const groupedSections = BRIEF_GROUP_ORDER.map((group) => ({
    ...group,
    items: allItems.filter((item) => classifyBriefGroup(item) === group.key),
  })).filter((group) => group.items.length > 0);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftVal, setDraftVal] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [showFileDetails, setShowFileDetails] = useState(false);
  const recentChanges = [...project.provenanceLogs].reverse().slice(0, 4);
  const exportFilename = `${
    project.title
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'BriefReady_Scope'
  }_Brief.docx`;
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

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {/* Editorial Paper Sheet */}
      <article className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] p-5 shadow-[0_6px_24px_rgba(36,26,23,0.04)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-5">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-[var(--brand)]">
                Scope Brief · v{project.version}
              </p>
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                <Check className="h-2.5 w-2.5 text-[var(--brand)]" aria-hidden="true" />
                Auto-saved
              </span>
            </div>
            <h2 className="font-editorial text-[26px] font-medium leading-[1.08] tracking-[-0.02em] text-[var(--text-primary)] sm:text-[30px]">
              {project.title}
            </h2>
            <div className="flex flex-wrap items-center gap-3 pt-0.5">
              {onChangeProjectType ? (
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="brief-project-type"
                    className="font-sans text-[11.5px] font-medium text-[var(--text-muted)]"
                  >
                    Archetype:
                  </label>
                  <select
                    id="brief-project-type"
                    disabled={isLocked}
                    value={briefData.projectType ?? 'GENERAL'}
                    onChange={(e) => void onChangeProjectType(e.target.value as ProjectType)}
                    className="rounded-full border border-[var(--border)] bg-[var(--bg-canvas)] px-2.5 py-0.5 font-sans text-[11.5px] font-medium text-[var(--text-secondary)] focus:border-[var(--brand)] focus:outline-none disabled:opacity-60"
                  >
                    {PROJECT_TYPE_LABELS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <button
                type="button"
                aria-expanded={showFileDetails}
                onClick={() => setShowFileDetails((v) => !v)}
                className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <span>File details</span>
                <ChevronDown
                  className={`h-3 w-3 transition-transform ${showFileDetails ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>
            {showFileDetails ? (
              <p className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-[11px] text-[var(--text-secondary)]">
                Export filename: {exportFilename}
              </p>
            ) : null}
          </div>
          <span
            className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] font-semibold ${
              isLocked ? 'tier-confirmed' : 'tier-unclear'
            }`}
          >
            {isLocked ? 'LOCKED BASELINE' : 'DRAFT BRIEF'}
          </span>
        </div>

        {/* Project Objective (Grounded Strictly in Client Source Wording) */}
        {objectiveText ? (
          <section className="mt-5 border-b border-[var(--border)] pb-4">
            <h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Project Objective · Client Source
            </h3>
            <p className="mt-2 font-sans text-[13.5px] leading-[1.6] text-[var(--text-secondary)]">
              &ldquo;{objectiveText}&rdquo;
            </p>
          </section>
        ) : null}

        {/* Open Scope Collisions (if any) */}
        {openCollisions.length > 0 ? (
          <section className="mt-5 space-y-2 border-b border-[var(--border)] pb-4">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--danger)]">
              Open Scope Collisions ({openCollisions.length})
            </h3>
            {openCollisions.map((col) => (
              <div
                key={col.id}
                className={`rounded-[8px] border p-3 text-xs ${
                  col.severity === 'CRITICAL' ? 'tier-danger' : 'tier-unclear'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    [{col.severity}] {col.title}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed opacity-90">{col.description}</p>
              </div>
            ))}
          </section>
        ) : null}

        {/* Structured Category Sections (Deliverables, Features, Payments, Integrations, Design, Operations & Constraints) */}
        {allItems.length === 0 ? (
          <p className="mt-5 rounded-[8px] border border-dashed border-[var(--border)] p-4 text-xs text-[var(--text-muted)]">
            Send a client brief or instruction in the composer to populate verified scope sections.
          </p>
        ) : (
          <div className="mt-5 space-y-6">
            {groupedSections.map((group) => (
              <section key={group.key} className="space-y-2">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-1.5">
                  <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                    {group.title}
                  </h3>
                  <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
                    {group.items.length} item{group.items.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="divide-y divide-[var(--border)]/65">
                  {group.items.map((item) => {
                    const isHighlighted = changedIds.has(item.id);
                    const isConfirmed = item.tier === 'CONFIRMED';
                    const displayVal =
                      isConfirmed && item.value.trim().toLowerCase() === 'to be confirmed'
                        ? item.translatedGloss || item.verbatimQuote || item.label
                        : item.value;

                    return (
                      <div
                        key={item.id}
                        className={`group py-3 transition-colors duration-500 ${
                          isHighlighted ? 'rounded-[8px] bg-[var(--brand-soft)]/45 px-2.5' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                  item.tier === 'CONFIRMED'
                                    ? 'tier-confirmed'
                                    : item.tier === 'UNCLEAR'
                                      ? 'tier-unclear'
                                      : 'tier-missing'
                                }`}
                              >
                                {item.tier === 'CONFIRMED'
                                  ? 'Confirmed'
                                  : item.tier === 'UNCLEAR'
                                    ? 'Unclear'
                                    : 'Missing'}
                              </span>
                              <span className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                                {item.label}
                              </span>
                              {item.confirmationState === 'CLIENT_DELEGATED' ? (
                                <span className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium tier-proposed">
                                  Deferred Decision
                                </span>
                              ) : item.confirmationState === 'FREELANCER_ASSUMPTION' ? (
                                <span className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium tier-unclear">
                                  Freelancer Draft
                                </span>
                              ) : item.tier === 'CONFIRMED' && item.matchStatus === 'exact' ? (
                                <span className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium tier-confirmed">
                                  Verified Quote
                                </span>
                              ) : item.matchStatus === 'paraphrased' ? (
                                <span className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium tier-unclear">
                                  Paraphrased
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
                                  placeholder={`Confirm ${item.label}…`}
                                  className="h-8 flex-1 rounded-[6px] border border-[var(--brand)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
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
                            ) : (
                              <>
                                {displayVal.trim().toLowerCase() !== item.label.trim().toLowerCase() ? (
                                  <p className="text-[13px] leading-[1.55] text-[var(--text-secondary)]">
                                    {displayVal}
                                  </p>
                                ) : null}
                                {item.verbatimQuote ? (
                                  <p className="flex items-start gap-1.5 font-mono text-[11px] leading-[1.55] text-[var(--text-muted)]">
                                    <Quote className="mt-0.5 h-3 w-3 shrink-0 text-[var(--copper)]" aria-hidden="true" />
                                    <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                                      &ldquo;{item.verbatimQuote}&rdquo; · [{item.provenance?.source ?? 'Original Request'}]
                                    </span>
                                  </p>
                                ) : null}
                              </>
                            )}
                          </div>

                          {!isLocked && editingId !== item.id ? (
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                aria-label={isConfirmed ? `Edit ${item.label}` : `Resolve ${item.label}`}
                                onClick={() => {
                                  setDraftVal(isConfirmed ? displayVal : '');
                                  setEditingId(item.id);
                                }}
                                className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-transparent px-2 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border)] hover:bg-[var(--bg-canvas)] hover:text-[var(--text-primary)]"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                <span className="hidden sm:inline">{isConfirmed ? 'Edit' : 'Resolve'}</span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${item.label}`}
                                onClick={() => void onDeleteItem(item.id)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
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
