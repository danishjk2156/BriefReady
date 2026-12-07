export type CinematicChapterId = 'capture' | 'understand' | 'verify' | 'clarify' | 'protect';

export interface CinematicChapter {
  id: CinematicChapterId;
  number: '01' | '02' | '03' | '04' | '05';
  label: string;
  headline: string;
  description: string;
  /** Inclusive start of progress window in [0, 1] */
  start: number;
  /** Exclusive end of progress window in [0, 1] (inclusive on final chapter) */
  end: number;
  /** Target scroll progress used when jumping directly to this chapter */
  midpoint: number;
  /** Technical metadata note shown in IBM Plex Mono */
  metaTag: string;
  /** Clearly illustrative workflow footnote */
  illustrativeNote?: string;
  /** Optional structural modules listed in Chapter 02 */
  modules?: readonly string[];
  /** Optional illustrative HTML clarification prompt for Chapter 04 */
  clarificationPreview?: {
    question: string;
    sourceQuote: string;
    options: readonly string[];
  };
}

export const ARCHITECTURAL_FLOW_MEDIA = {
  videoSrc: '/media/briefready-architectural-flow.mp4',
  posterSrc: '/media/briefready-architectural-flow-poster.jpg',
  completePosterSrc: '/media/briefready-architectural-flow-complete.jpg',
  aspectRatio: '16 / 9',
  fallbackDurationSeconds: 14.92,
} as const;

export const CINEMATIC_CHAPTERS: readonly CinematicChapter[] = [
  {
    id: 'capture',
    number: '01',
    label: 'CAPTURE',
    headline: 'Every project starts with a conversation.',
    description:
      'Client expectations often arrive as scattered messages, vague instructions and incomplete decisions.',
    start: 0,
    end: 0.2,
    midpoint: 0.08,
    metaTag: '01 · RAW INTAKE · ILLUSTRATIVE SAMPLE',
    illustrativeNote:
      '“Need a modern portfolio website ASAP with five pages and a contact form.”',
  },
  {
    id: 'understand',
    number: '02',
    label: 'UNDERSTAND',
    headline: 'Turn scattered information into structure.',
    description:
      'BriefReady identifies deliverables, features, constraints, timelines and responsibilities.',
    start: 0.2,
    end: 0.42,
    midpoint: 0.31,
    metaTag: '02 · STRUCTURED EXTRACTION',
    modules: ['Deliverables', 'Features', 'Constraints', 'Timelines', 'Responsibilities'],
  },
  {
    id: 'verify',
    number: '03',
    label: 'VERIFY',
    headline: 'Every commitment needs evidence.',
    description:
      'Connect project requirements to the original client message. Distinguish confirmed information from uncertainty.',
    start: 0.42,
    end: 0.64,
    midpoint: 0.53,
    metaTag: '03 · COPPER EVIDENCE CHANNELS',
    illustrativeNote:
      'Confirmed: “five pages”, “contact form” · Unclear: “modern”, “ASAP” · Missing: content owner',
  },
  {
    id: 'clarify',
    number: '04',
    label: 'CLARIFY',
    headline: 'Resolve uncertainty before work begins.',
    description:
      'BriefReady identifies missing decisions and generates relevant questions for the freelancer or client.',
    start: 0.64,
    end: 0.82,
    midpoint: 0.73,
    metaTag: '04 · ADAPTIVE CLARIFICATION',
    clarificationPreview: {
      question: 'What visual direction defines “modern” for the portfolio website?',
      sourceQuote: 'Source wording: “modern”',
      options: [
        'Minimal editorial layout with generous whitespace',
        'Dark architectural studio aesthetic with warm paper contrast',
        'Follow two client-supplied reference websites',
      ],
    },
  },
  {
    id: 'protect',
    number: '05',
    label: 'PROTECT',
    headline: 'Build on clarity. Protect what was agreed.',
    description:
      'Create an approved project baseline and identify future changes using ScopeGuard.',
    start: 0.82,
    end: 1.0,
    midpoint: 0.94,
    metaTag: '05 · APPROVED BASELINE · SCOPEGUARD',
    illustrativeNote:
      'Approved scope locked with full provenance before build begins.',
  },
] as const;

export function clampProgress(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  return Math.min(1, Math.max(0, progress));
}

export function chapterIndexForProgress(progress: number): number {
  const p = clampProgress(progress);
  for (let i = 0; i < CINEMATIC_CHAPTERS.length - 1; i++) {
    if (p < CINEMATIC_CHAPTERS[i].end) {
      return i;
    }
  }
  return CINEMATIC_CHAPTERS.length - 1;
}

/**
 * Maps normalized scroll progress [0, 1] to a safe video timestamp.
 * Leaves a tiny tail margin (0.04s) so browsers never snap to a blank ended frame at 100%.
 */
export function progressToVideoTime(progress: number, durationSeconds: number): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0;
  const p = clampProgress(progress);
  const safeMax = Math.max(0, durationSeconds - 0.04);
  return Number((p * safeMax).toFixed(4));
}

export function chapterMidpointProgress(index: number): number {
  const safe = Math.min(CINEMATIC_CHAPTERS.length - 1, Math.max(0, index));
  return CINEMATIC_CHAPTERS[safe].midpoint;
}
