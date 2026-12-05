'use client'

import React from 'react'
import { CheckCircle2, CheckSquare, Lock, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ProvenanceTag } from '@/components/ui/ProvenanceTag'
import { computeReadinessStats, countProvenanceSources, formatIsoTimestamp } from '@/lib/readiness'
import type { BriefDetail } from '@/types/brief'

interface BaselineReviewTabProps {
  brief: BriefDetail
  isLocking: boolean
  onLockBaseline: () => Promise<void>
}

export function BaselineReviewTab({
  brief,
  isLocking,
  onLockBaseline,
}: BaselineReviewTabProps) {
  const confirmedItems = brief.items.filter((i) => i.tier === 'CONFIRMED')
  const clarityConfirmed = brief.items.filter((i) => i.provenance.source === 'Clarity Link')
  const readiness = computeReadinessStats(brief.items)
  const provenanceCounts = countProvenanceSources(brief.items)

  return (
    <div className="space-y-6">
      <Card
        title="Baseline Lock & Snapshot Review"
        badge={
          brief.isLocked ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--tier-confirmed-border)] bg-[var(--tier-confirmed-bg)] px-3 py-0.5 font-mono text-xs font-semibold text-[var(--tier-confirmed-text)]">
              <Lock className="h-3.5 w-3.5" />
              Locked
            </span>
          ) : (
            <span className="rounded-full border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] px-3 py-0.5 text-xs font-semibold text-[var(--tier-unclear-text)]">
              Draft — Unlocked
            </span>
          )
        }
      >
        <p className="text-sm text-[var(--text-secondary)]">
          Locking persists an immutable Baseline Snapshot on the backend for client quoting and
          mid-project Scope Creep Guard comparisons.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-3.5">
            <p className="text-xs text-[var(--text-muted)]">Snapshot Status</p>
            <p className="mt-1 font-mono text-xs font-semibold text-[var(--text-primary)]">
              {brief.isLocked ? 'Immutable Snapshot Saved' : 'Ready for Review'}
            </p>
          </div>
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-3.5">
            <p className="text-xs text-[var(--text-muted)]">Locked Timestamp</p>
            <p className="mt-1 font-mono text-xs font-semibold text-[var(--text-primary)]">
              {brief.lockedAt ? formatIsoTimestamp(brief.lockedAt) : 'Not locked yet'}
            </p>
          </div>
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-3.5">
            <p className="text-xs text-[var(--text-muted)]">Readiness Score</p>
            <p className="mt-1 font-mono text-xs font-semibold text-[var(--brand)]">
              {readiness.score}% ({readiness.confirmedCount}/{readiness.totalCount})
            </p>
          </div>
        </div>

        <div className="mt-4">
          <Button
            isLoading={isLocking}
            disabled={brief.isLocked}
            leftIcon={<Lock className="h-4 w-4" />}
            onClick={() => void onLockBaseline()}
          >
            {brief.isLocked ? 'Baseline Locked' : 'Lock Baseline Snapshot'}
          </Button>
        </div>
      </Card>

      <Card title="Provenance Summary">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              'Original Request',
              'Clarity Link',
              'Manual Edit',
              'Change Order',
            ] as const
          ).map((source) => (
            <div
              key={source}
              className="flex items-center justify-between rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] px-3 py-2.5"
            >
              <span className="font-mono text-xs text-[var(--text-secondary)]">[{source}]</span>
              <span className="font-mono text-sm font-bold text-[var(--text-primary)]">
                {provenanceCounts[source]}
              </span>
            </div>
          ))}
        </div>
      </Card>

      <Card
        title="Final Confirmed Requirements"
        badge={
          <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--text-muted)]">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            {confirmedItems.length} confirmed
          </span>
        }
      >
        {confirmedItems.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            No confirmed requirements yet. Resolve Unclear/Missing items via Clarity Link or inline
            edits.
          </p>
        ) : (
          <div className="space-y-3">
            {confirmedItems.map((item) => (
              <div
                key={item.id}
                className="rounded-[8px] border border-[var(--tier-confirmed-border)] bg-[var(--bg-app)] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    [{item.category}] {item.label}
                  </span>
                  <ProvenanceTag
                    source={item.provenance.source}
                    timestamp={item.provenance.timestamp}
                  />
                </div>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">{item.value}</p>
                {item.verbatimQuote && (
                  <p dir="auto" className="mt-2 font-mono text-xs text-[var(--text-muted)]">
                    “{item.verbatimQuote}”
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Project Deliverables"
          badge={<CheckSquare className="h-4 w-4 text-[var(--brand)]" />}
        >
          {brief.checklist.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No deliverables listed.</p>
          ) : (
            <ul className="space-y-2">
              {brief.checklist.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] px-3 py-2 text-sm"
                >
                  <span>{c.text}</span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {c.isConfirmed ? 'Confirmed' : 'To be confirmed'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Client-Confirmed via Clarity Link"
          badge={<ShieldCheck className="h-4 w-4 text-[var(--brand)]" />}
        >
          {clarityConfirmed.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              No Clarity Link confirmations recorded yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {clarityConfirmed.map((item) => (
                <li
                  key={item.id}
                  className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-3"
                >
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{item.label}</p>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">{item.value}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
