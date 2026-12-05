'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { Check, Clock, Copy, ExternalLink, Link2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { copyTextToClipboard } from '@/lib/clipboard'
import { formatIsoTimestamp } from '@/lib/readiness'
import type { ActiveClarityLinkSummary } from '@/types/brief'

interface ClarityLinkModalProps {
  isOpen: boolean
  onClose: () => void
  clarityLink: ActiveClarityLinkSummary | null | undefined
  isGenerating: boolean
  onGenerate: () => Promise<void>
  onCopied: () => void
}

export function ClarityLinkModal({
  isOpen,
  onClose,
  clarityLink,
  isGenerating,
  onGenerate,
  onCopied,
}: ClarityLinkModalProps) {
  const [copied, setCopied] = useState(false)

  const resolvedUrl = clarityLink
    ? clarityLink.url ||
      `${typeof window !== 'undefined' ? window.location.origin : ''}/c/${clarityLink.token}`
    : ''

  const handleCopy = async () => {
    if (!resolvedUrl) return
    const ok = await copyTextToClipboard(resolvedUrl)
    if (ok) {
      setCopied(true)
      onCopied()
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Interactive Clarity Link"
      description="Share this cryptographic 7-day no-login micro-form so your client confirms Unclear and Missing items in ~60 seconds."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button isLoading={isGenerating} onClick={() => void onGenerate()} leftIcon={<Link2 className="h-4 w-4" />}>
            {clarityLink ? 'Regenerate Link' : 'Generate Clarity Link'}
          </Button>
        </>
      }
    >
      {clarityLink ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full border border-[var(--border)] bg-[var(--brand-soft)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--brand)]">
              Status: {clarityLink.status}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--text-muted)]">
              <Clock className="h-3.5 w-3.5" />
              Expires {formatIsoTimestamp(clarityLink.expiresAt)}
            </span>
          </div>

          <div className="flex items-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2.5">
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-[var(--text-primary)]">
              {resolvedUrl}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              onClick={() => void handleCopy()}
            >
              {copied ? 'Copied URL' : 'Copy Link'}
            </Button>
            <Link
              href={`/c/${clarityLink.token}`}
              className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand)]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[var(--brand)]" />
              Open Client Preview
            </Link>
          </div>
        </div>
      ) : (
        <p className="text-sm text-[var(--text-secondary)]">
          Click <strong>Generate Clarity Link</strong> below to create a unique `/c/:token` session
          for this brief&apos;s open questions. Workspace updates automatically every 5 seconds once
          active.
        </p>
      )}
    </Modal>
  )
}
