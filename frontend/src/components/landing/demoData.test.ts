import { describe, expect, it } from 'vitest';
import { DEMO_EXAMPLES, SCOPE_GUARD_DEMO } from './demoData';

describe('landing demo data', () => {
  it('ships the three illustrative examples', () => {
    expect(DEMO_EXAMPLES.map((e) => e.id)).toEqual(['website', 'ecommerce', 'mobile']);
  });

  it.each(DEMO_EXAMPLES)('$id: every quote sits at its stated offset', (example) => {
    for (const item of example.items) {
      if (item.tier === 'MISSING') continue;
      const offset = item.verifiedOffset;
      expect(offset, `${item.id} needs an offset`).toBeTruthy();
      expect(example.message.slice(offset!.start, offset!.end)).toBe(item.verbatimQuote);
    }
  });

  it.each(DEMO_EXAMPLES)('$id: missing items carry no quote and read "To be confirmed"', (example) => {
    const missing = example.items.filter((i) => i.tier === 'MISSING');
    expect(missing.length).toBeGreaterThan(0);
    for (const item of missing) {
      expect(item.verbatimQuote ?? null).toBeNull();
      expect(item.value).toBe('To be confirmed');
    }
  });

  it.each(DEMO_EXAMPLES)('$id: every question points at a real item', (example) => {
    const ids = new Set(example.items.map((i) => i.id));
    for (const q of example.questions) expect(ids.has(q.itemId)).toBe(true);
  });

  it('scope guard quotes appear verbatim in their source texts', () => {
    for (const diff of SCOPE_GUARD_DEMO.diffs) {
      expect(SCOPE_GUARD_DEMO.newMessage).toContain(diff.newMessageQuote);
      if (diff.baselineQuote) expect(SCOPE_GUARD_DEMO.baseline).toContain(diff.baselineQuote);
    }
  });

  it('scope guard demo covers all three verdicts with distinct meaning', () => {
    const verdicts = SCOPE_GUARD_DEMO.diffs.map((d) => d.verdict).sort();
    expect(verdicts).toEqual(['GREY_AREA', 'IN_SCOPE', 'OUT_OF_SCOPE']);
  });

  it('scope guard baseline items quote the baseline at their stated offsets', () => {
    expect(SCOPE_GUARD_DEMO.baselineItems.length).toBeGreaterThan(0);
    for (const item of SCOPE_GUARD_DEMO.baselineItems) {
      const offset = item.verifiedOffset!;
      expect(SCOPE_GUARD_DEMO.baseline.slice(offset.start, offset.end)).toBe(item.verbatimQuote);
    }
  });
});
