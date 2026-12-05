import { useState } from 'react'
import { Check, Copy, Eraser, FileText, Sparkles } from 'lucide-react'

interface OriginalRequestPanelProps {
  draftMessage: string
  persistedOriginalMessage?: string
  isAnalysing: boolean
  onDraftChange: (value: string) => void
  onAnalyse: (message: string, title?: string) => Promise<boolean>
  onCopied: (message: string) => void
}

export function OriginalRequestPanel({
  draftMessage,
  persistedOriginalMessage,
  isAnalysing,
  onDraftChange,
  onAnalyse,
  onCopied,
}: OriginalRequestPanelProps) {
  const [projectTitle, setProjectTitle] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const handleAnalyseSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (draftMessage.trim().length < 15) {
      setValidationError('Please paste at least 15 characters of the original client request.')
      return
    }
    setValidationError(null)
    await onAnalyse(draftMessage.trim(), projectTitle.trim() || undefined)
  }

  const handleCopy = async () => {
    const textToCopy = persistedOriginalMessage || draftMessage
    if (!textToCopy.trim()) return
    try {
      await navigator.clipboard.writeText(textToCopy)
      setCopied(true)
      onCopied('Original client message copied to clipboard.')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setValidationError('Clipboard access failed in this browser context.')
    }
  }

  const handleClear = () => {
    onDraftChange('')
    setProjectTitle('')
    setValidationError(null)
  }

  return (
    <section className="br-glass-card flex flex-col rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#386BFF]/20 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#00D9FF]/35 bg-[#00D9FF]/10 text-[#00D9FF]">
            <FileText className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[#F5F7FF]">Original Request</h2>
            <p className="text-xs text-[#94A3C8]">
              Source message stays pinned alongside the AI Three-Tier Audit
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!draftMessage.trim() && !persistedOriginalMessage}
            className="br-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-40"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#00D9FF]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={!draftMessage && !projectTitle}
            className="br-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-40"
          >
            <Eraser className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      <form onSubmit={handleAnalyseSubmit} className="mt-4 flex flex-1 flex-col gap-3.5">
        <div>
          <label
            htmlFor="brief-title"
            className="mb-1.5 block text-xs font-medium text-[#94A3C8]"
          >
            Project Title <span className="text-[#94A3C8]/65">(optional)</span>
          </label>
          <input
            id="brief-title"
            type="text"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            placeholder="e.g., SaaS Admin Portal & Billing Redesign"
            className="br-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="flex flex-1 flex-col">
          <label
            htmlFor="original-client-request"
            className="mb-1.5 block text-xs font-medium text-[#94A3C8]"
          >
            Paste Client Email, Chat Thread, or Discovery Notes
          </label>
          <textarea
            id="original-client-request"
            rows={10}
            value={draftMessage}
            onChange={(e) => {
              onDraftChange(e.target.value)
              if (validationError) setValidationError(null)
            }}
            placeholder="Paste the client's raw request here. BriefReady will extract Confirmed, Unclear, and Missing requirements with direct quotes..."
            className="br-input min-h-[220px] w-full flex-1 resize-y rounded-xl p-3.5 text-sm leading-relaxed"
          />
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#94A3C8]">
            <span>{draftMessage.length} characters</span>
            <span>Zero-fabrication audit enabled</span>
          </div>
        </div>

        {validationError && (
          <p role="alert" className="rounded-lg border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {validationError}
          </p>
        )}

        <button
          type="submit"
          disabled={isAnalysing}
          className="br-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm"
        >
          <Sparkles className="h-4 w-4" />
          {isAnalysing ? 'Analysing Requirements…' : 'Analyse Requirements'}
        </button>
      </form>

      {persistedOriginalMessage && (
        <div className="mt-5 rounded-xl border border-[#00D9FF]/25 bg-[#080B1E]/85 p-4">
          <p className="font-mono text-[11px] font-semibold tracking-wider text-[#00D9FF] uppercase">
            Pinned Audited Source Message
          </p>
          <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#CBD5F5]">
            {persistedOriginalMessage}
          </p>
        </div>
      )}
    </section>
  )
}
