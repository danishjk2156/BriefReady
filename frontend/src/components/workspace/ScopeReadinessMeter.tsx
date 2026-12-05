'use client'

import React from 'react'
import { Lock } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { ProgressBar } from '@/components/ui/ProgressBar'

export interface ScopeReadinessMeterProps {
  confirmedCount: number
  unclearCount: number
  missingCount: number
  isLocked: boolean
  isPolling?: boolean
}

export function ScopeReadinessMeter({
  confirmedCount,
  unclearCount,
  missingCount,
  isLocked,
  isPolling = false,
}: ScopeReadinessMeterProps) {
  const total = confirmedCount + unclearCount + missingCount
  const score = total === 0 ? 0 : Math.round((confirmedCount / total) * 100)

  return (
    <Card
      title="Scope Readiness Meter"
      badge={
        <div className="flex items-center gap-2">
          {isPolling && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--brand-soft)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--brand)]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--brand)]" />
              Live 5s sync
            </span>
          )}
          {isLocked && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--tier-confirmed-border)] bg-[var(--tier-confirmed-bg)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--tier-confirmed-text)]">
              <Lock className="h-3 w-3" />
              Baseline Locked
            </span>
          )}
        </div>
      }
    >
      <div aria-live="polite" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <span className="font-mono text-3xl font-bold text-[var(--text-primary)]">
              {score}%
            </span>
            <span className="ml-2 text-xs text-[var(--text-muted)]">
              round(Confirmed / (Confirmed + Unclear + Missing) × 100)
            </span>
          </div>
          <span className="font-mono text-xs text-[var(--text-secondary)]">
            {confirmedCount} / {total} confirmed
          </span>
        </div>

        <ProgressBar value={score} />

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-[8px] border border-[var(--tier-confirmed-border)] bg-[var(--tier-confirmed-bg)] px-2 py-2">
            <p className="font-mono text-base font-bold text-[var(--tier-confirmed-text)]">
              {confirmedCount}
            </p>
            <p className="text-[11px] font-medium text-[var(--tier-confirmed-text)]">Confirmed</p>
          </div>
          <div className="rounded-[8px] border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] px-2 py-2">
            <p className="font-mono text-base font-bold text-[var(--tier-unclear-text)]">
              {unclearCount}
            </p>
            <p className="text-[11px] font-medium text-[var(--tier-unclear-text)]">Unclear</p>
          </div>
          <div className="rounded-[8px] border border-[var(--tier-missing-border)] bg-[var(--tier-missing-bg)] px-2 py-2">
            <p className="font-mono text-base font-bold text-[var(--tier-missing-text)]">
              {missingCount}
            </p>
            <p className="text-[11px] font-medium text-[var(--tier-missing-text)]">Missing</p>
          </div>
        </div>
      </div>
    </Card>
  )
}
