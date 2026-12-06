import { describe, expect, it } from 'vitest';
import { currentStepId, deriveJourney, JOURNEY_PHASES } from './steps';
import { item, makeBrief } from './fixtures';

const byId = (steps: ReturnType<typeof deriveJourney>, id: string) => steps.find((s) => s.id === id)!;

describe('deriveJourney', () => {
  it('has 14 steps in 5 phases, every step linked or stateful', () => {
    const steps = deriveJourney(makeBrief());
    expect(steps).toHaveLength(14);
    expect(new Set(steps.map((s) => s.phase))).toEqual(new Set(JOURNEY_PHASES));
    expect(steps.every((s) => s.href !== undefined || s.done !== null)).toBe(true);
  });

  it('without a brief only Start and Input are linked and nothing is done', () => {
    const steps = deriveJourney(null);
    expect(steps.filter((s) => s.href).map((s) => s.id)).toEqual(['start', 'input']);
    expect(steps.every((s) => s.done !== true)).toBe(true);
    expect(currentStepId(steps)).toBe('input');
  });

  it('marks input, audit and saved done once a brief exists', () => {
    const steps = deriveJourney(makeBrief());
    for (const id of ['input', 'audit', 'saved']) expect(byId(steps, id).done).toBe(true);
    expect(byId(steps, 'saved').detail).toBe('brf_1');
  });

  it('evidence is done only when every quoted item has a verified offset', () => {
    const ok = deriveJourney(makeBrief());
    expect(byId(ok, 'evidence').done).toBe(true);
    const bad = deriveJourney(makeBrief({ items: [item({ id: 'a' }), item({ id: 'b', verifiedOffset: null })] }));
    expect(byId(bad, 'evidence').done).toBe(false);
    expect(byId(bad, 'evidence').detail).toBe('1 of 2 quotes verified');
    const none = deriveJourney(makeBrief({ items: [item({ id: 'a', verbatimQuote: null, verifiedOffset: null })] }));
    expect(byId(none, 'evidence').done).toBe(false);
  });

  it('questions and gaps follow the brief data', () => {
    const open = makeBrief({
      items: [item({ id: 'a', tier: 'MISSING' })],
      questions: [{ id: 'q1', itemId: 'a', priority: 'HIGH', question: '?', inputType: 'text' }],
    });
    const steps = deriveJourney(open);
    expect(byId(steps, 'questions')).toMatchObject({ done: false, detail: '1 open' });
    expect(byId(steps, 'gaps').done).toBe(false);
    expect(currentStepId(steps)).toBe('questions');
    const resolved = deriveJourney(makeBrief());
    expect(byId(resolved, 'questions').done).toBe(true);
    expect(byId(resolved, 'gaps').done).toBe(true);
  });

  it('tracks the Clarity Link lifecycle', () => {
    const link = { token: 't', url: 'u', expiresAt: 'e' };
    expect(byId(deriveJourney(makeBrief()), 'clarityLink').done).toBe(false);
    const active = deriveJourney(makeBrief({ activeClarityLink: { ...link, status: 'ACTIVE' } }));
    expect(byId(active, 'clarityLink')).toMatchObject({ done: true, detail: 'Clarity Link active' });
    expect(byId(active, 'clientAnswered').done).toBe(false);
    const submitted = deriveJourney(makeBrief({ activeClarityLink: { ...link, status: 'SUBMITTED' } }));
    expect(byId(submitted, 'clientAnswered').done).toBe(true);
    const revoked = deriveJourney(makeBrief({ activeClarityLink: { ...link, status: 'REVOKED' } }));
    expect(byId(revoked, 'clarityLink')).toMatchObject({ done: false, detail: 'Clarity Link revoked' });
  });

  it('baseline step mirrors isLocked', () => {
    expect(byId(deriveJourney(makeBrief()), 'baseline').done).toBe(false);
    expect(byId(deriveJourney(makeBrief({ isLocked: true })), 'baseline').done).toBe(true);
  });

  it('skips optional client steps when choosing the current step', () => {
    const steps = deriveJourney(makeBrief());
    expect(currentStepId(steps)).toBe('baseline');
    expect(currentStepId(deriveJourney(makeBrief({ isLocked: true })))).toBeNull();
  });

  it('links point at the brief routes', () => {
    const steps = deriveJourney(makeBrief());
    expect(byId(steps, 'atlas').href).toBe('/brief/brf_1?view=atlas');
    expect(byId(steps, 'guard').href).toBe('/brief/brf_1/guard');
    expect(byId(steps, 'history').href).toBe('/brief/brf_1#history');
  });
});
