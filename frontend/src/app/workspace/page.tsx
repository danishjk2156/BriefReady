'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, LayoutDashboard } from 'lucide-react'
import { IntakeAuditForm } from '@/components/intake/IntakeAuditForm'
import { AppHeader } from '@/components/ui/AppHeader'
import { ScopeReadinessMeter } from '@/components/workspace/ScopeReadinessMeter'

export default function WorkspaceHubPage() {
  const [lastBriefId, setLastBriefId] = useState<string | null>(null)

  useEffect(() => {
    const saved = window.sessionStorage.getItem('briefready_last_brief_id')
    if (saved) setLastBriefId(saved)
  }, [])

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <AppHeader
        rightSlot={
          <Link
            href="/"
            className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand)]"
          >
            Landing
          </Link>
        }
      />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-[var(--brand)]">
              <LayoutDashboard className="h-3.5 w-3.5" />
              Workspace Hub
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
              Start a Three-Tier Audit or Resume Active Brief
            </h1>
          </div>

          {lastBriefId && (
            <Link
              href={`/brief/${encodeURIComponent(lastBriefId)}`}
              className="inline-flex items-center gap-2 rounded-[8px] bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white dark:bg-gradient-to-r dark:from-[#00D9FF] dark:to-[#386BFF] dark:text-[#060919]"
            >
              Resume Active Brief ({lastBriefId.slice(0, 8)})
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <IntakeAuditForm id="workspace-intake" />
          </div>
          <div className="space-y-5 lg:col-span-5">
            <ScopeReadinessMeter
              confirmedCount={0}
              unclearCount={0}
              missingCount={0}
              isLocked={false}
            />
            <div className="br-surface-card p-5">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Workspace Capabilities
              </h2>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                <li>• Sticky original source pane with character-offset quote highlighting</li>
                <li>• 5-category Three-Tier Audit (Confirmed, Unclear, Missing)</li>
                <li>• Flagged Vague Terms & Unsettled Decisions risk breakdown</li>
                <li>• 60-second mobile Clarity Link (`/c/:token`) with 5s live SWR sync</li>
                <li>• Baseline Lock snapshot, Provenance Trail, and Scope Creep Guard</li>
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
