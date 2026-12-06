import type { AuditItem, BriefDetail, ItemCategory } from '../../types/brief';
import { CATEGORY_LABEL, CATEGORY_ORDER, statusSummary } from './status';
import type { AtlasEdge, AtlasEdgeKind, AtlasGraph, AtlasNode, AtlasStatus } from './types';

const edge = (from: string, to: string, kind: AtlasEdgeKind): AtlasEdge => ({
  id: `${from}>${to}`,
  from,
  to,
  kind,
});

function deriveNodeStatus(item: AuditItem): AtlasStatus {
  if (item.confirmationState === 'FREELANCER_ASSUMPTION' && item.tier !== 'CONFIRMED') {
    return 'PROPOSED';
  }
  if (item.category === 'RISK' && item.tier !== 'CONFIRMED') {
    return 'CONFLICT';
  }
  return item.tier;
}

/**
 * Pure projection of a backend brief into deterministic graph data.
 */
export function briefToAtlas(brief: BriefDetail): AtlasGraph {
  const openQuestionsByItem = new Map<string, number>();
  for (const q of brief.questions) {
    openQuestionsByItem.set(q.itemId, (openQuestionsByItem.get(q.itemId) ?? 0) + 1);
  }

  const hub: AtlasNode = {
    id: 'hub',
    kind: 'hub',
    label: brief.title,
    detail: `${brief.readinessScore}% ready${brief.isLocked ? ' · baseline locked' : ''}`,
    status: null,
    openQuestionCount: brief.questions.length,
  };

  const present = CATEGORY_ORDER.filter((c) => brief.items.some((i) => i.category === c));
  const categories: AtlasNode[] = present.map((category) => {
    const catItems = brief.items.filter((i) => i.category === category);
    const catOpenQuestions = catItems.reduce(
      (sum, item) => sum + (openQuestionsByItem.get(item.id) ?? 0),
      0
    );
    return {
      id: `cat:${category}`,
      kind: 'category',
      label: CATEGORY_LABEL[category],
      detail: statusSummary(catItems.map((i) => deriveNodeStatus(i))),
      status: null,
      category,
      parentId: hub.id,
      openQuestionCount: catOpenQuestions,
    };
  });

  const nodes: AtlasNode[] = [];
  const edges: AtlasEdge[] = categories.map((c) => edge(hub.id, c.id, 'contains'));
  const requirementOf = new Map<string, { id: string; category: ItemCategory }>();

  for (const item of brief.items) {
    const reqId = `req:${item.id}`;
    const catId = `cat:${item.category}`;
    const status = deriveNodeStatus(item);
    requirementOf.set(item.id, { id: reqId, category: item.category });
    nodes.push({
      id: reqId,
      kind: 'requirement',
      label: item.label,
      detail: item.value,
      status,
      tier: item.tier,
      confirmationState: item.confirmationState,
      category: item.category,
      parentId: catId,
      quote: item.verbatimQuote ?? null,
      offset: item.verifiedOffset ?? null,
      provenance: `${item.provenance.source} · ${item.provenance.timestamp}`,
      openQuestionCount: openQuestionsByItem.get(item.id) ?? 0,
    });
    edges.push(edge(catId, reqId, 'contains'));

    if (item.verifiedOffset) {
      const evId = `ev:${item.id}`;
      nodes.push({
        id: evId,
        kind: 'evidence',
        label: item.verbatimQuote ?? item.label,
        status: null,
        tier: item.tier,
        category: item.category,
        parentId: reqId,
        quote: item.verbatimQuote ?? null,
        offset: item.verifiedOffset,
        provenance: 'Verified against the original message',
      });
      edges.push(edge(reqId, evId, 'evidenced_by'));
    }
  }

  // Structural dependency edges between verified requirements
  for (const item of brief.items) {
    if (!item.dependsOn?.length) continue;
    const fromId = `req:${item.id}`;
    for (const depItemId of item.dependsOn) {
      if (depItemId === item.id || !requirementOf.has(depItemId)) continue;
      edges.push(edge(fromId, `req:${depItemId}`, 'depends_on'));
    }
  }

  for (const q of brief.questions) {
    const target = requirementOf.get(q.itemId);
    const qId = `q:${q.id}`;
    const item = brief.items.find((i) => i.id === q.itemId);
    nodes.push({
      id: qId,
      kind: 'question',
      label: q.question,
      detail: q.whyItMatters,
      whyItMatters: q.whyItMatters,
      status: item ? deriveNodeStatus(item) : 'UNCLEAR',
      category: target?.category,
      parentId: target?.id ?? hub.id,
      targetId: target?.id,
      priority: q.priority,
      options: q.options,
      quote: q.quotedContext ?? null,
    });
    edges.push(edge(target?.id ?? hub.id, qId, 'raises_question'));
  }

  for (const d of brief.unsettledDecisions) {
    const dId = `dec:${d.id}`;
    nodes.push({
      id: dId,
      kind: 'decision',
      label: d.topic,
      detail: d.whyItMatters,
      status: 'UNCLEAR',
      parentId: hub.id,
    });
    edges.push(edge(hub.id, dId, 'contains'));
    const related = d.relatedItemId ? requirementOf.get(d.relatedItemId) : undefined;
    if (related) edges.push(edge(related.id, dId, 'concerns'));
  }

  return { hub, categories, nodes, edges };
}
