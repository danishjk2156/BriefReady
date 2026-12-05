'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, ShieldAlert } from 'lucide-react'
import { AppHeader } from '@/components/ui/AppHeader'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'

export default function ScopeGuardEntryPage() {
  const router = useRouter()
  const [lastBriefId, setLastBriefId] = useState<string | null>(null)
  const [manualBriefId, setManualBriefId] = useState('')

  useEffect(() => {
    const saved = window.sessionStorage.getItem('briefready_last_brief_id')
    if (saved) setLastBriefId(saved)
  }, [])

  const handleOpenGuard = (e: React.FormEvent) => {
    e.preventDefault()
    if (!manualBriefId.trim()) return
    router.push(`/brief/${encodeURIComponent(manualBriefId.trim())}/guard`)
  }

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <AppHeader
        rightSlot={
          <Link
            href="/workspace"
            className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand)]"
          >
            Workspace
          </Link>
        }
      />

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-10 sm:px-6">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-[var(--brand)]">
            <ShieldAlert className="h-3.5 w-3.5" />
            Mid-Project Scope Creep Guard
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            Open Scope Creep Guard for a Brief
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Compare incoming mid-project client requests against a locked baseline snapshot with
            dual-quote proof and a drafted Change-Order reply.
          </p>
        </div>

        {lastBriefId && (
          <Card title="Recent Audited Brief">
            <p className="text-sm text-[var(--text-secondary)]">
              Continue directly to Scope Creep Guard for brief{' '}
              <code className="font-mono text-xs text-[var(--brand)]">{lastBriefId}</code>.
            </p>
            <div className="mt-4">
              <Link href={`/brief/${encodeURIComponent(lastBriefId)}/guard`}>
                <Button leftIcon={<ArrowRight className="h-4 w-4" />}>
                  Open Scope Creep Guard
                </Button>
              </Link>
            </div>
          </Card>
        )}

        <Card title="Open by Brief ID">
          <form onSubmit={handleOpenGuard} className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={manualBriefId}
              onChange={(e) => setManualBriefId(e.target.value)}
              placeholder="Enter brief ID (e.g., brf_12345)"
              className="flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
            />
            <Button type="submit" disabled={!manualBriefId.trim()}>
              Go to Guard
            </Button>
          </form>

          <p className="mt-4 text-xs text-[var(--text-muted)]">
            Don&apos;t have a brief yet?{' '}
            <Link href="/#intake" className="font-semibold text-[var(--brand)] hover:underline">
              Run a new Zero-Fabrication Audit first
            </Link>
            .
          </p>
        </Card>
      </main>
    </div>
  )
}
