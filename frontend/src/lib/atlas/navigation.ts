import type { AtlasGraph, AtlasNode } from './types';

const BACKWARD = new Set(['ArrowUp', 'ArrowLeft']);
const FORWARD = new Set(['ArrowDown', 'ArrowRight']);

/** Next selection for an arrow key: previous or next card among siblings, never wrapping. */
export function moveSelection(graph: AtlasGraph, selectedId: string | null, key: string): string | null {
  const all: AtlasNode[] = [graph.hub, ...graph.categories, ...graph.nodes];
  if (selectedId === null) {
    return BACKWARD.has(key) || FORWARD.has(key) ? graph.categories[0]?.id ?? null : null;
  }
  const current = all.find((n) => n.id === selectedId);
  if (!current || !(BACKWARD.has(key) || FORWARD.has(key))) return selectedId;

  const siblings = all.filter((n) => n.parentId === current.parentId && n.kind === current.kind);
  const index = siblings.findIndex((n) => n.id === selectedId);
  const next = siblings[index + (FORWARD.has(key) ? 1 : -1)];
  return next ? next.id : selectedId;
}
