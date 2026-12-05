import type { ProvenanceSource, RequirementItem } from '../types/briefready'

export interface ReadinessMetrics {
  confirmedCount: number
  unclearCount: number
  missingCount: number
  totalCount: number
  percentage: number
}

/**
 * Computes Scope Readiness strictly per specification:
 * Readiness = Confirmed / (Confirmed + Unclear + Missing) * 100
 */
export function calculateReadiness(requirements: RequirementItem[]): ReadinessMetrics {
  let confirmedCount = 0
  let unclearCount = 0
  let missingCount = 0

  for (const req of requirements) {
    if (req.tier === 'CONFIRMED') confirmedCount += 1
    else if (req.tier === 'UNCLEAR') unclearCount += 1
    else if (req.tier === 'MISSING') missingCount += 1
  }

  const totalCount = confirmedCount + unclearCount + missingCount
  const percentage = totalCount === 0 ? 0 : Math.round((confirmedCount / totalCount) * 100)

  return {
    confirmedCount,
    unclearCount,
    missingCount,
    totalCount,
    percentage,
  }
}

export function countByProvenance(
  items: Array<{ provenance: ProvenanceSource }>
): Record<ProvenanceSource, number> {
  const counts: Record<ProvenanceSource, number> = {
    ORIGINAL_REQUEST: 0,
    CLARITY_LINK: 0,
    CHANGE_ORDER: 0,
    MANUAL_EDIT: 0,
  }
  for (const item of items) {
    counts[item.provenance] += 1
  }
  return counts
}

export function formatTimestamp(iso?: string | null): string {
  if (!iso) return ''
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return iso
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
