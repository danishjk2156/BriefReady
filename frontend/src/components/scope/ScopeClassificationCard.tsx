import { AlertTriangle, CheckCircle2, Quote, ShieldAlert } from 'lucide-react'
import type { ScopeClassification, ScopeComparisonItem } from '../../types/briefready'

const CLASSIFICATION_STYLES: Record<
  ScopeClassification,
  {
    label: string
    badgeClass: string
    borderClass: string
    Icon: typeof CheckCircle2
  }
> = {
  IN_SCOPE: {
    label: 'In-Scope',
    badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
    borderClass: 'border-emerald-400/25',
    Icon: CheckCircle2,
  },
  GREY_AREA: {
    label: 'Grey Area',
    badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
    borderClass: 'border-amber-400/25',
    Icon: AlertTriangle,
  },
  OUT_OF_SCOPE: {
    label: 'Out-of-Scope',
    badgeClass: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
    borderClass: 'border-rose-400/30',
    Icon: ShieldAlert,
  },
}

interface ScopeClassificationCardProps {
  item: ScopeComparisonItem
}

export function ScopeClassificationCard({ item }: ScopeClassificationCardProps) {
  const style = CLASSIFICATION_STYLES[item.classification]
  const { Icon } = style

  return (
    <article className={`br-glass-card rounded-2xl border p-5 ${style.borderClass}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-base font-bold text-[#F5F7FF]">{item.title}</h4>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold ${style.badgeClass}`}
        >
          <Icon className="h-3.5 w-3.5" />
          {style.label}
        </span>
      </div>

      <p className="mt-2 text-sm text-[#CBD5F5]">{item.summary}</p>
      <p className="mt-1.5 text-xs text-[#94A3C8]">{item.rationale}</p>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-[#386BFF]/25 bg-[#080B1E]/85 p-3.5">
          <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-[#00D9FF] uppercase">
            <Quote className="h-3 w-3" />
            Original Baseline Quotation
          </p>
          <p className="mt-1.5 font-mono text-xs leading-relaxed text-[#CBD5F5]">
            {item.originalRequirementQuote
              ? `“${item.originalRequirementQuote}”`
              : 'Not present in locked baseline.'}
          </p>
        </div>

        <div className="rounded-xl border border-amber-400/25 bg-[#080B1E]/85 p-3.5">
          <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-amber-300 uppercase">
            <Quote className="h-3 w-3" />
            New Request Quotation
          </p>
          <p className="mt-1.5 font-mono text-xs leading-relaxed text-[#CBD5F5]">
            “{item.newRequestQuote}”
          </p>
        </div>
      </div>
    </article>
  )
}
