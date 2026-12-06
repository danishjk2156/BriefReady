import { CANONICAL_DEMO_PROJECT_ID, CANONICAL_DEMO_TITLE, DEMO_EXAMPLES } from '@/components/landing/demoData';
import { summarizeReadiness } from '@/lib/readiness';

export type StorySceneId = 'capture' | 'understand' | 'verify' | 'clarify' | 'protect';

export interface StorySceneSpec {
  id: StorySceneId;
  number: string;
  label: string;
  title: string;
  narrative: string;
  body: string;
  evidenceLine: string;
  statusTag: string;
  toneClass: string;
  /** Exact normalized progress center for jumping/testing (0..1). */
  progressAt: number;
}

export interface StoryClusterSpec {
  id: string;
  category: 'DELIVERABLE' | 'FEATURE' | 'DESIGN' | 'TIMELINE' | 'RESPONSIBILITY' | 'CONSTRAINT';
  label: string;
  requirementTitle: string;
  status: 'CONFIRMED' | 'UNCLEAR' | 'MISSING';
  quote: string | null;
  offsetLabel: string | null;
  /** Deterministic scattered origin emerging from the client message in Scene 01. */
  capturePos: [number, number, number];
  captureRot: [number, number, number];
  /** Deterministic hexagonal terrace position in Scenes 02–05. */
  orderedPos: [number, number, number];
  /** Supporting evidence anchor on the outer perimeter of the foundation plinth. */
  evidencePos: [number, number, number];
}

/**
 * Single mutable state object animated directly by ONE continuous GSAP ScrollTrigger timeline.
 * Read imperatively inside React Three Fiber `useFrame` so scrolling triggers zero React re-renders.
 */
export interface StoryTimelineState {
  progress: number;
  camX: number;
  camY: number;
  camZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  /** 0 -> 1: modular pieces emerge from original message in Scene 01 */
  captureEmerge: number;
  /** 0 -> 1: elements snap deterministically into 6 category clusters in Scene 02 */
  organizeT: number;
  /** 0 -> 1: requirement cards + thin evidence connectors appear in Scene 03 */
  verifyT: number;
  /** 0 -> 1: focus on Design cluster + clarification card in Scene 04 */
  clarifyT: number;
  /** 0 -> 1: timeline structure + approved baseline marker + pullback in Scene 05 */
  protectT: number;
}

export function createInitialStoryState(): StoryTimelineState {
  return {
    progress: 0,
    camX: 0.4,
    camY: 5.4,
    camZ: 15.8,
    lookX: 0,
    lookY: 0.2,
    lookZ: 0,
    captureEmerge: 0,
    organizeT: 0,
    verifyT: 0,
    clarifyT: 0,
    protectT: 0,
  };
}

const DEMO = DEMO_EXAMPLES[0];
const READINESS = summarizeReadiness(DEMO.items);

