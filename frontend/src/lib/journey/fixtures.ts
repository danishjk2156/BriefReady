import type { AuditItem, BriefDetail } from '../../types/brief';

export const item = (over: Partial<AuditItem> & { id: string }): AuditItem => ({
  category: 'FEATURE',
  label: `Item ${over.id}`,
  value: 'v',
  tier: 'CONFIRMED',
  verbatimQuote: 'q',
  verifiedOffset: { start: 0, end: 1 },
  provenance: { source: 'Original Request', timestamp: '2026-01-01T10:00:00.000Z' },
  ...over,
});

export const makeBrief = (over: Partial<BriefDetail> = {}): BriefDetail => ({
  id: 'brf_1',
  title: 'Bakery site',
  rawMessage: 'We need a site',
  detectedLanguage: 'en',
  outputLanguage: 'en',
  readinessScore: 50,
  isLocked: false,
  items: [item({ id: 'a' })],
  vagueTerms: [],
  unsettledDecisions: [],
  checklist: [],
  questions: [],
  ...over,
});
