import { useState } from 'react'
import { Check, Copy, GitCompare, MessageSquareQuote } from 'lucide-react'
import type { ScopeCreepAnalysis } from '../../types/briefready'
import { ScopeClassificationCard } from './ScopeClassificationCard'

interface ScopeCreepAnalyzerProps {
  baselineLocked: boolean
  analysis: ScopeCreepAnalysis | null
  isComparing: boolean
  onCompare: (newRequestText: string) => Promise<boolean>
  onCopied: (message: string) => void
}

export function ScopeCreepAnalyzer({
  baselineLocked,
  analysis,
  isComparing,
  onCompare,
  onCopied,
}: ScopeCreepAnalyzerProps) {
  const [newRequestText, setNewRequestText] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)
  const [copiedReply, setCopiedReply] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newRequestText.trim().length < 10) {
      setValidationError('Paste at least 10 characters of the new client request to compare.')
      return
    }
    setValidationError(null)
    await onCompare(newRequestText.trim())
  }

  const handleCopyReply = async () => {
    if (!analysis?.suggestedChangeOrderReply) return
    try {
      await navigator.clipboard.writeText(analysis.suggestedChangeOrderReply)
      setCopiedReply(true)
      onCopied('Suggested Change-Order reply copied to clipboard.')
      window.setTimeout(() => setCopiedReply(false), 1800)
    } catch {
      setValidationError('Clipboard access failed in this browser context.')
    }
  }

  const inScope = analysis?.items.filter((i) => i.classification === 'IN_SCOPE') ?? []
  const greyArea = analysis?.items.filter((i) => i.classification === 'GREY_AREA') ?? []
  const outOfScope = analysis?.items.filter((i) => i.classification === 'OUT_OF_SCOPE') ?? []

  return (
    <div className="space-y-6">
      <section className="br-glass-card-glow rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#386BFF]/20 pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#F5F7FF]">New Client Request Analysis</h2>
            <p className="mt-1 text-xs text-[#94A3C8]">
              Compare incoming mid-project asks against your locked baseline requirements.
            </p>
          </div>
          {!baselineLocked && (
            <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-200">
              Baseline not yet locked
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="new-scope-request"
              className="mb-1.5 block text-xs font-medium text-[#94A3C8]"
            >
              New Client Message
            </label>
            <textarea
              id="new-scope-request"
              rows={5}
              value={newRequestText}
              onChange={(e) => {
                setNewRequestText(e.target.value)
                if (validationError) setValidationError(null)
              }}
              placeholder="Paste the client's follow-up request (e.g., 'Can you also add multi-language support and SSO before Friday?')..."
              className="br-input w-full rounded-xl p-3.5 text-sm leading-relaxed"
            />
          </div>

          {validationError && (
            <p role="alert" className="rounded-lg border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {validationError}
            </p>
          )}

          <button
            type="submit"
            disabled={isComparing}
            className="br-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm"
          >
            <GitCompare className="h-4 w-4" />
            {isComparing ? 'Comparing Against Locked Brief…' : 'Compare Against Locked Brief'}
          </button>
        </form>
      </section>

      {analysis && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="br-glass-card rounded-xl border-emerald-400/30 p-4">
              <p className="font-mono text-2xl font-bold text-emerald-300">{inScope.length}</p>
              <p className="text-xs font-medium text-[#94A3C8]">In-Scope Items</p>
            </div>
            <div className="br-glass-card rounded-xl border-amber-400/30 p-4">
              <p className="font-mono text-2xl font-bold text-amber-300">{greyArea.length}</p>
              <p className="text-xs font-medium text-[#94A3C8]">Grey Area Items</p>
            </div>
            <div className="br-glass-card rounded-xl border-rose-400/30 p-4">
              <p className="font-mono text-2xl font-bold text-rose-300">{outOfScope.length}</p>
              <p className="text-xs font-medium text-[#94A3C8]">Out-of-Scope Items</p>
            </div>
          </div>

          <div className="space-y-4">
            {outOfScope.map((item) => (
              <ScopeClassificationCard key={item.id} item={item} />
            ))}
            {greyArea.map((item) => (
              <ScopeClassificationCard key={item.id} item={item} />
            ))}
            {inScope.map((item) => (
              <ScopeClassificationCard key={item.id} item={item} />
            ))}
          </div>

          <section className="br-glass-card-glow rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#386BFF]/20 pb-3.5">
              <div className="flex items-center gap-2">
                <MessageSquareQuote className="h-5 w-5 text-[#00D9FF]" />
                <h3 className="text-base font-bold text-[#F5F7FF]">
                  Suggested Change-Order Reply
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCopyReply}
                className="br-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium"
              >
                {copiedReply ? (
                  <Check className="h-3.5 w-3.5 text-[#00D9FF]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedReply ? 'Copied Response' : 'Copy Response'}
              </button>
            </div>

            <pre className="mt-4 whitespace-pre-wrap rounded-xl border border-[#386BFF]/25 bg-[#080B1E]/85 p-4 font-sans text-sm leading-relaxed text-[#CBD5F5]">
              {analysis.suggestedChangeOrderReply}
            </pre>
          </section>
        </>
      )}
    </div>
  )
}
