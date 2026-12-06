import { describe, expect, it } from 'vitest';
import { buildSampleAtlas } from './sampleAtlas';
import { moveSelection } from './navigation';

describe('moveSelection', () => {
  const graph = buildSampleAtlas();
  const cat = graph.categories[0];
  const reqs = graph.nodes.filter((n) => n.kind === 'requirement' && n.parentId === cat.id);

  it('moves to the next and previous sibling', () => {
    expect(moveSelection(graph, reqs[0].id, 'ArrowDown')).toBe(reqs[1].id);
    expect(moveSelection(graph, reqs[1].id, 'ArrowUp')).toBe(reqs[0].id);
    expect(moveSelection(graph, reqs[0].id, 'ArrowRight')).toBe(reqs[1].id);
  });

  it('stays put at the ends instead of wrapping', () => {
    expect(moveSelection(graph, reqs[0].id, 'ArrowUp')).toBe(reqs[0].id);
    expect(moveSelection(graph, reqs[reqs.length - 1].id, 'ArrowDown')).toBe(reqs[reqs.length - 1].id);
  });

  it('walks categories left and right', () => {
    expect(moveSelection(graph, graph.categories[0].id, 'ArrowRight')).toBe(graph.categories[1].id);
  });

  it('starts at the first category when nothing is selected', () => {
    expect(moveSelection(graph, null, 'ArrowRight')).toBe(graph.categories[0].id);
  });

  it('ignores unrelated keys and unknown ids', () => {
    expect(moveSelection(graph, reqs[0].id, 'a')).toBe(reqs[0].id);
    expect(moveSelection(graph, 'ghost', 'ArrowDown')).toBe('ghost');
  });
});
