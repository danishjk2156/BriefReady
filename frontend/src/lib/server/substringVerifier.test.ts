import { describe, expect, it } from 'vitest';
import type { AuditItem } from '../../types/brief';
import { enforceZeroFabrication, verifySubstringQuote } from './substringVerifier';

describe('substringVerifier', () => {
  it('matches exact substrings with exact character offsets', () => {
    const raw = 'Need a modern bakery website ASAP with contact form.';
    const match = verifySubstringQuote(raw, 'bakery website');
    expect(match).not.toBeNull();
    expect(match?.matchMode).toBe('exact');
    expect(raw.slice(match!.offset.start, match!.offset.end)).toBe('bakery website');
  });

  it('matches smart-quote, case, and whitespace variations while mapping back to original offsets', () => {
    const raw = 'Client wrote: “Build   a MODERN\tbakery website” by Friday.';
    const match = verifySubstringQuote(raw, '"build a modern bakery website"');
    expect(match).not.toBeNull();
    expect(match?.matchMode).toBe('normalized');
    expect(raw.slice(match!.offset.start, match!.offset.end)).toBe('“Build   a MODERN\tbakery website”');
  });

  it('preserves non-English and RTL substrings with exact offsets', () => {
    const raw = 'نريد موقع إلكتروني حديث لمتجرنا بأسرع وقت ممكن.';
    const match = verifySubstringQuote(raw, 'موقع إلكتروني حديث');
    expect(match).not.toBeNull();
    expect(raw.slice(match!.offset.start, match!.offset.end)).toBe('موقع إلكتروني حديث');
  });

  it('downgrades unverified CONFIRMED claims to UNCLEAR under Zero-Fabrication', () => {
    const raw = 'Build a bakery website ASAP.';
    const items: AuditItem[] = [
      {
        id: 'itm_1',
        category: 'FEATURE',
        label: 'Hallucinated Blog',
        value: 'Full blog CMS',
        tier: 'CONFIRMED',
        verbatimQuote: 'full blog CMS with comments',
        verifiedOffset: null,
        provenance: { source: 'Original Request', timestamp: '2026-12-05T12:00:00Z' },
      },
      {
        id: 'itm_2',
        category: 'DELIVERABLE',
        label: 'Website',
        value: 'Bakery website',
        tier: 'CONFIRMED',
        verbatimQuote: 'bakery website',
        verifiedOffset: null,
        provenance: { source: 'Original Request', timestamp: '2026-12-05T12:00:00Z' },
      },
    ];

    const verified = enforceZeroFabrication(raw, items);
    expect(verified[0].tier).toBe('UNCLEAR');
    expect(verified[0].verbatimQuote).toBeNull();
    expect(verified[1].tier).toBe('CONFIRMED');
    expect(verified[1].confirmationState).toBe('CLIENT_CONFIRMED');
    expect(verified[1].verifiedOffset).toEqual({ start: 8, end: 22 });
  });
});
