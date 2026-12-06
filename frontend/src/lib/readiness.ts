import type { AuditItem, ReadinessBreakdown, ScopeCollision } from '@/types/brief';

export interface ReadinessSummary {
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  totalCount: number;
  score: number; // 0-100
  openCriticalCount: number;
  openWarningCount: number;
  cappedAt79: boolean;
}

export function calculateReadinessScore(
  confirmedCount: number,
  unclearCount: number,
  missingCount: number,
  openCriticalCount: number = 0,
  openWarningCount: number = 0
): number {
  const total = confirmedCount + unclearCount + missingCount;
  if (total <= 0) return 0;
  const raw = Math.round((confirmedCount / total) * 100);
  const penalized = Math.max(0, raw - 15 * openCriticalCount - 5 * openWarningCount);
  return openCriticalCount > 0 ? Math.min(79, penalized) : penalized;
}

export function summarizeReadiness(
  items: AuditItem[],
  collisions: ScopeCollision[] = [],
  backendBreakdown?: ReadinessBreakdown
): ReadinessSummary {
  if (backendBreakdown) {
    return {
      confirmedCount: backendBreakdown.confirmedCount,
      unclearCount: backendBreakdown.unclearCount,
      missingCount: backendBreakdown.missingCount,
      totalCount:
        backendBreakdown.confirmedCount +
        backendBreakdown.unclearCount +
        backendBreakdown.missingCount,
      score: backendBreakdown.finalScore,
      openCriticalCount: backendBreakdown.openCriticalCount,
      openWarningCount: backendBreakdown.openWarningCount,
      cappedAt79: backendBreakdown.cappedAt79,
    };
  }

  let confirmedCount = 0;
  let unclearCount = 0;
  let missingCount = 0;

  for (const item of items) {
    if (item.tier === 'CONFIRMED') confirmedCount += 1;
    else if (item.tier === 'UNCLEAR') unclearCount += 1;
    else missingCount += 1;
  }

  const openCriticalCount = collisions.filter(
    (c) => c.status === 'open' && c.severity === 'CRITICAL'
  ).length;
  const openWarningCount = collisions.filter(
    (c) => c.status === 'open' && c.severity === 'WARNING'
  ).length;

  return {
    confirmedCount,
    unclearCount,
    missingCount,
    totalCount: confirmedCount + unclearCount + missingCount,
    score: calculateReadinessScore(
      confirmedCount,
      unclearCount,
      missingCount,
      openCriticalCount,
      openWarningCount
    ),
    openCriticalCount,
    openWarningCount,
    cappedAt79: openCriticalCount > 0,
  };
}
