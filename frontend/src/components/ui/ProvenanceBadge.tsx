import { Clock, FileText, GitCommitHorizontal, Link2, PencilLine } from 'lucide-react'
import type { ProvenanceSource } from '../../types/briefready'
import { formatTimestamp } from '../../utils/readiness'

const PROVENANCE_CONFIG: Record<
  ProvenanceSource,
  {
    label: string
    classes: string
    Icon: typeof FileText
  }
> = {
  ORIGINAL_REQUEST: {
    label: 'Original Request',
    classes: 'border-[#386BFF]/40 bg-[#386BFF]/15 text-[#9EC0FF]',
    Icon: FileText,
  },
  CLARITY_LINK: {
    label: 'Clarity Link',
    classes: 'border-[#00D9FF]/40 bg-[#00D9FF]/15 text-[#7AEFFF]',
    Icon: Link2,
  },
  CHANGE_ORDER: {
    label: 'Change Order',
    classes: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
    Icon: GitCommitHorizontal,
  },
  MANUAL_EDIT: {
    label: 'Manual Edit',
    classes: 'border-purple-400/40 bg-purple-500/15 text-purple-200',
    Icon: PencilLine,
  },
}

interface ProvenanceBadgeProps {
  source: ProvenanceSource
  timestamp?: string | null
  compact?: boolean
}

export function ProvenanceBadge({ source, timestamp, compact = false }: ProvenanceBadgeProps) {
  const { label, classes, Icon } = PROVENANCE_CONFIG[source]
  const formatted = formatTimestamp(timestamp)

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${classes}`}
      >
        <Icon className="h-3 w-3 shrink-0" />
        {label}
      </span>
      {!compact && formatted && (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#94A3C8]">
          <Clock className="h-3 w-3 text-[#94A3C8]/70" />
          {formatted}
        </span>
      )}
    </span>
  )
}
