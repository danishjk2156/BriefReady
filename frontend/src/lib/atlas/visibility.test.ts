import { describe, expect, it } from 'vitest';
import { buildSampleAtlas } from './sampleAtlas';
import { visibleGraph } from './visibility';

describe('visibleGraph', () => {
  const graph = buildSampleAtlas();
  const allCats = new Set(graph.categories.map((c) => c.id));
  const kinds = (g: ReturnType<typeof visibleGraph>) => new Set(g.nodes.map((n) => n.kind));

  it('hides evidence and questions until details are on or their requirement is selected', () => {
    const v = visibleGraph(graph, { expanded: allCats, selectedId: null, showDetails: false });
    expect(kinds(v).has('evidence')).toBe(false);
    expect(kinds(v).has('question')).toBe(false);
    const selected = visibleGraph(graph, { expanded: allCats, selectedId: 'req:w5', showDetails: false });
    expect(selected.nodes.some((n) => n.id === 'ev:w5')).toBe(true);
    expect(selected.nodes.some((n) => n.id === 'q:wq1')).toBe(true);
    expect(selected.nodes.some((n) => n.id === 'ev:w1')).toBe(false);
  });

  it('shows everything when details are on', () => {
    const v = visibleGraph(graph, { expanded: allCats, selectedId: null, showDetails: true });
    expect(kinds(v).has('evidence')).toBe(true);
    expect(kinds(v).has('question')).toBe(true);
  });

  it('collapsing a category hides its descendants and their edges', () => {
    const collapsed = new Set(allCats);
    collapsed.delete(graph.categories[0].id);
    const v = visibleGraph(graph, { expanded: collapsed, selectedId: null, showDetails: true });
    const hidden = graph.nodes.filter((n) => n.category === graph.categories[0].category && n.kind !== 'decision');
    for (const n of hidden) expect(v.nodes.some((x) => x.id === n.id)).toBe(false);
    for (const e of v.edges) {
      const ids = new Set([v.hub.id, ...v.categories.map((c) => c.id), ...v.nodes.map((n) => n.id)]);
      expect(ids.has(e.from) && ids.has(e.to)).toBe(true);
    }
  });
});
