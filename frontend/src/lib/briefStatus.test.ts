import { describe, expect, it } from 'vitest';
import { clarityStatusLabel, latestActivity } from './briefStatus';
import type { BriefDetail } from '../types/brief';

const base = {
  id: 'b1',
  title: 't',
  rawMessage: 'm',
  detectedLanguage: 'en',
  outputLanguage: 'en',
  readinessScore: 10,
  isLocked: false,
  items: [],
  vagueTerms: [],
  unsettledDecisions: [],
  checklist: [],
  questions: [],
} satisfies BriefDetail;

const item = (timestamp: string) => ({
  id: timestamp,
  category: 'FEATURE' as const,
  label: 'l',
  value: 'v',
  tier: 'CONFIRMED' as const,
  provenance: { source: 'Original Request' as const, timestamp },
});

describe('latestActivity', () => {
  it('returns null when nothing is timestamped', () => {
    expect(latestActivity(base)).toBeNull();
  });

  it('picks the newest item, receipt or lock time', () => {
    const brief: BriefDetail = {
      ...base,
      items: [item('2026-01-01T10:00:00.000Z'), item('2026-01-03T10:00:00.000Z')],
      lockedAt: '2026-01-02T10:00:00.000Z',
      clarityReceipt: [
        { itemId: 'x', label: 'l', question: 'q', answer: 'a', isCustom: false, answeredAt: '2026-01-04T10:00:00.000Z' },
      ],
    };
    expect(latestActivity(brief)).toBe('2026-01-04T10:00:00.000Z');
  });

  it('ignores unparseable timestamps', () => {
    expect(latestActivity({ ...base, items: [item('nope'), item('2026-01-01T10:00:00.000Z')] })).toBe(
      '2026-01-01T10:00:00.000Z'
    );
  });
});

describe('clarityStatusLabel', () => {
  it('says none when no link exists', () => {
    expect(clarityStatusLabel(null)).toBe('No Clarity Link');
    expect(clarityStatusLabel(undefined)).toBe('No Clarity Link');
  });

  it('maps each backend status', () => {
    const link = { token: 't', url: 'u', expiresAt: 'e' };
    expect(clarityStatusLabel({ ...link, status: 'ACTIVE' })).toBe('Clarity Link active');
    expect(clarityStatusLabel({ ...link, status: 'SUBMITTED' })).toBe('Client answered');
    expect(clarityStatusLabel({ ...link, status: 'EXPIRED' })).toBe('Clarity Link expired');
    expect(clarityStatusLabel({ ...link, status: 'REVOKED' })).toBe('Clarity Link revoked');
  });
});
