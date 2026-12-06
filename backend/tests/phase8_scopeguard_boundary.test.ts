import { describe, expect, it } from 'vitest';
import type { BriefDetail } from '../src/schemas/audit.schema.js';
import { evaluateScopeDiff } from '../src/services/scopeGuard.service.js';

describe('ScopeGuard separate-product boundary protection', () => {
  it('classifies a native iOS application request against an approved bakery website-only baseline as OUT_OF_SCOPE without describing it as an addition to the bakery website', () => {
    const approvedBakeryWebsiteBrief: BriefDetail = {
      id: 'brf_bakery_web_01',
      title: 'Artisan Bakery Website',
      rawMessage: 'Build a five-page bakery website with an online menu and contact form.',
      detectedLanguage: 'en',
      outputLanguage: 'en',
      readinessScore: 100,
      isLocked: true,
      lockedAt: '2026-12-01T10:00:00.000Z',
      items: [
        {
          id: 'itm_web_1',
          category: 'DELIVERABLE',
          label: 'Bakery Website',
          value: 'Five-page bakery website with online menu and contact form',
          tier: 'CONFIRMED',
          confirmationState: 'CLIENT_CONFIRMED',
          verbatimQuote: 'five-page bakery website with an online menu and contact form',
          translatedGloss: null,
          verifiedOffset: { start: 8, end: 68 },
          vagueTerm: null,
          provenance: { source: 'Original Request', timestamp: '2026-12-01T10:00:00.000Z' },
        },
      ],
      vagueTerms: [],
      unsettledDecisions: [],
      checklist: [],
      questions: [],
      explicitExclusions: [],
      acceptanceCriteria: [],
      collisions: [],
    };

    const result = evaluateScopeDiff(
      approvedBakeryWebsiteBrief,
      'Can we also build a native iOS application for the bakery?',
      'collaborative'
    );

    expect(result.summary.outOfScopeCount).toBe(1);
    expect(result.summary.greyAreaCount).toBe(0);
    expect(result.summary.inScopeCount).toBe(0);
    expect(result.diffs).toHaveLength(1);

    const diff = result.diffs[0]!;
    expect(diff.verdict).toBe('OUT_OF_SCOPE');
    expect(diff.newMessageQuote).toContain('native iOS application');
    expect(diff.baselineQuote).toContain('bakery website');
    expect(diff.rationale.toLowerCase()).toContain('separate product');
    expect(diff.rationale.toLowerCase()).toContain('preserved');
    expect(diff.rationale.toLowerCase()).not.toMatch(/\baddition to the bakery website\b/);
    expect(result.changeOrderReply.toLowerCase()).toContain('separate product');
    expect(result.changeOrderReply.toLowerCase()).not.toContain('these additions');

    // Verify approved baseline object was not mutated
    expect(approvedBakeryWebsiteBrief.items).toHaveLength(1);
    expect(approvedBakeryWebsiteBrief.isLocked).toBe(true);
  });
});
