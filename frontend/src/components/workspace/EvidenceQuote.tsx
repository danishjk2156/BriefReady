import { Quote } from 'lucide-react'

interface EvidenceQuoteProps {
  quote: string | null
  label?: string
}

export function EvidenceQuote({
  quote,
  label = 'Source Evidence Quotation',
}: EvidenceQuoteProps) {
  if (!quote) {
    return (
      <div className="mt-3 rounded-xl border border-dashed border-[#386BFF]/25 bg-[#080B1E]/60 px-3.5 py-2.5 text-xs text-[#94A3C8]">
        No direct client quotation found in source message — requires clarification before assuming.
      </div>
    )
  }

  return (
    <blockquote className="mt-3 rounded-xl border-l-2 border-[#00D9FF] bg-[#080B1E]/85 px-3.5 py-2.5">
      <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-[#00D9FF] uppercase">
        <Quote className="h-3 w-3" />
        {label}
      </div>
      <p className="font-mono text-xs leading-relaxed text-[#CBD5F5]">“{quote}”</p>
    </blockquote>
  )
}
