'use client';

import React, { useState } from 'react';
import { Check, CheckCircle2, Plus, ShieldOff, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type {
  AcceptanceCriterion,
  AuditItem,
  ExplicitExclusion,
} from '@/types/brief';

export interface ExclusionsAndDonePanelProps {
  items: AuditItem[];
  exclusions: ExplicitExclusion[];
  acceptanceCriteria: AcceptanceCriterion[];
  isLocked: boolean;
  onAddExclusion: (text: string, origin?: ExplicitExclusion['origin']) => Promise<void>;
  onRemoveExclusion: (id: string) => Promise<void>;
  onSaveCriterion: (criterion: AcceptanceCriterion) => Promise<void>;
}

const COMMON_ADJACENT_RISKS = [
  'Automated shipping rate & tax calculation',
  'Full blog CMS & multi-author editorial workflow',
  'Native iOS/Android mobile app & push notifications',
  'Ongoing post-launch SEO & ad campaign management',
];

export function ExclusionsAndDonePanel({
  items,
  exclusions,
  acceptanceCriteria,
  isLocked,
  onAddExclusion,
  onRemoveExclusion,
  onSaveCriterion,
}: ExclusionsAndDonePanelProps) {
  const [newExclusion, setNewExclusion] = useState('');
  const [activeDeliverableId, setActiveDeliverableId] = useState<string | null>(null);
  const [propDraft, setPropDraft] = useState('');
  const [thresholdDraft, setThresholdDraft] = useState('');
  const [approverDraft, setApproverDraft] = useState('');
  const [refDraft, setRefDraft] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const confirmedDeliverables = items.filter(
    (i) => i.category === 'DELIVERABLE' && i.tier === 'CONFIRMED'
  );
  const criteriaByDeliv = new Map(acceptanceCriteria.map((c) => [c.deliverableId, c]));

  const openDoneEditor = (deliv: AuditItem) => {
    const existing = criteriaByDeliv.get(deliv.id);
    setActiveDeliverableId(deliv.id);
    setPropDraft(existing?.observableProperty ?? deliv.value);
    setThresholdDraft(existing?.threshold ?? 'Zero broken links and end-to-end test passes');
    setApproverDraft(existing?.approver ?? 'Client Decision-Maker');
    setRefDraft(existing?.reference ?? 'Approved Wireframe / Brief');
  };

  const handleSaveDone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDeliverableId || !propDraft.trim() || !thresholdDraft.trim() || !approverDraft.trim() || !refDraft.trim()) {
      return;
    }
    setIsSaving(true);
    try {
      await onSaveCriterion({
        deliverableId: activeDeliverableId,
        observableProperty: propDraft.trim(),
        threshold: thresholdDraft.trim(),
        approver: approverDraft.trim(),
        reference: refDraft.trim(),
      });
      setActiveDeliverableId(null);
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddCustomExclusion = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newExclusion.trim();
    if (!trimmed) return;
    await onAddExclusion(trimmed, 'Manual Edit');
    setNewExclusion('');
  };

  const existingTexts = new Set(exclusions.map((ex) => ex.text.toLowerCase()));
  const suggestions = COMMON_ADJACENT_RISKS.filter(
    (s) => !existingTexts.has(s.toLowerCase())
  ).slice(0, 3);

  return (
    <div className="space-y-4">
      <Card
        title="Explicitly Out of Scope"
        badge={
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)]">
            <ShieldOff className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            {exclusions.length} Guardrail{exclusions.length === 1 ? '' : 's'}
          </span>
        }
      >
        {exclusions.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Add explicit exclusions so Scope Creep Guard flags adjacent requests immediately instead of marking them Grey Area.
          </p>
        ) : (
          <ul className="space-y-2">
            {exclusions.map((exc) => (
              <li
                key={exc.id}
                className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)]/50 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-medium text-[var(--text-primary)]">{exc.text}</span>
                  <span className="ml-2 font-mono text-[10px] text-[var(--text-muted)]">
                    [{exc.origin}]
                  </span>
                </div>
                {!isLocked ? (
                  <button
                    type="button"
                    aria-label={`Remove exclusion ${exc.text}`}
                    onClick={() => void onRemoveExclusion(exc.id)}
                    className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {!isLocked ? (
          <>
            <form onSubmit={handleAddCustomExclusion} className="mt-3 flex gap-2">
              <input
                type="text"
                value={newExclusion}
                onChange={(e) => setNewExclusion(e.target.value)}
                placeholder="e.g., Native iOS app, ongoing SEO, tax filing..."
                className="h-9 flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)]"
              />
              <Button type="submit" size="sm" variant="secondary" disabled={!newExclusion.trim()} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                + Exclude
              </Button>
            </form>
            {suggestions.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void onAddExclusion(s, 'AI Suggested')}
                    className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--brand)] hover:text-[var(--text-primary)]"
                  >
                    + Exclude: {s}
                  </button>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
      </Card>

      {confirmedDeliverables.length > 0 ? (
        <Card title="Pass / Fail Acceptance Criteria (Definition of Done)">
          <ul className="space-y-2.5">
            {confirmedDeliverables.map((deliv) => {
              const criterion = criteriaByDeliv.get(deliv.id);
              const isOpen = activeDeliverableId === deliv.id;
              return (
                <li
                  key={deliv.id}
                  className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)]/40 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          criterion ? 'text-[var(--tier-confirmed-text)]' : 'text-[var(--amber)]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-[var(--text-primary)]">{deliv.label}</span>
                    </div>
                    {!isLocked ? (
                      <Button
                        size="sm"
                        variant={criterion ? 'ghost' : 'secondary'}
                        onClick={() => (isOpen ? setActiveDeliverableId(null) : openDoneEditor(deliv))}
                      >
                        {isOpen ? 'Cancel' : criterion ? 'Edit Done Check' : '+ Set Pass/Fail Done'}
                      </Button>
                    ) : null}
                  </div>

                  {criterion && !isOpen ? (
                    <div className="mt-2 grid grid-cols-1 gap-1 text-[11px] text-[var(--text-secondary)] sm:grid-cols-2">
                      <span><strong>Property:</strong> {criterion.observableProperty}</span>
                      <span><strong>Threshold:</strong> {criterion.threshold}</span>
                      <span><strong>Approver:</strong> {criterion.approver}</span>
                      <span><strong>Reference:</strong> {criterion.reference}</span>
                    </div>
                  ) : null}

                  {isOpen ? (
                    <form onSubmit={handleSaveDone} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        value={propDraft}
                        onChange={(e) => setPropDraft(e.target.value)}
                        placeholder="What is checked (observable property)"
                        className="h-8 rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs"
                      />
                      <input
                        type="text"
                        required
                        value={thresholdDraft}
                        onChange={(e) => setThresholdDraft(e.target.value)}
                        placeholder="Pass threshold (e.g., 0 broken links)"
                        className="h-8 rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs"
                      />
                      <input
                        type="text"
                        required
                        value={approverDraft}
                        onChange={(e) => setApproverDraft(e.target.value)}
                        placeholder="Named approver (e.g., Maya)"
                        className="h-8 rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs"
                      />
                      <input
                        type="text"
                        required
                        value={refDraft}
                        onChange={(e) => setRefDraft(e.target.value)}
                        placeholder="Reference doc (e.g., Approved Figma v1)"
                        className="h-8 rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs"
                      />
                      <div className="sm:col-span-2 flex justify-end">
                        <Button type="submit" size="sm" isLoading={isSaving} leftIcon={<Check className="h-3.5 w-3.5" />}>
                          Save Done Criteria
                        </Button>
                      </div>
                    </form>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
