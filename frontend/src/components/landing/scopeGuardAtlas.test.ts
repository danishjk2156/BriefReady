import { describe, expect, it } from 'vitest';
import { buildScopeGuardAtlas } from './scopeGuardAtlas';

describe('buildScopeGuardAtlas', () => {
  const graph = buildScopeGuardAtlas();
  const changes = graph.nodes.filter((n) => n.kind === 'scopeChange');

  it('draws one scope-change node per verdict with its own status', () => {
    expect(changes.map((n) => n.status)).toEqual(['CONFIRMED', 'UNCLEAR', 'EXCLUDED']);
  });

  it('ties a verdict to a baseline item only when the quotes match exactly', () => {
    const concerns = graph.edges.filter((e) => e.kind === 'concerns');
    expect(concerns).toEqual([{ id: 'sc:sg1>req:sb2', from: 'sc:sg1', to: 'req:sb2', kind: 'concerns' }]);
  });

  it('marks every node as illustrative sample data', () => {
    expect(graph.nodes.every((n) => n.sample)).toBe(true);
    expect(graph.hub.sample).toBe(true);
  });
});
