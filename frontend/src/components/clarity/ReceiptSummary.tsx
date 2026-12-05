import React from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { formatIsoTimestamp } from '@/lib/readiness'
import type { ClarityReceiptEntry } from '@/types/brief'

interface ReceiptSummaryProps {
  briefTitle: string
  submittedAt?: string | null
  receipt: ClarityReceiptEntry[]
}

export function ReceiptSummary({ briefTitle, submittedAt, receipt }: ReceiptSummaryProps) {
  return (
    <Card
      title="Read-Only Clarification Receipt"
      badge={
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--tier-confirmed-border)] bg-[var(--tier-confirmed-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--tier-confirmed-text)]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Submitted
        </span>
      }
    >
      <p className="text-sm text-[var(--text-secondary)]">
        Thank you! Your responses for <strong>{briefTitle}</strong> were locked into a read-only
        receipt{submittedAt ? ` on ${formatIsoTimestamp(submittedAt)}` : ''} and synced with your
        project lead.
      </p>

      <div className="mt-4 space-y-3">
        {receipt.map((entry) => (
          <div
            key={entry.itemId}
            className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-3.5"
          >
            <p dir="auto" className="text-xs text-[var(--text-muted)]">
              {entry.question}
            </p>
            <p dir="auto" className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
              {entry.value}
            </p>
          </div>
        ))}
      </div>
    </Card>
  )
}
