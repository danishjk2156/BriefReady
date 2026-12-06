import { describe, expect, it } from 'vitest';
import type { LlmAuditOutput } from '../src/schemas/audit.schema.js';
import { verifyAuditOutput } from '../src/services/substringVerifier.js';

describe('Phase 9: Clothing Boutique conditional, approximate date, and budget verification', () => {
  const boutiqueMessage =
    'Hi, we want a website for our clothing boutique. It should have a homepage, product catalogue, About Us page, and Contact page. Customers should be able to browse products, see prices, and add items to a cart. Online payment would be great if possible. Prefer a sleek dark theme. Budget is around ₹50,000 and we want to launch within the next month.';

  it('keeps concrete pages/features CONFIRMED while downgrading optional payment, approximate date, and approximate budget to UNCLEAR with verified offsets', () => {
    // Simulate an over-eager LLM marking everything CONFIRMED simply because the words exist in the message
    const llmAudit: LlmAuditOutput = {
      title: 'Clothing Boutique Website',
      detectedLanguage: 'en',
      projectType: 'ECOMMERCE',
      items: [
        {
          id: 'b1',
          category: 'DELIVERABLE',
          label: 'Homepage',
          value: 'Homepage',
          tier: 'CONFIRMED',
          verbatimQuote: 'homepage',
          translatedGloss: null,
          vagueTerm: null
        },
        {
          id: 'b2',
          category: 'DELIVERABLE',
          label: 'Product catalogue',
          value: 'Product catalogue',
          tier: 'CONFIRMED',
          verbatimQuote: 'product catalogue',
          translatedGloss: null,
          vagueTerm: null
        },
        {
          id: 'b3',
          category: 'DELIVERABLE',
          label: 'About Us & Contact pages',
          value: 'About Us page, and Contact page',
          tier: 'CONFIRMED',
          verbatimQuote: 'About Us page, and Contact page',
          translatedGloss: null,
          vagueTerm: null
        },
        {
          id: 'b4',
          category: 'FEATURE',
          label: 'Browse products, prices, and cart',
          value: 'Product browsing, price display, and cart',
          tier: 'CONFIRMED',
          verbatimQuote: 'browse products, see prices, and add items to a cart',
          translatedGloss: null,
          vagueTerm: null
        },
        {
          id: 'b5',
          category: 'FEATURE',
          label: 'Online payment',
          value: 'Online payment',
          tier: 'CONFIRMED',
          verbatimQuote: 'Online payment would be great if possible',
          translatedGloss: null,
          vagueTerm: null
        },
        {
          id: 'b6',
          category: 'CONSTRAINT',
          label: 'Budget',
          value: '₹50,000',
          tier: 'CONFIRMED',
          verbatimQuote: 'around ₹50,000',
          translatedGloss: null,
          vagueTerm: null
        },
        {
          id: 'b7',
          category: 'DATE',
          label: 'Launch target',
          value: 'Within the next month',
          tier: 'CONFIRMED',
          verbatimQuote: 'within the next month',
          translatedGloss: null,
          vagueTerm: null
        },
        {
          id: 'b8',
          category: 'RESPONSIBILITY',
          label: 'Product image & content ownership',
          value: 'To be confirmed',
          tier: 'MISSING',
          verbatimQuote: null,
          translatedGloss: null,
          vagueTerm: null
        }
      ],
      vagueTerms: [],
      unsettledDecisions: [],
      checklist: [],
      questions: []
    };

    const verified = verifyAuditOutput(boutiqueMessage, llmAudit);
    const byId = new Map(verified.items.map((i) => [i.id, i]));

    // Concrete deliverables & features stay CONFIRMED with exact source spans
    expect(byId.get('b1')?.tier).toBe('CONFIRMED');
    expect(byId.get('b2')?.tier).toBe('CONFIRMED');
    expect(byId.get('b3')?.tier).toBe('CONFIRMED');
    expect(byId.get('b4')?.tier).toBe('CONFIRMED');
    expect(
      boutiqueMessage.slice(
        byId.get('b4')!.verifiedOffset!.start,
        byId.get('b4')!.verifiedOffset!.end
      )
    ).toBe('browse products, see prices, and add items to a cart');

    // Optional payment, approximate budget, and approximate relative date are deterministically UNCLEAR
    expect(byId.get('b5')?.tier).toBe('UNCLEAR');
    expect(byId.get('b5')?.vagueTerm?.toLowerCase()).toContain('if possible');
    expect(byId.get('b5')?.verifiedOffset).not.toBeNull();

    expect(byId.get('b6')?.tier).toBe('UNCLEAR');
    expect(byId.get('b6')?.vagueTerm?.toLowerCase()).toBe('around');
    expect(byId.get('b6')?.verifiedOffset).not.toBeNull();

    expect(byId.get('b7')?.tier).toBe('UNCLEAR');
    expect(byId.get('b7')?.vagueTerm?.toLowerCase()).toBe('within the next month');
    expect(byId.get('b7')?.verifiedOffset).not.toBeNull();

    // Missing ownership remains MISSING
    expect(byId.get('b8')?.tier).toBe('MISSING');
    expect(byId.get('b8')?.verbatimQuote).toBeNull();
  });
});
