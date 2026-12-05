'use client'

import React, { use, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, GitCompare, ShieldAlert } from 'lucide-react'
import { AppHeader } from '@/components/ui/AppHeader'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useToast } from '@/components/ui/Toast'
import { ChangeOrderReplyCard } from '@/components/guard/ChangeOrderReplyCard'
import { ScopeDiffCard } from '@/components/guard/ScopeDiffCard'
import { useBriefSync } from '@/hooks/useBriefSync'
import { apiClient } from '@/lib/apiClient'
import { ScopeCheckInputSchema, type ScopeCheckResponse } from '@/types/brief'

export default function ScopeCreepGuardPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: briefId } = use(params)
  const { showToast } = useToast()
  const { data: brief } = useBriefSync(briefId)

  const [newMessage, setNewMessage] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)
  const [apiError, setApiError] = useState<string | null>(null)
  const [isChecking, setIsChecking] = useState(false)
  const [result, setResult] = useState<ScopeCheckResponse | null>(null)

  const handleScopeCheck = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = ScopeCheckInputSchema.safeParse({ newMessage })
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? 'Enter a valid client message.')
      return
    }

    setValidationError(null)
    setApiError(null)
    setIsChecking(true)
    try {
      const response = await apiClient.checkScopeCreep(briefId, parsed.data.newMessage)
      setResult(response)
      showToast('Scope Creep Guard diff complete.', 'success')
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : 'Scope comparison endpoint (/api/briefs/:id/scope-check) is unavailable.'
      )
    } finally {
      setIsChecking(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <AppHeader
        rightSlot={
          <Link
            href={`/brief/${encodeURIComponent(briefId)}`}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Workspace
          </Link>
        }
      />

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-[var(--brand)]">
              <ShieldAlert className="h-3.5 w-3.5" />
              Mid-Project Scope Creep Guard
            </p>
            <h1 className="mt-1 text-[24px] font-bold text-[var(--text-primary)] sm:text-[28px]">
              {brief ? brief.title : 'Compare New Request Against Baseline'}
            </h1>
          </div>

          {brief && !brief.isLocked && (
            <span className="rounded-full border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] px-3 py-1 text-xs font-medium text-[var(--tier-unclear-text)]">
              Tip: Lock baseline in workspace before quoting changes
            </span>
          )}
        </div>

        <Card title="Paste New Client Message">
          <form onSubmit={handleScopeCheck} className="space-y-4">
            <textarea
              dir="auto"
              rows={5}
              value={newMessage}
              onChange={(e) => {
                setNewMessage(e.target.value)
                if (validationError) setValidationError(null)
              }}
              placeholder="Paste the client's mid-project message (e.g., 'Can we also add multi-language support and Apple Pay before launch?')…"
              className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-3.5 text-sm leading-[1.6] text-[var(--text-primary)]"
            />

            {validationError && (
              <p role="alert" className="text-xs font-medium text-[var(--tier-missing-text)]">
                {validationError}
              </p>
            )}

            {apiError && (
              <p
                role="alert"
                className="rounded-[8px] border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] px-3.5 py-2.5 text-xs text-[var(--tier-unclear-text)]"
              >
                {apiError}
              </p>
            )}

            <Button
              type="submit"
              isLoading={isChecking}
              leftIcon={<GitCompare className="h-4 w-4" />}
            >
              {isChecking ? 'Comparing Against Baseline…' : 'Compare Against Locked Brief'}
            </Button>
          </form>
        </Card>

        {result && (
          <div className="space-y-5">
            <div className="space-y-3">
              {result.items.map((item) => (
                <ScopeDiffCard key={item.id} item={item} />
              ))}
            </div>

            <ChangeOrderReplyCard
              replyText={result.changeOrderReply}
              onCopied={() => showToast('Change-Order reply copied to clipboard.', 'success')}
            />
          </div>
        )}
      </main>
    </div>
  )
}
