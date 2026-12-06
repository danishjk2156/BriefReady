import type { BriefDetail, ScopeCheckResponse } from '../../types/brief';
import { briefToAtlas } from '../atlas/briefToAtlas';
import { scopeDiffToNode } from '../atlas/transform';
import type { AtlasEdge, AtlasGraph } from '../atlas/types';

/**
 * The brief's Atlas plus one scope-change node per verdict. A verdict is tied to a requirement
 * only when its baseline quote is exactly that requirement's quote; nothing is guessed.
 */
export function scopeCheckToAtlas(brief: BriefDetail, result: ScopeCheckResponse): AtlasGraph {
  const base = briefToAtlas(brief);
  // The panel labels `provenance` as a source; a suggested impact is not one.
  const nodes = result.diffs.map((diff) => ({
    ...scopeDiffToNode(diff),
    provenance: undefined,
    detail: `${diff.rationale} Suggested impact: ${diff.suggestedImpact}`,
  }));
  const edges = result.diffs.flatMap((diff, i): AtlasEdge[] => {
    const to = nodes[i].id;
    const owner = diff.baselineQuote ? brief.items.find((it) => it.verbatimQuote === diff.baselineQuote) : undefined;
    const toHub: AtlasEdge = { id: `hub>${to}`, from: 'hub', to, kind: 'contains' };
    return owner ? [toHub, { id: `${to}>req:${owner.id}`, from: to, to: `req:${owner.id}`, kind: 'concerns' }] : [toHub];
  });
  return { ...base, nodes: [...base.nodes, ...nodes], edges: [...base.edges, ...edges] };
}
