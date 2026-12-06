import gsap from 'gsap';
import { describe, expect, it } from 'vitest';
import {
  buildStoryMasterTimeline,
  createInitialStoryState,
  sceneIndexForProgress,
  STORY_CLUSTERS,
  STORY_SCENES,
} from './storyTimeline';

describe('Igloo-inspired 5-scene GSAP scroll timeline', () => {
  it('defines all five scenes in exact narrative order', () => {
    expect(STORY_SCENES.map((s) => s.id)).toEqual([
      'capture',
      'understand',
      'verify',
      'clarify',
      'protect',
    ]);
    expect(STORY_SCENES[0].narrative).toBe('Every project begins with a conversation.');
    expect(STORY_SCENES[4].narrative).toBe('Know what is agreed. Protect what you build.');
  });

  it('positions all six structured clusters deterministically with zero overlap', () => {
    expect(STORY_CLUSTERS).toHaveLength(6);
    expect(STORY_CLUSTERS.map((c) => c.label)).toEqual([
      'Deliverables',
      'Features',
      'Design',
      'Timeline',
      'Responsibilities',
      'Constraints',
    ]);
    for (let i = 0; i < STORY_CLUSTERS.length; i += 1) {
      for (let j = i + 1; j < STORY_CLUSTERS.length; j += 1) {
        const a = STORY_CLUSTERS[i].orderedPos;
        const b = STORY_CLUSTERS[j].orderedPos;
        const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        expect(dist).toBeGreaterThanOrEqual(5.0);
      }
    }
  });

  it('scrubs forward through all 5 named labels and reverses cleanly to initial state', () => {
    const state = createInitialStoryState();
    const initialSnap = { ...state };
    const tl = gsap.timeline({ paused: true });
    buildStoryMasterTimeline(tl, state, false);

    expect(Object.keys(tl.labels)).toEqual([
      'capture',
      'understand',
      'verify',
      'clarify',
      'protect',
    ]);

    // Scrub to midpoint (Scene 03 Verify)
    tl.progress(0.55);
    expect(state.organizeT).toBeCloseTo(1, 2);
    expect(state.verifyT).toBeGreaterThan(0.5);
    expect(state.protectT).toBe(0);

    // Scrub to end (Scene 05 Protect)
    tl.progress(1);
    expect(state.captureEmerge).toBeCloseTo(1, 2);
    expect(state.organizeT).toBeCloseTo(1, 2);
    expect(state.verifyT).toBeCloseTo(1, 2);
    expect(state.clarifyT).toBeCloseTo(1, 2);
    expect(state.protectT).toBeCloseTo(1, 2);

    // Reverse scroll all the way back to start (0)
    tl.progress(0);
    expect(state.captureEmerge).toBeCloseTo(initialSnap.captureEmerge, 3);
    expect(state.organizeT).toBeCloseTo(initialSnap.organizeT, 3);
    expect(state.verifyT).toBeCloseTo(initialSnap.verifyT, 3);
    expect(state.clarifyT).toBeCloseTo(initialSnap.clarifyT, 3);
    expect(state.protectT).toBeCloseTo(initialSnap.protectT, 3);
    expect(state.camZ).toBeCloseTo(initialSnap.camZ, 2);
  });

  it('maps scroll progress cleanly to scenes 0..4', () => {
    expect(sceneIndexForProgress(0)).toBe(0);
    expect(sceneIndexForProgress(0.28)).toBe(1);
    expect(sceneIndexForProgress(0.52)).toBe(2);
    expect(sceneIndexForProgress(0.74)).toBe(3);
    expect(sceneIndexForProgress(0.96)).toBe(4);
  });
});
