import type { BriefDetail, ScopeCheckResponse } from '../../types/brief';
import { scopeCheckToAtlas } from '../../lib/journey/scopeGuardGraph';
import type { AtlasGraph } from '../../lib/atlas/types';
import { SCOPE_GUARD_DEMO } from './demoData';

/** The ScopeGuard demo as an Atlas: the baseline's requirements plus one node per verdict. */
export function buildScopeGuardAtlas(): AtlasGraph {
  const brief: BriefDetail = {
    id: 'sample-baseline',
    title: 'Sample: locked baseline',
    rawMessage: SCOPE_GUARD_DEMO.baseline,
    detectedLanguage: 'en',
    outputLanguage: 'en',
    readinessScore: 0,
    isLocked: true,
    items: SCOPE_GUARD_DEMO.baselineItems,
    vagueTerms: [],
    unsettledDecisions: [],
    checklist: [],
    questions: [],
  };
  const result: ScopeCheckResponse = {
    briefId: brief.id,
    checkedAt: '2026-01-12T09:00:00.000Z',
    summary: { inScopeCount: 1, greyAreaCount: 1, outOfScopeCount: 1 },
    diffs: SCOPE_GUARD_DEMO.diffs,
    changeOrderReply: SCOPE_GUARD_DEMO.changeOrderReply,
  };
  const graph = scopeCheckToAtlas(brief, result);
  const nodes = graph.nodes.map((n) => ({ ...n, sample: true }));
  return { ...graph, hub: { ...graph.hub, detail: 'Illustrative sample, not a live result', sample: true }, nodes };
}
