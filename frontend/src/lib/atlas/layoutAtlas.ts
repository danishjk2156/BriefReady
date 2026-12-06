import type { AtlasGraph, AtlasNode, AtlasPositions, Vec3 } from './types';

const COLUMN_GAP = 7.0;
const ROW_GAP = 2.9;
const HEADER_GAP = 3.4;
const HUB_Y = 6.6;
const HUB_Z = 2.6;
const CATEGORY_Y = 2.7;
const WALL_CURVE = 24;
const ROW_STEP_Z = 0.72;
const SATELLITE_X = 4.4;
const SATELLITE_Z = 2.8;
const SATELLITE_STACK = 2.2;
const LOOSE_GAP_Y = 2.3;
const LOOSE_PER_ROW = 6;

/** Rounded so identical input is byte-identical on every engine; `+ 0` drops -0. */
const r = (n: number): number => Math.round(n * 1e4) / 1e4 + 0;
const vec = (x: number, y: number, z: number): Vec3 => [r(x), r(y), r(z)];
const wallZ = (x: number): number => -(x * x) / WALL_CURVE;

/**
 * Deterministic 3D architectural amphitheater layout:
 * hub elevated forward, categories arrayed along a curved 3D arc, requirements terraced
 * outward below each category, evidence and questions floating in front as satellites,
 * decisions and scope-changes beneath. Zero randomness.
 */
export function layoutAtlas(graph: AtlasGraph): AtlasPositions {
  const positions: Record<string, Vec3> = { [graph.hub.id]: vec(0, HUB_Y, HUB_Z) };
  const count = graph.categories.length;

  graph.categories.forEach((cat, index) => {
    const x = (index - (count - 1) / 2) * COLUMN_GAP;
    positions[cat.id] = vec(x, CATEGORY_Y, wallZ(x));
  });

  const requirementIds = new Set(graph.nodes.filter((n) => n.kind === 'requirement').map((n) => n.id));
  const categoryIds = new Set(graph.categories.map((c) => c.id));
  let deepestRow = 0;

  for (const cat of graph.categories) {
    const [x, y, z] = positions[cat.id];
    graph.nodes
      .filter((n) => n.kind === 'requirement' && n.parentId === cat.id)
      .forEach((req, row) => {
        positions[req.id] = vec(x, y - HEADER_GAP - row * ROW_GAP, z + row * ROW_STEP_Z);
        deepestRow = Math.max(deepestRow, row + 1);
      });
  }

  const slot = new Map<string, number>();
  const loose: AtlasNode[] = [];
  for (const node of graph.nodes) {
    const parent = node.parentId ?? '';
    if (node.kind === 'requirement' && categoryIds.has(parent)) continue;
    if ((node.kind === 'evidence' || node.kind === 'question') && requirementIds.has(parent)) {
      const [px, py, pz] = positions[parent];
      const side = node.kind === 'evidence' ? -1 : 1;
      const k = slot.get(`${parent}|${node.kind}`) ?? 0;
      slot.set(`${parent}|${node.kind}`, k + 1);
      positions[node.id] = vec(px + side * SATELLITE_X, py - k * SATELLITE_STACK, pz + SATELLITE_Z);
      continue;
    }
    loose.push(node);
  }

  const baseY = CATEGORY_Y - HEADER_GAP - Math.max(deepestRow - 1, 0) * ROW_GAP - LOOSE_GAP_Y;
  loose.forEach((node, i) => {
    const row = Math.floor(i / LOOSE_PER_ROW);
    const inRow = Math.min(LOOSE_PER_ROW, loose.length - row * LOOSE_PER_ROW);
    const x = ((i % LOOSE_PER_ROW) - (inRow - 1) / 2) * COLUMN_GAP;
    positions[node.id] = vec(x, baseY - row * ROW_GAP, wallZ(x));
  });

  return positions;
}
