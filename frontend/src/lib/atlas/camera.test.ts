import { describe, expect, it } from 'vitest';
import { fitView } from './camera';

describe('fitView', () => {
  it('centres on the bounding box of the points', () => {
    const { center } = fitView([[-4, 0, 0], [4, 2, 0]], 40, 1.6);
    expect(center[0]).toBeCloseTo(0);
    expect(center[1]).toBeCloseTo(1);
  });

  it('moves further away for wider spreads and narrower aspect ratios', () => {
    const narrow = fitView([[-4, 0, 0], [4, 0, 0]], 40, 1.6).distance;
    const wide = fitView([[-20, 0, 0], [20, 0, 0]], 40, 1.6).distance;
    const portrait = fitView([[-20, 0, 0], [20, 0, 0]], 40, 0.6).distance;
    expect(wide).toBeGreaterThan(narrow);
    expect(portrait).toBeGreaterThan(wide);
  });

  it('returns a safe default for no points', () => {
    const view = fitView([], 40, 1.6);
    expect(view.center).toEqual([0, 0, 0]);
    expect(view.distance).toBeGreaterThan(0);
  });
});
