import { describe, expect, it } from 'vitest';
import {
  ARCHITECTURAL_FLOW_MEDIA,
  CINEMATIC_CHAPTERS,
  chapterIndexForProgress,
  chapterMidpointProgress,
  progressToVideoTime,
} from './cinematicScopeFlowData';

describe('cinematicScopeFlow', () => {
  it('defines the exact five BriefReady chapters and editorial copy in order', () => {
    expect(CINEMATIC_CHAPTERS.map((c) => c.label)).toEqual([
      'CAPTURE',
      'UNDERSTAND',
      'VERIFY',
      'CLARIFY',
      'PROTECT',
    ]);
    expect(CINEMATIC_CHAPTERS.map((c) => c.headline)).toEqual([
      'Every project starts with a conversation.',
      'Turn scattered information into structure.',
      'Every commitment needs evidence.',
      'Resolve uncertainty before work begins.',
      'Build on clarity. Protect what was agreed.',
    ]);
    expect(ARCHITECTURAL_FLOW_MEDIA.videoSrc).toBe('/media/briefready-architectural-flow.mp4');
    expect(ARCHITECTURAL_FLOW_MEDIA.posterSrc).toBe(
      '/media/briefready-architectural-flow-poster.jpg'
    );
  });

  it('maps scroll progress accurately to the five specified percentage ranges', () => {
    // 0-20%: CAPTURE
    expect(chapterIndexForProgress(0)).toBe(0);
    expect(chapterIndexForProgress(0.199)).toBe(0);

    // 20-42%: UNDERSTAND
    expect(chapterIndexForProgress(0.2)).toBe(1);
    expect(chapterIndexForProgress(0.419)).toBe(1);

    // 42-64%: VERIFY
    expect(chapterIndexForProgress(0.42)).toBe(2);
    expect(chapterIndexForProgress(0.639)).toBe(2);

    // 64-82%: CLARIFY
    expect(chapterIndexForProgress(0.64)).toBe(3);
    expect(chapterIndexForProgress(0.819)).toBe(3);

    // 82-100%: PROTECT
    expect(chapterIndexForProgress(0.82)).toBe(4);
    expect(chapterIndexForProgress(1)).toBe(4);
  });

  it('maps forward and backward scroll progress monotonically to video.currentTime', () => {
    const duration = 14.92;
    const t0 = progressToVideoTime(0, duration);
    const tMid = progressToVideoTime(0.5, duration);
    const tEnd = progressToVideoTime(1, duration);

    expect(t0).toBe(0);
    expect(tMid).toBeGreaterThan(7.3);
    expect(tMid).toBeLessThan(7.5);
    expect(tEnd).toBeCloseTo(14.88, 2);
    expect(tEnd).toBeLessThan(duration);

    // Clamps out-of-range inputs cleanly
    expect(progressToVideoTime(-0.5, duration)).toBe(0);
    expect(progressToVideoTime(1.5, duration)).toBe(tEnd);
    expect(progressToVideoTime(0.5, 0)).toBe(0);
  });

  it('provides chapter midpoints that resolve back to each exact chapter', () => {
    CINEMATIC_CHAPTERS.forEach((_, idx) => {
      const midpoint = chapterMidpointProgress(idx);
      expect(chapterIndexForProgress(midpoint)).toBe(idx);
    });
  });
});
