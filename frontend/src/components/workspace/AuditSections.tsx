import { AlertOctagon, CheckCircle2, HelpCircle } from 'lucide-react'
import type { RequirementItem, RequirementTier } from '../../types/briefready'
import { RequirementCard } from './RequirementCard'

interface TierSectionProps {
  items: RequirementItem[]
  loadingAction: string | null
  locked?: boolean
  onSaveRequirement: (
    requirementId: string,
    patch: Partial<Pick<RequirementItem, 'title' | 'description' | 'tier'>>
  ) => Promise<boolean>
}

interface TierMeta {
  tier: RequirementTier
  heading: string
  subtitle: string
  badgeClass: string
  emptyMessage: string
  Icon: typeof CheckCircle2
}

const TIER_META: Record<RequirementTier, TierMeta> = {
  CONFIRMED: {
    tier: 'CONFIRMED',
    heading: 'Confirmed Requirements',
    subtitle: 'Explicitly stated by the client with direct source evidence.',
    badgeClass: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
    emptyMessage: 'No confirmed requirements audited yet.',
    Icon: CheckCircle2,
  },
  UNCLEAR: {
    tier: 'UNCLEAR',
    heading: 'Unclear Requirements',
    subtitle: 'Mentioned by the client, but ambiguous in scope, behavior, or deadline.',
    badgeClass: 'border-amber-400/35 bg-amber-500/15 text-amber-300',
    emptyMessage: 'No unclear items flagged.',
    Icon: HelpCircle,
  },
  MISSING: {
    tier: 'MISSING',
    heading: 'Missing Requirements',
    subtitle: 'Critical delivery details omitted completely from the request.',
    badgeClass: 'border-rose-400/35 bg-rose-500/15 text-rose-300',
    emptyMessage: 'No missing requirements detected.',
    Icon: AlertOctagon,
  },
}

function AuditTierSection({
  meta,
  items,
  loadingAction,
  locked,
  onSaveRequirement,
}: TierSectionProps & { meta: TierMeta }) {
  const { Icon } = meta

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${meta.badgeClass}`}
          >
            <Icon className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-[#F5F7FF]">{meta.heading}</h3>
            <p className="text-xs text-[#94A3C8]">{meta.subtitle}</p>
          </div>
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 font-mono text-xs ${meta.badgeClass}`}>
          {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#386BFF]/25 bg-[#080B1E]/50 px-4 py-4 text-xs text-[#94A3C8]">
          {meta.emptyMessage}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <RequirementCard
              key={item.id}
              item={item}
              disabled={locked}
              isSaving={loadingAction === `req-${item.id}`}
              onSave={onSaveRequirement}
            />
          ))}
        </div>
      )}
    </section>
  )
}

export function ConfirmedSection(props: TierSectionProps) {
  return <AuditTierSection meta={TIER_META.CONFIRMED} {...props} />
}

export function UnclearSection(props: TierSectionProps) {
  return <AuditTierSection meta={TIER_META.UNCLEAR} {...props} />
}

export function MissingSection(props: TierSectionProps) {
  return <AuditTierSection meta={TIER_META.MISSING} {...props} />
}
