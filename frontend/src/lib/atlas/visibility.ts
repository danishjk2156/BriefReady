import type { AtlasGraph } from './types';

export interface VisibilityState {
  expanded: ReadonlySet<string>;
  selectedId: string | null;
  showDetails: boolean;
}

/** Subset of the graph to draw: collapsed categories hide their cards, satellites need a reason to show. */
export function visibleGraph(graph: AtlasGraph, state: VisibilityState): AtlasGraph {
  const nodes = graph.nodes.filter((n) => {
    if (!n.category) return true;
    if (!state.expanded.has(`cat:${n.category}`)) return false;
    if (n.kind !== 'evidence' && n.kind !== 'question') return true;
    return state.showDetails || state.selectedId === n.id || state.selectedId === n.parentId;
  });
  const ids = new Set([graph.hub.id, ...graph.categories.map((c) => c.id), ...nodes.map((n) => n.id)]);
  return { ...graph, nodes, edges: graph.edges.filter((e) => ids.has(e.from) && ids.has(e.to)) };
}
