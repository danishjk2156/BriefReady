import React from 'react'
import { Clock } from 'lucide-react'
import { Card } from '@/components/ui/Card'

interface ExpiredLinkViewProps {
  reason?: string
}

export function ExpiredLinkView({ reason }: ExpiredLinkViewProps) {
  return (
    <Card>
      <div className="py-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--tier-missing-border)] bg-[var(--tier-missing-bg)] text-[var(--tier-missing-text)]">
          <Clock className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[var(--text-primary)]">
          Clarity Link Expired or Revoked
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">
          {reason ||
            'This cryptographic Clarity Link is no longer active. Please ask your freelancer or agency to send a fresh link.'}
        </p>
      </div>
    </Card>
  )
}
