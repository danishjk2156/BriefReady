import type { AuditItem, ProvenanceSource, VerifiedOffset } from '@/types/brief'

export interface ReadinessStats {
  confirmedCount: number
  unclearCount: number
  missingCount: number
  totalCount: number
  score: number
}

/**
 * Deterministic Scope Readiness formula from PRD.md Section 3.7:
 * Scope Readiness (%) = round((Confirmed / (Confirmed + Unclear + Missing)) * 100)
 */
export function computeReadinessStats(items: AuditItem[]): ReadinessStats {
  let confirmedCount = 0
  let unclearCount = 0
  let missingCount = 0

  for (const item of items) {
    if (item.tier === 'CONFIRMED') confirmedCount += 1
    else if (item.tier === 'UNCLEAR') unclearCount += 1
    else if (item.tier === 'MISSING') missingCount += 1
  }

  const totalCount = confirmedCount + unclearCount + missingCount
  const score = totalCount === 0 ? 0 : Math.round((confirmedCount / totalCount) * 100)

  return {
    confirmedCount,
    unclearCount,
    missingCount,
    totalCount,
    score,
  }
}

export function countProvenanceSources(items: AuditItem[]): Record<ProvenanceSource, number> {
  const counts: Record<ProvenanceSource, number> = {
    'Original Request': 0,
    'Clarity Link': 0,
    'Manual Edit': 0,
    'Change Order': 0,
  }
  for (const item of items) {
    counts[item.provenance.source] += 1
  }
  return counts
}

export interface TextSegments {
  before: string
  highlighted: string
  after: string
}

/**
 * Safe React slicing by verified character offsets (ARCHITECTURE.md Section 3).
 * Never uses dangerouslySetInnerHTML.
 */
export function sliceByVerifiedOffset(
  rawMessage: string,
  offset?: VerifiedOffset | null
): TextSegments | null {
  if (!offset) return null
  const { start, end } = offset
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end <= start ||
    end > rawMessage.length
  ) {
    return null
  }
  return {
    before: rawMessage.slice(0, start),
    highlighted: rawMessage.slice(start, end),
    after: rawMessage.slice(end),
  }
}

export function formatIsoTimestamp(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
