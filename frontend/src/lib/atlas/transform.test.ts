import { describe, expect, it } from 'vitest';
import { SCOPE_GUARD_DEMO } from '../../components/landing/demoData';
import { buildSampleAtlas } from './sampleAtlas';
import { applyAnswer, scopeDiffToNode } from './transform';

describe('applyAnswer', () => {
  const graph = buildSampleAtlas();

  it('confirms the asked requirement and its question without mutating the input', () => {
    const before = JSON.stringify(graph);
    const next = applyAnswer(graph, 'q:wq2', 'We split it');
    expect(JSON.stringify(graph)).toBe(before);
    const req = next.nodes.find((n) => n.id === 'req:w6');
    expect(req?.status).toBe('CONFIRMED');
    expect(req?.detail).toBe('We split it');
    expect(next.nodes.find((n) => n.id === 'q:wq2')?.status).toBe('CONFIRMED');
  });

  it('refreshes the category summary', () => {
    const cat = graph.categories.find((c) => c.category === 'RESPONSIBILITY')!;
    const next = applyAnswer(graph, 'q:wq2', 'I will');
    expect(next.categories.find((c) => c.id === cat.id)?.detail).not.toBe(cat.detail);
  });

  it('returns the graph unchanged for unknown or non-question ids', () => {
    expect(applyAnswer(graph, 'req:w1', 'x')).toBe(graph);
    expect(applyAnswer(graph, 'nope', 'x')).toBe(graph);
  });
});

describe('scopeDiffToNode', () => {
  it('maps verdicts to distinct statuses and keeps both quotes', () => {
    const [inScope, grey, out] = SCOPE_GUARD_DEMO.diffs.map(scopeDiffToNode);
    expect(inScope.status).toBe('CONFIRMED');
    expect(grey.status).toBe('UNCLEAR');
    expect(out.status).toBe('EXCLUDED');
    expect(out.kind).toBe('scopeChange');
    expect(out.quote).toBe(SCOPE_GUARD_DEMO.diffs[2].newMessageQuote);
  });
});
