import { describe, expect, it } from 'vitest';
import { orderQuestions } from './questions';
import type { ClientQuestion } from '../../types/brief';

const q = (id: string, priority: ClientQuestion['priority']): ClientQuestion => ({
  id, itemId: id, priority, question: id, inputType: 'text',
});

describe('orderQuestions', () => {
  it('orders HIGH, MEDIUM, LOW and keeps original order within a priority', () => {
    const out = orderQuestions([q('l1', 'LOW'), q('h1', 'HIGH'), q('m1', 'MEDIUM'), q('h2', 'HIGH'), q('l2', 'LOW')]);
    expect(out.map((x) => x.id)).toEqual(['h1', 'h2', 'm1', 'l1', 'l2']);
  });

  it('does not mutate its input', () => {
    const input = [q('l', 'LOW'), q('h', 'HIGH')];
    orderQuestions(input);
    expect(input.map((x) => x.id)).toEqual(['l', 'h']);
  });
});
