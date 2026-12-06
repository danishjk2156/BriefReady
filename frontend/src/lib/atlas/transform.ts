import type { ScopeDiffItem, ScopeVerdict } from '../../types/brief';
import { statusSummary } from './status';
import type { AtlasGraph, AtlasNode, AtlasStatus } from './types';

const VERDICT_STATUS: Record<ScopeVerdict, AtlasStatus> = {
  IN_SCOPE: 'CONFIRMED',
  GREY_AREA: 'UNCLEAR',
  OUT_OF_SCOPE: 'EXCLUDED',
};

export function scopeDiffToNode(diff: ScopeDiffItem): AtlasNode {
  return {
    id: `sc:${diff.id}`,
    kind: 'scopeChange',
    label: diff.requestedText,
    detail: diff.rationale,
    status: VERDICT_STATUS[diff.verdict],
    parentId: 'hub',
    quote: diff.newMessageQuote,
    provenance: diff.suggestedImpact,
  };
}

/**
 * Records an answer to a question card: the asked requirement and the question both become
 * CONFIRMED. Returns the same graph when the id is not a question with a known target.
 */
export function applyAnswer(graph: AtlasGraph, questionId: string, answer: string): AtlasGraph {
  const question = graph.nodes.find((n) => n.id === questionId && n.kind === 'question');
  if (!question?.targetId || !graph.nodes.some((n) => n.id === question.targetId)) return graph;

  const nodes = graph.nodes.map((n): AtlasNode => {
    if (n.id === question.targetId) {
      return { ...n, status: 'CONFIRMED', tier: 'CONFIRMED', detail: answer, provenance: 'Illustrative answer' };
    }
    return n.id === questionId ? { ...n, status: 'CONFIRMED' } : n;
  });
  const categories = graph.categories.map((c) => ({
    ...c,
    detail: statusSummary(nodes.filter((n) => n.kind === 'requirement' && n.parentId === c.id).map((n) => n.status)),
  }));
  return { ...graph, nodes, categories };
}
