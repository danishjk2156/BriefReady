import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Send,
} from 'lucide-react'
import type { ClarityLinkInfo, ClarityLinkStatus } from '../../types/briefready'
import { formatTimestamp } from '../../utils/readiness'

interface ClarityLinkGeneratorProps {
  clarityLink: ClarityLinkInfo | null
  pendingQuestionsCount: number
  isGenerating: boolean
  onGenerate: () => Promise<boolean>
  onCopied: (message: string) => void
}

const STATUS_BADGE: Record<ClarityLinkStatus, { label: string; className: string }> = {
  NOT_CREATED: {
    label: 'Not Generated',
    className: 'border-[#386BFF]/30 bg-[#386BFF]/10 text-[#9EC0FF]',
  },
  ACTIVE: {
    label: 'Active — Awaiting Client',
    className: 'border-[#00D9FF]/40 bg-[#00D9FF]/15 text-[#7AEFFF]',
  },
  SUBMITTED: {
    label: 'Submitted — Client Confirmed',
    className: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  },
  EXPIRED: {
    label: 'Expired',
    className: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
  },
}

export function ClarityLinkGenerator({
  clarityLink,
  pendingQuestionsCount,
  isGenerating,
  onGenerate,
  onCopied,
}: ClarityLinkGeneratorProps) {
  const [copied, setCopied] = useState(false)

  const status: ClarityLinkStatus = clarityLink?.status ?? 'NOT_CREATED'
  const badge = STATUS_BADGE[status]

  const resolvedUrl = clarityLink
    ? clarityLink.url || `${window.location.origin}/c/${clarityLink.token}`
    : ''

  const handleCopy = async () => {
    if (!resolvedUrl) return
    try {
      await navigator.clipboard.writeText(resolvedUrl)
      setCopied(true)
      onCopied('Clarity Link URL copied to clipboard.')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard blocked in restricted context
    }
  }

  return (
    <section className="br-glass-card-glow rounded-2xl p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-bold text-[#F5F7FF]">Interactive Clarity Link</h2>
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.className}`}>
              {badge.label}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#94A3C8]">
            Share a single no-login link so your client can resolve {pendingQuestionsCount} open{' '}
            {pendingQuestionsCount === 1 ? 'question' : 'questions'}.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onGenerate()}
          disabled={isGenerating}
          className="br-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm"
        >
          <Send className="h-4 w-4" />
          {isGenerating ? 'Generating…' : clarityLink ? 'Regenerate Clarity Link' : 'Generate Clarity Link'}
        </button>
      </div>

      {clarityLink && (
        <div className="mt-5 space-y-4 rounded-xl border border-[#386BFF]/25 bg-[#080B1E]/80 p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-[#386BFF]/25 bg-[#0D1330] px-3 py-2">
              <Link2 className="h-4 w-4 shrink-0 text-[#00D9FF]" />
              <span className="truncate font-mono text-xs text-[#F5F7FF]">{resolvedUrl}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="br-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#00D9FF]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy Link'}
              </button>
              <Link
                to={`/c/${clarityLink.token}`}
                className="br-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#00D9FF]" />
                Preview
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#94A3C8]">
            {clarityLink.createdAt && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#386BFF]" />
                Created: {formatTimestamp(clarityLink.createdAt)}
              </span>
            )}
            {clarityLink.expiresAt && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-amber-300" />
                Expires: {formatTimestamp(clarityLink.expiresAt)}
              </span>
            )}
            {clarityLink.submittedAt && (
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Client submitted: {formatTimestamp(clarityLink.submittedAt)}
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
