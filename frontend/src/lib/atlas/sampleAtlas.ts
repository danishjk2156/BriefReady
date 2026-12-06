import {
  CANONICAL_DEMO_PROJECT_ID,
  CANONICAL_DEMO_TITLE,
  DEMO_EXAMPLES,
  SCOPE_GUARD_DEMO,
} from '../../components/landing/demoData';
import type { BriefDetail, ItemCategory } from '../../types/brief';
import { summarizeReadiness } from '../readiness';
import { briefToAtlas } from './briefToAtlas';
import { statusSummary } from './status';
import { scopeDiffToNode } from './transform';
import type { AtlasEdge, AtlasGraph, AtlasNode, AtlasStatus } from './types';

/**
 * Landing-page demo graph for the canonical Portfolio Website Project (`brf_portfolio_demo`).
 * Everything is hand-written and flagged `sample`, reusing the exact same items and questions
 * shown across all landing demonstrations.
 */
const SAMPLE_ONLY: { id: string; category: ItemCategory; status: AtlasStatus; label: string; detail: string }[] = [
  { id: 's-design', category: 'DESIGN', status: 'UNCLEAR', label: 'Visual system & references', detail: 'Needs 2 reference URLs to anchor the "modern" aesthetic.' },
  { id: 's-proposed', category: 'DELIVERABLE', status: 'PROPOSED', label: 'Case-study layout', detail: 'Suggested by the freelancer, pending client sign-off.' },
  { id: 's-superseded', category: 'DELIVERABLE', status: 'SUPERSEDED', label: 'Four pages', detail: 'Replaced by "five pages" in the client brief.' },
  { id: 's-excluded', category: 'FEATURE', status: 'EXCLUDED', label: 'Online store for prints', detail: 'Explicitly excluded from Phase 1 baseline.' },
  { id: 's-conflict', category: 'DATE', status: 'CONFLICT', label: 'Launch date', detail: '"ASAP" conflicts with waiting for final portfolio photography.' },
];

export function buildSampleAtlas(): AtlasGraph {
  const example = DEMO_EXAMPLES[0];
  const readiness = summarizeReadiness(example.items);
  const brief: BriefDetail = {
    id: CANONICAL_DEMO_PROJECT_ID,
    title: `Sample: ${CANONICAL_DEMO_TITLE}`,
    rawMessage: example.message,
    detectedLanguage: 'en',
    outputLanguage: 'en',
    readinessScore: readiness.score,
    isLocked: false,
    items: example.items,
    vagueTerms: [],
    unsettledDecisions: [{ id: 'sd1', topic: 'Hosting and domain', whyItMatters: 'Nobody has confirmed who pays for or owns them.' }],
    checklist: [],
    questions: example.questions,
  };
  const base = briefToAtlas(brief);

  const extras: AtlasNode[] = SAMPLE_ONLY.map((s) => ({
    id: `req:${s.id}`,
    kind: 'requirement',
    label: s.label,
    detail: s.detail,
    status: s.status,
    category: s.category,
    parentId: `cat:${s.category}`,
    quote: null,
    offset: null,
    provenance: 'Illustrative sample',
  }));
  const scope = [SCOPE_GUARD_DEMO.diffs[1], SCOPE_GUARD_DEMO.diffs[2]].map(scopeDiffToNode);
  const edges: AtlasEdge[] = [
    ...extras.map((n) => ({ id: `${n.parentId}>${n.id}`, from: n.parentId as string, to: n.id, kind: 'contains' as const })),
    ...scope.map((n) => ({ id: `hub>${n.id}`, from: 'hub', to: n.id, kind: 'contains' as const })),
  ];

  const nodes = [...base.nodes, ...extras, ...scope].map((n) => ({ ...n, sample: true }));
  const presentCategories = new Set(base.categories.map((c) => c.category));
  const extraCategories: AtlasNode[] = [];
  for (const s of SAMPLE_ONLY) {
    if (!presentCategories.has(s.category)) {
      presentCategories.add(s.category);
      extraCategories.push({
        id: `cat:${s.category}`,
        kind: 'category',
        label: s.category === 'DESIGN' ? 'Design' : s.category,
        detail: '',
        status: null,
        category: s.category,
        parentId: 'hub',
        sample: true,
      });
      edges.push({ id: `hub>cat:${s.category}`, from: 'hub', to: `cat:${s.category}`, kind: 'contains' });
    }
  }
  const orderIndex = (cat?: ItemCategory) => {
    const order: ItemCategory[] = ['DELIVERABLE', 'FEATURE', 'DESIGN', 'CONSTRAINT', 'DATE', 'RESPONSIBILITY', 'RISK'];
    return cat ? order.indexOf(cat) : 99;
  };
  const categories = [...base.categories, ...extraCategories]
    .sort((a, b) => orderIndex(a.category) - orderIndex(b.category))
    .map((c) => ({
      ...c,
      detail: statusSummary(nodes.filter((n) => n.kind === 'requirement' && n.parentId === c.id).map((n) => n.status)),
    }));
  return {
    hub: { ...base.hub, detail: 'Illustrative sample, not a live result', sample: true },
    categories,
    nodes,
    edges: [...base.edges, ...edges],
  };
}
