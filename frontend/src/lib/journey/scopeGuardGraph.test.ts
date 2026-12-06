import { describe, expect, it } from 'vitest';
import { scopeCheckToAtlas } from './scopeGuardGraph';
import { briefToAtlas } from '../atlas/briefToAtlas';
import { item, makeBrief } from './fixtures';
import type { ScopeCheckResponse } from '../../types/brief';

const result: ScopeCheckResponse = {
  briefId: 'brf_1',
  checkedAt: '2026-01-05T10:00:00.000Z',
  summary: { inScopeCount: 1, greyAreaCount: 1, outOfScopeCount: 1 },
  changeOrderReply: 'draft',
  diffs: [
    { id: 'd1', requestedText: 'Blog', verdict: 'IN_SCOPE', newMessageQuote: 'a blog', baselineQuote: 'q', rationale: 'r', suggestedImpact: 'none' },
    { id: 'd2', requestedText: 'Dark mode', verdict: 'GREY_AREA', newMessageQuote: 'dark', baselineQuote: null, rationale: 'r', suggestedImpact: 'maybe' },
    { id: 'd3', requestedText: 'Shop', verdict: 'OUT_OF_SCOPE', newMessageQuote: 'shop', baselineQuote: 'zzz', rationale: 'r', suggestedImpact: 'extra' },
  ],
};

describe('scopeCheckToAtlas', () => {
  const brief = makeBrief({ items: [item({ id: 'a', verbatimQuote: 'q' })] });
  const graph = scopeCheckToAtlas(brief, result);

  it('keeps the brief graph and adds one scope-change node per verdict', () => {
    const scope = graph.nodes.filter((n) => n.kind === 'scopeChange');
    expect(scope.map((n) => n.status)).toEqual(['CONFIRMED', 'UNCLEAR', 'EXCLUDED']);
    expect(graph.nodes.filter((n) => n.kind === 'requirement')).toHaveLength(1);
  });

  it('shows the suggested impact as impact, never as a source', () => {
    const [first] = graph.nodes.filter((n) => n.kind === 'scopeChange');
    expect(first.provenance).toBeUndefined();
    expect(first.detail).toBe('r Suggested impact: none');
  });

  it('attaches every verdict to the hub', () => {
    const toHub = graph.edges.filter((e) => e.from === 'hub' && e.to.startsWith('sc:'));
    expect(toHub).toHaveLength(3);
  });

  it('links a verdict to a requirement only when the baseline quote matches exactly', () => {
    const concerns = graph.edges.filter((e) => e.kind === 'concerns' && e.from.startsWith('sc:'));
    expect(concerns).toEqual([{ id: 'sc:d1>req:a', from: 'sc:d1', to: 'req:a', kind: 'concerns' }]);
  });

  it('does not mutate the brief graph', () => {
    const base = briefToAtlas(brief);
    const before = JSON.stringify(base);
    scopeCheckToAtlas(brief, result);
    expect(JSON.stringify(base)).toBe(before);
  });

  it('returns the plain brief graph for an empty check', () => {
    const empty = scopeCheckToAtlas(brief, { ...result, diffs: [] });
    expect(empty.nodes).toEqual(briefToAtlas(brief).nodes);
  });
});
