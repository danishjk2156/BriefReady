import { describe, expect, it } from 'vitest';
import { DEMO_EXAMPLES } from '../../components/landing/demoData';
import type { BriefDetail } from '../../types/brief';
import { briefToAtlas } from './briefToAtlas';

const example = DEMO_EXAMPLES[0];

const brief: BriefDetail = {
  id: 'b1',
  title: 'Portfolio site',
  rawMessage: example.message,
  detectedLanguage: 'en',
  outputLanguage: 'en',
  readinessScore: 42,
  isLocked: false,
  items: example.items,
  vagueTerms: [],
  unsettledDecisions: [
    { id: 'd1', topic: 'Hosting', whyItMatters: 'Cost depends on it', relatedItemId: 'w1' },
    { id: 'd2', topic: 'Domain', whyItMatters: 'Needed for launch' },
  ],
  checklist: [],
  questions: example.questions,
};

const FORBIDDEN = ['PROPOSED', 'CONFLICT', 'SUPERSEDED', 'EXCLUDED'];

describe('briefToAtlas', () => {
  const graph = briefToAtlas(brief);
  const reqs = graph.nodes.filter((n) => n.kind === 'requirement');

  it('creates one requirement node per audit item, keeping the tier as status', () => {
    expect(reqs).toHaveLength(brief.items.length);
    for (const item of brief.items) {
      expect(reqs.find((n) => n.id === `req:${item.id}`)?.status).toBe(item.tier);
    }
  });

  it('creates evidence nodes only where a verified offset exists', () => {
    const withOffset = brief.items.filter((i) => i.verifiedOffset).map((i) => `ev:${i.id}`);
    const evidence = graph.nodes.filter((n) => n.kind === 'evidence').map((n) => n.id);
    expect(evidence.sort()).toEqual(withOffset.sort());
    expect(graph.nodes.find((n) => n.id === 'ev:w1')?.offset).toEqual(brief.items[0].verifiedOffset);
  });

  it('never derives statuses the backend cannot supply', () => {
    for (const node of [graph.hub, ...graph.categories, ...graph.nodes]) {
      expect(FORBIDDEN).not.toContain(node.status);
    }
  });

  it('only makes categories that have items, in fixed order', () => {
    expect(graph.categories.map((c) => c.category)).toEqual([
      'DELIVERABLE', 'FEATURE', 'CONSTRAINT', 'DATE', 'RESPONSIBILITY',
    ]);
    const slim = briefToAtlas({ ...brief, items: [brief.items[0]], questions: [], unsettledDecisions: [] });
    expect(slim.categories.map((c) => c.category)).toEqual(['DELIVERABLE']);
  });

  it('links questions to their requirement and decisions to related items', () => {
    const q = graph.nodes.find((n) => n.id === 'q:wq1');
    expect(q?.targetId).toBe('req:w5');
    expect(graph.edges).toContainEqual({ id: 'req:w5>q:wq1', from: 'req:w5', to: 'q:wq1', kind: 'raises_question' });
    expect(graph.edges.some((e) => e.kind === 'concerns' && e.from === 'req:w1' && e.to === 'dec:d1')).toBe(true);
    expect(graph.edges.some((e) => e.to === 'dec:d2' && e.kind === 'contains')).toBe(true);
  });

  it('keeps every edge pointing at existing nodes', () => {
    const ids = new Set([graph.hub.id, ...graph.categories.map((c) => c.id), ...graph.nodes.map((n) => n.id)]);
    for (const e of graph.edges) {
      expect(ids.has(e.from)).toBe(true);
      expect(ids.has(e.to)).toBe(true);
    }
  });

  it('does not mutate the brief', () => {
    const copy = JSON.stringify(brief);
    briefToAtlas(brief);
    expect(JSON.stringify(brief)).toBe(copy);
  });

  it('attaches questions whose item is unknown to the hub instead of dropping them', () => {
    const orphan = briefToAtlas({
      ...brief,
      questions: [{ id: 'x', itemId: 'nope', priority: 'LOW', question: 'Why?', inputType: 'text' }],
    });
    const q = orphan.nodes.find((n) => n.id === 'q:x');
    expect(q?.parentId).toBe('hub');
    expect(orphan.edges.some((e) => e.from === 'hub' && e.to === 'q:x')).toBe(true);
  });
});
