import type { AuditItem } from '@/types/brief';

export interface ReadinessSummary {
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  totalCount: number;
  score: number; // 0-100
}

export function calculateReadinessScore(
  confirmedCount: number,
  unclearCount: number,
  missingCount: number
): number {
  const total = confirmedCount + unclearCount + missingCount;
  if (total <= 0) return 0;
  return Math.round((confirmedCount / total) * 100);
}

export function summarizeReadiness(items: AuditItem[]): ReadinessSummary {
  let confirmedCount = 0;
  let unclearCount = 0;
  let missingCount = 0;

  for (const item of items) {
    if (item.tier === 'CONFIRMED') confirmedCount += 1;
    else if (item.tier === 'UNCLEAR') unclearCount += 1;
    else missingCount += 1;
  }

  return {
    confirmedCount,
    unclearCount,
    missingCount,
    totalCount: confirmedCount + unclearCount + missingCount,
    score: calculateReadinessScore(confirmedCount, unclearCount, missingCount),
  };
}
