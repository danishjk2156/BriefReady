'use client'

import React, { useState } from 'react'
import { Check, Copy, MessageSquareQuote } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { copyTextToClipboard } from '@/lib/clipboard'

interface ChangeOrderReplyCardProps {
  replyText: string
  onCopied: () => void
}

export function ChangeOrderReplyCard({ replyText, onCopied }: ChangeOrderReplyCardProps) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(replyText)
    if (ok) {
      setCopied(true)
      onCopied()
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  return (
    <Card
      title="Suggested Change-Order Reply"
      badge={
        <Button
          variant="secondary"
          size="sm"
          leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          onClick={() => void handleCopy()}
        >
          {copied ? 'Copied Reply' : 'Copy Reply'}
        </Button>
      }
    >
      <p className="mb-3 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
        <MessageSquareQuote className="h-3.5 w-3.5 text-[var(--brand)]" />
        Human-reviewed draft — never auto-sent to your client.
      </p>
      <pre className="whitespace-pre-wrap rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-4 font-sans text-sm leading-[1.6] text-[var(--text-primary)]">
        {replyText}
      </pre>
    </Card>
  )
}
