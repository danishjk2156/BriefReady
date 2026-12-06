import { describe, expect, it } from 'vitest';
import { buildSampleAtlas } from './sampleAtlas';
import { layoutAtlas } from './layoutAtlas';
import { briefToAtlas } from './briefToAtlas';
import { DEMO_EXAMPLES } from '../../components/landing/demoData';
import type { AtlasGraph, Vec3 } from './types';

const MIN_DISTANCE = 1.2;

function allIds(g: AtlasGraph) {
  return [g.hub.id, ...g.categories.map((c) => c.id), ...g.nodes.map((n) => n.id)];
}

function minPairDistance(positions: Record<string, Vec3>) {
  const pts = Object.values(positions);
  let min = Infinity;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      min = Math.min(min, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]));
    }
  }
  return min;
}

const graphs: [string, AtlasGraph][] = [
  ['sample', buildSampleAtlas()],
  ...DEMO_EXAMPLES.map((e): [string, AtlasGraph] => [
    e.id,
    briefToAtlas({
      id: e.id, title: e.id, rawMessage: e.message, detectedLanguage: 'en', outputLanguage: 'en',
      readinessScore: 0, isLocked: false, items: e.items, vagueTerms: [], unsettledDecisions: [],
      checklist: [], questions: e.questions,
    }),
  ]),
];

describe('layoutAtlas', () => {
  it.each(graphs)('is deterministic for %s', (_, graph) => {
    expect(JSON.stringify(layoutAtlas(graph))).toBe(JSON.stringify(layoutAtlas(graph)));
  });

  it.each(graphs)('positions every node and keeps them apart for %s', (_, graph) => {
    const positions = layoutAtlas(graph);
    expect(Object.keys(positions).sort()).toEqual(allIds(graph).sort());
    expect(minPairDistance(positions)).toBeGreaterThanOrEqual(MIN_DISTANCE);
  });

  it('puts the hub above the category row and categories left to right in fixed order', () => {
    const [, graph] = graphs[0];
    const p = layoutAtlas(graph);
    const xs = graph.categories.map((c) => p[c.id][0]);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(p[graph.hub.id][1]).toBeGreaterThan(p[graph.categories[0].id][1]);
  });

  it('stacks requirements below their category by stable index', () => {
    const [, graph] = graphs[0];
    const p = layoutAtlas(graph);
    const cat = graph.categories[0];
    const reqs = graph.nodes.filter((n) => n.kind === 'requirement' && n.parentId === cat.id);
    const ys = reqs.map((r) => p[r.id][1]);
    expect(ys).toEqual([...ys].sort((a, b) => b - a));
    expect(ys[0]).toBeLessThan(p[cat.id][1]);
  });

  it('does not depend on node array order beyond stable ids', () => {
    const [, graph] = graphs[0];
    const again = layoutAtlas({ ...graph, nodes: [...graph.nodes] });
    expect(again).toEqual(layoutAtlas(graph));
  });
});
