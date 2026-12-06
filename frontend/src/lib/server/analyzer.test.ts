import { describe, expect, it } from 'vitest';
import { briefToAtlas } from '../atlas/briefToAtlas';
import {
  analyzeClientRequest,
  evaluateScopeCreep,
  generateDeterministicFollowUp,
} from './analyzer';

describe('analyzer & adaptive follow-ups', () => {
  it('extracts design direction, unanchored dates, dependencies, and whyItMatters for the bakery prompt', () => {
    const brief = analyzeClientRequest('Build a modern bakery website ASAP.', 'auto', 'en');

    expect(brief.title).toContain('Bakery');
    expect(brief.events?.length).toBeGreaterThanOrEqual(1);

    const design = brief.items.find((i) => i.category === 'DESIGN');
    expect(design).toBeDefined();
    expect(design?.tier).toBe('UNCLEAR');
    expect(design?.verbatimQuote).toBe('modern');

    const dateItem = brief.items.find((i) => i.category === 'DATE');
    expect(dateItem?.tier).toBe('UNCLEAR');
    expect(dateItem?.dependsOn?.length).toBeGreaterThan(0);

    expect(brief.questions.every((q) => Boolean(q.whyItMatters))).toBe(true);

    // Answering "Minimal and clean" generates a contextual design follow-up
    const followUps = generateDeterministicFollowUp(brief, design!, 'Minimal and clean');
    expect(followUps).toHaveLength(1);
    expect(followUps[0].isFollowUp).toBe(true);
    expect(followUps[0].question).toContain('Minimal and clean');
  });

  it('projects freelancer assumptions as PROPOSED and dependsOn as depends_on edges in 3D Atlas', () => {
    const brief = analyzeClientRequest('Build a modern bakery website ASAP.', 'auto', 'en');
    const design = brief.items.find((i) => i.category === 'DESIGN')!;
    design.value = 'Minimal and clean';
    design.confirmationState = 'FREELANCER_ASSUMPTION';
    design.provenance = { source: 'Freelancer Draft', timestamp: new Date().toISOString() };

    const graph = briefToAtlas(brief);
    const designNode = graph.nodes.find((n) => n.id === `req:${design.id}`);
    expect(designNode?.status).toBe('PROPOSED');
    expect(graph.edges.some((e) => e.kind === 'depends_on')).toBe(true);
  });

  it('classifies a native iOS application against a bakery website-only baseline as OUT_OF_SCOPE (separate product, preserving approved scope)', () => {
    const brief = analyzeClientRequest(
      'Build a five-page bakery website with an online menu and contact form.',
      'auto',
      'en'
    );
    brief.isLocked = true;
    brief.items = brief.items.filter((i) => i.tier === 'CONFIRMED');
    const snapshotBefore = JSON.stringify(brief.items);

    const check = evaluateScopeCreep(
      brief,
      'Can we also build a native iOS application for the bakery?'
    );

    expect(check.summary.outOfScopeCount).toBe(1);
    expect(check.summary.greyAreaCount).toBe(0);
    expect(check.summary.inScopeCount).toBe(0);
    expect(check.diffs[0]?.verdict).toBe('OUT_OF_SCOPE');
    expect(check.diffs[0]?.baselineQuote).toBeTruthy();
    expect(check.diffs[0]?.rationale.toLowerCase()).toContain('separate product');
    expect(check.diffs[0]?.rationale.toLowerCase()).toContain('preserved');
    expect(check.changeOrderReply.toLowerCase()).toContain('separate product');
    expect(check.changeOrderReply.toLowerCase()).not.toContain('new additions');
    expect(JSON.stringify(brief.items)).toBe(snapshotBefore);
  });
});
