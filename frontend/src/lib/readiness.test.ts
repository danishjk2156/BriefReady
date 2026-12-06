import { describe, expect, it } from 'vitest';
import { calculateReadinessScore, summarizeReadiness } from './readiness';
import type { AuditItem } from '@/types/brief';

describe('readiness helpers', () => {
  it('computes deterministic readiness percentage', () => {
    expect(calculateReadinessScore(0, 0, 0)).toBe(0);
    expect(calculateReadinessScore(3, 2, 1)).toBe(50);
    expect(calculateReadinessScore(5, 1, 0)).toBe(83);
    expect(calculateReadinessScore(4, 0, 0)).toBe(100);
  });

  it('summarizes audit item tiers accurately', () => {
    const items: AuditItem[] = [
      {
        id: '1',
        category: 'DELIVERABLE',
        label: 'Website',
        value: '5 pages',
        tier: 'CONFIRMED',
        provenance: { source: 'Original Request', timestamp: '2026-12-05T00:00:00Z' },
      },
      {
        id: '2',
        category: 'DATE',
        label: 'Launch',
        value: 'ASAP',
        tier: 'UNCLEAR',
        provenance: { source: 'Original Request', timestamp: '2026-12-05T00:00:00Z' },
      },
      {
        id: '3',
        category: 'CONSTRAINT',
        label: 'Revisions',
        value: 'To be confirmed',
        tier: 'MISSING',
        provenance: { source: 'Original Request', timestamp: '2026-12-05T00:00:00Z' },
      },
    ];

    const summary = summarizeReadiness(items);
    expect(summary).toEqual({
      confirmedCount: 1,
      unclearCount: 1,
      missingCount: 1,
      totalCount: 3,
      score: 33,
      openCriticalCount: 0,
      openWarningCount: 0,
      cappedAt79: false,
    });
    expect(calculateReadinessScore(5, 0, 0, 1, 0)).toBe(79);
  });
});
