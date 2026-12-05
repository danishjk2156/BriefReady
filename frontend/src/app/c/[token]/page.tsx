'use client'

import React, { use, useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Send, ShieldCheck } from 'lucide-react'
import { AppHeader } from '@/components/ui/AppHeader'
import { Button } from '@/components/ui/Button'
import { ClarityQuestionCard } from '@/components/clarity/ClarityQuestionCard'
import { ExpiredLinkView } from '@/components/clarity/ExpiredLinkView'
import { ReceiptSummary } from '@/components/clarity/ReceiptSummary'
import { useToast } from '@/components/ui/Toast'
import { ApiClientError, apiClient } from '@/lib/apiClient'
import type {
  ClaritySessionResponse,
  ClaritySubmitAnswer,
} from '@/types/brief'

export default function ClientClarityPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = use(params)
  const { showToast } = useToast()

  const [session, setSession] = useState<ClaritySessionResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [expiredReason, setExpiredReason] = useState<string | null>(null)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Record<string, { value: string; isCustom: boolean }>>({})
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [isSubmitting, setIsSubmitting] = useState(false)

  const loadSession = useCallback(async () => {
    setLoading(true)
    setExpiredReason(null)
    setFetchError(null)
    try {
      const data = await apiClient.getClaritySession(token)
      setSession(data)
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 410) {
        setExpiredReason(err.message)
      } else {
        setFetchError(
          err instanceof Error
            ? err.message
            : 'Unable to load Clarity Link (/api/clarity/:token).'
        )
      }
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    void loadSession()
  }, [loadSession])

  const handleAnswerChange = (itemId: string, value: string, isCustom: boolean) => {
    setAnswers((prev) => ({ ...prev, [itemId]: { value, isCustom } }))
    setFieldErrors((prev) => {
      if (!prev[itemId]) return prev
      const next = { ...prev }
      delete next[itemId]
      return next
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!session) return

    const nextErrors: Record<string, string> = {}
    const payload: ClaritySubmitAnswer[] = []

    for (const q of session.questions) {
      const entry = answers[q.itemId]
      if (!entry || !entry.value.trim()) {
        nextErrors[q.itemId] = 'Please select an option or provide a custom clarification.'
      } else {
        payload.push({
          itemId: q.itemId,
          value: entry.value.trim(),
          isCustom: entry.isCustom,
        })
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      showToast('Please complete all open items before submitting.', 'warning')
      return
    }

    setIsSubmitting(true)
    try {
      const result = await apiClient.submitClarityAnswers(token, payload)
      setSession((prev) =>
        prev
          ? {
              ...prev,
              status: result.status,
              submittedAt: result.submittedAt,
              receipt: result.receipt,
            }
          : prev
      )
      showToast('Clarification confirmed! Read-only receipt generated.', 'success')
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 410) {
        setExpiredReason(err.message)
      } else {
        showToast(
          err instanceof Error ? err.message : 'Unable to submit clarifications.',
          'error'
        )
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <AppHeader
        rightSlot={
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand)]" />
            No login required
          </span>
        }
      />

      <main className="mx-auto max-w-[640px] px-4 py-6 sm:py-10">
        {loading ? (
          <div className="space-y-4">
            <div className="h-10 w-2/3 animate-pulse rounded-[8px] bg-[var(--bg-subtle)]" />
            <div className="h-44 animate-pulse rounded-[12px] bg-[var(--bg-subtle)]" />
            <div className="h-44 animate-pulse rounded-[12px] bg-[var(--bg-subtle)]" />
          </div>
        ) : expiredReason || session?.status === 'EXPIRED' || session?.status === 'REVOKED' ? (
          <ExpiredLinkView reason={expiredReason ?? undefined} />
        ) : fetchError ? (
          <div className="br-surface-card p-6 text-center">
            <AlertTriangle className="mx-auto h-9 w-9 text-amber-500" />
            <h1 className="mt-3 text-lg font-bold">Unable to Load Clarity Link</h1>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{fetchError}</p>
            <Button variant="secondary" size="sm" className="mt-4" onClick={() => void loadSession()}>
              Retry
            </Button>
          </div>
        ) : !session ? null : session.status === 'SUBMITTED' ? (
          <ReceiptSummary
            briefTitle={session.briefTitle}
            submittedAt={session.submittedAt}
            receipt={session.receipt ?? []}
          />
        ) : (
          <div className="space-y-5">
            <div>
              <p className="font-mono text-xs font-semibold uppercase text-[var(--brand)]">
                ~60 Second Scope Sign-Off
              </p>
              <h1 className="mt-1 text-[24px] font-bold leading-[1.2] text-[var(--text-primary)]">
                {session.briefTitle}
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Confirm the open items below so we can lock your exact project brief without
                guesswork.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {session.questions.map((q) => (
                <ClarityQuestionCard
                  key={q.id}
                  question={q}
                  value={answers[q.itemId]?.value ?? ''}
                  onChange={(val, isCustom) => handleAnswerChange(q.itemId, val, isCustom)}
                  error={fieldErrors[q.itemId]}
                />
              ))}

              <Button
                type="submit"
                size="lg"
                isLoading={isSubmitting}
                className="w-full"
                leftIcon={<Send className="h-4 w-4" />}
              >
                {isSubmitting ? 'Submitting Sign-Off…' : 'Confirm & Submit Answers'}
              </Button>
            </form>
          </div>
        )}
      </main>
    </div>
  )
}