export const STORY_SCENES: readonly StorySceneSpec[] = [
  {
    id: 'capture',
    number: '01',
    label: 'Capture',
    title: 'Every project begins with a conversation.',
    narrative: 'Every project begins with a conversation.',
    body: 'An informal client message arrives carrying concrete deliverables alongside subjective words and unspoken responsibilities.',
    evidenceLine: `“${DEMO.message}”`,
    statusTag: `${CANONICAL_DEMO_PROJECT_ID} · Raw intake`,
    toneClass: 'border-[#D2AD70]/45 bg-[#D2AD70]/15 text-[#E6CB9A]',
    progressAt: 0.04,
  },
  {
    id: 'understand',
    number: '02',
    label: 'Understand',
    title: 'Turn unstructured requests into a project you can understand.',
    narrative: 'Turn unstructured requests into a project you can understand.',
    body: 'Scattered signals organise deterministically around one central Project Core across six structured architectural clusters.',
    evidenceLine: `6 Clusters · Deliverables, Features, Design, Timeline, Responsibilities, Constraints`,
    statusTag: `${READINESS.confirmedCount} Confirmed · ${READINESS.unclearCount} Unclear · ${READINESS.missingCount} Missing`,
    toneClass: 'border-[#83B49B]/45 bg-[#1B6B58]/25 text-[#B2D6C3]',
    progressAt: 0.28,
  },
  {
    id: 'verify',
    number: '03',
    label: 'Verify',
    title: 'Every commitment should be supported by evidence.',
    narrative: 'Every commitment should be supported by evidence.',
    body: 'Individual requirement cards emerge from each cluster and connect directly to verified character offsets in the client message.',
    evidenceLine: `“${DEMO.items[0].verbatimQuote}” [${DEMO.items[0].verifiedOffset?.start}..${DEMO.items[0].verifiedOffset?.end}] · “${DEMO.items[3].verbatimQuote}” [${DEMO.items[3].verifiedOffset?.start}..${DEMO.items[3].verifiedOffset?.end}]`,
    statusTag: 'Exact offset verification',
    toneClass: 'border-[#83B49B]/45 bg-[#83B49B]/15 text-[#B2D6C3]',
    progressAt: 0.52,
  },
  {
    id: 'clarify',
    number: '04',
    label: 'Clarify',
    title: 'Resolve decisions before they become assumptions.',
    narrative: 'Resolve decisions before they become assumptions.',
    body: 'Each unclear or missing item spawns one focused clarification question. Select a direction below to update only the Design node and its evidence link.',
    evidenceLine: 'Question linked to Design cluster · Source wording: “modern”',
    statusTag: 'Interactive clarification',
    toneClass: 'border-[#D2AD70]/50 bg-[#D2AD70]/18 text-[#E6CB9A]',
    progressAt: 0.74,
  },
  {
    id: 'protect',
    number: '05',
    label: 'Protect',
    title: 'Know what is agreed. Protect what you build.',
    narrative: 'Know what is agreed. Protect what you build.',
    body: 'Confirmed deliverables, resolved decisions, timeline milestones, and evidence links lock into a protected project baseline.',
    evidenceLine: `${CANONICAL_DEMO_TITLE} · Approved baseline seal active · ScopeGuard ready`,
    statusTag: 'Approved baseline',
    toneClass: 'border-[#83B49B]/50 bg-[#1B6B58]/30 text-[#F3EFE5]',
    progressAt: 0.96,
  },
];

export const CLARIFICATION_OPTIONS = [
  'Minimalist editorial with generous whitespace',
  'Dark architectural studio + warm paper contrast',
  'Match two client-supplied reference websites',
] as const;

/**
 * Six deterministic architectural cluster positions arranged in a balanced hexagonal terrace
 * around the central Project Core (0, 0, 0). Zero randomness, zero overlap.
 */
export const STORY_CLUSTERS: readonly StoryClusterSpec[] = [
  {
    id: 'cluster-deliverables',
    category: 'DELIVERABLE',
    label: 'Deliverables',
    requirementTitle: 'Portfolio website · 5 pages',
    status: 'CONFIRMED',
    quote: 'portfolio website … five pages',
    offsetLabel: '[14..52]',
    capturePos: [-2.4, 2.2, 4.6],
    captureRot: [0.35, -0.4, 0.2],
    orderedPos: [-5.6, -0.5, -2.6],
    evidencePos: [-7.8, -1.75, -3.6],
  },
  {
    id: 'cluster-features',
    category: 'FEATURE',
    label: 'Features',
    requirementTitle: 'Contact form',
    status: 'CONFIRMED',
    quote: 'contact form',
    offsetLabel: '[59..71]',
    capturePos: [2.2, 2.5, 4.2],
    captureRot: [-0.25, 0.5, -0.18],
    orderedPos: [0.0, -0.5, -5.8],
    evidencePos: [0.0, -1.75, -8.0],
  },
  {
    id: 'cluster-design',
    category: 'DESIGN',
    label: 'Design',
    requirementTitle: 'Design direction: modern',
    status: 'UNCLEAR',
    quote: 'modern',
    offsetLabel: '[7..13]',
    capturePos: [3.2, 1.4, 2.8],
    captureRot: [0.42, 0.3, -0.35],
    orderedPos: [5.6, -0.5, -2.6],
    evidencePos: [7.8, -1.75, -3.6],
  },
  {
    id: 'cluster-timeline',
    category: 'TIMELINE',
    label: 'Timeline',
    requirementTitle: 'Delivery timeline: ASAP',
    status: 'UNCLEAR',
    quote: 'ASAP',
    offsetLabel: '[32..36]',
    capturePos: [-3.0, 1.1, 2.4],
    captureRot: [-0.3, -0.55, 0.28],
    orderedPos: [5.6, -0.5, 3.2],
    evidencePos: [7.8, -1.75, 4.4],
  },
  {
    id: 'cluster-responsibilities',
    category: 'RESPONSIBILITY',
    label: 'Responsibilities',
    requirementTitle: 'Content & images owner',
    status: 'MISSING',
    quote: null,
    offsetLabel: null,
    capturePos: [-1.1, 0.6, 5.2],
    captureRot: [0.22, 0.65, 0.15],
    orderedPos: [0.0, -0.5, 6.2],
    evidencePos: [0.0, -1.75, 8.2],
  },
  {
    id: 'cluster-constraints',
    category: 'CONSTRAINT',
    label: 'Constraints',
    requirementTitle: 'Which five pages required',
    status: 'MISSING',
    quote: null,
    offsetLabel: null,
    capturePos: [1.4, 0.8, 5.0],
    captureRot: [-0.38, -0.25, -0.22],
    orderedPos: [-5.6, -0.5, 3.2],
    evidencePos: [-7.8, -1.75, 4.4],
  },
];

