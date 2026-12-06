import React from 'react';
import { CheckCircle2, Lock, UserCheck } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import type { ClarityReceiptEntry } from '@/types/brief';

export interface ReceiptSummaryProps {
  briefTitle: string;
  submittedAt: string;
  receipt: ClarityReceiptEntry[];
  signerName?: string | null;
  signerRole?: string | null;
}

export function ReceiptSummary({
  briefTitle,
  submittedAt,
  receipt,
  signerName,
  signerRole,
}: ReceiptSummaryProps) {
  return (
    <div className="space-y-5">
      <div className="rounded-[12px] border p-5 tier-confirmed">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
          <div>
            <h1 className="text-xl font-bold leading-snug">Scope Clarifications Confirmed</h1>
            <p className="mt-1 text-sm opacity-90">
              Your answers for <strong>{briefTitle}</strong> have been recorded and synced to the
              project brief. This Clarity Link is now an immutable Read-Only Receipt.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-xs">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Submitted {new Date(submittedAt).toLocaleString()}
              </span>
              {signerName ? (
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Confirmed by {signerName}
                  {signerRole ? ` (${signerRole})` : ''}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <Card title="Verified Confirmation Receipt">
        <dl className="divide-y divide-[var(--border)]">
          {receipt.map((entry) => (
            <div key={entry.questionId ?? entry.itemId} className="py-3.5 first:pt-0 last:pb-0">
              <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                {entry.label ?? entry.itemId}
              </dt>
              <dd className="mt-1 text-xs text-[var(--text-secondary)]">{entry.question}</dd>
              <dd
                dir="auto"
                className="mt-2 rounded-[8px] px-3 py-2 font-mono text-sm font-medium text-[var(--text-primary)] quote-block-confirmed"
              >
                {entry.answer || entry.value}
              </dd>
              {entry.englishGloss ? (
                <dd className="mt-1.5 text-xs italic text-[var(--text-secondary)]">
                  English gloss: {entry.englishGloss}
                </dd>
              ) : null}
            </div>
          ))}
        </dl>
      </Card>

      <p className="text-center font-mono text-[11px] text-[var(--text-muted)]">
        Verified with BriefReady · Aligned Scope Baseline (not a legal contract)
      </p>
    </div>
  );
}