export function sceneIndexForProgress(progress: number): number {
  const p = Math.min(1, Math.max(0, progress));
  if (p < 0.18) return 0;
  if (p < 0.4) return 1;
  if (p < 0.62) return 2;
  if (p < 0.82) return 3;
  return 4;
}

/**
 * Populates a single continuous GSAP timeline with clearly named scene labels
 * driving camera position, camera lookAt target, and staged architectural assembly.
 * Works both with ScrollTrigger scrub and in deterministic headless unit tests.
 */
export function buildStoryMasterTimeline(
  tl: gsap.core.Timeline,
  state: StoryTimelineState,
  isMobile = false
): gsap.core.Timeline {
  const zScale = isMobile ? 1.24 : 1;

  tl.addLabel('capture', 0);
  // Scene 01 — CAPTURE (0.0 -> 1.0): Camera moves gently forward as modular blocks emerge from the message
  tl.to(
    state,
    {
      captureEmerge: 1,
      camX: 1.6,
      camY: 5.8,
      camZ: 13.4 * zScale,
      lookX: 0,
      lookY: 0.25,
      lookZ: 1.4,
      duration: 1,
      ease: 'power2.inOut',
    },
    'capture'
  );

  tl.addLabel('understand', 1);
  // Scene 02 — UNDERSTAND (1.0 -> 2.0): Controlled three-quarter orbit revealing all 6 deterministic clusters
  tl.to(
    state,
    {
      organizeT: 1,
      duration: 0.55,
      ease: 'power2.out',
    },
    'understand'
  );
  tl.to(
    state,
    {
      camX: -10.4,
      camY: 8.8,
      camZ: 14.2 * zScale,
      lookX: -0.8,
      lookY: -0.55,
      lookZ: 0.4,
      duration: 1,
      ease: 'power2.inOut',
    },
    'understand'
  );

  tl.addLabel('verify', 2);
  // Scene 03 — VERIFY (2.0 -> 3.0): Move closer to cluster + reveal requirement cards & thin evidence connections
  tl.to(
    state,
    {
      verifyT: 1,
      duration: 0.45,
      ease: 'power2.out',
    },
    'verify'
  );
  tl.to(
    state,
    {
      camX: 7.4,
      camY: 7.4,
      camZ: 13.8 * zScale,
      lookX: -1.2,
      lookY: -0.95,
      lookZ: 0.8,
      duration: 1,
      ease: 'power2.inOut',
    },
    'verify'
  );

  tl.addLabel('clarify', 3);
  // Scene 04 — CLARIFY (3.0 -> 4.0): Frame the Design cluster ("modern") clear of the right ClarificationCard3D
  tl.to(
    state,
    {
      clarifyT: 1,
      duration: 0.45,
      ease: 'power2.out',
    },
    'clarify'
  );
  tl.to(
    state,
    {
      camX: 11.4,
      camY: 5.4,
      camZ: 8.2 * zScale,
      lookX: 6.9,
      lookY: -0.65,
      lookZ: -2.4,
      duration: 1,
      ease: 'power2.inOut',
    },
    'clarify'
  );

  tl.addLabel('protect', 4);
  // Scene 05 — PROTECT (4.0 -> 5.0): Pull back to reveal full approved baseline, timeline structure & seal above HUD
  tl.to(
    state,
    {
      protectT: 1,
      duration: 0.5,
      ease: 'power2.out',
    },
    'protect'
  );
  tl.to(
    state,
    {
      camX: 12.2,
      camY: 11.2,
      camZ: 19.2 * zScale,
      lookX: -2.4,
      lookY: -1.35,
      lookZ: 1.6,
      duration: 1,
      ease: 'power2.inOut',
    },
    'protect'
  );

  return tl;
}
