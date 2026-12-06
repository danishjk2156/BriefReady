import type { BriefDetail } from '../../types/brief';
import { clarityStatusLabel } from '../briefStatus';

export const JOURNEY_PHASES = ['Start', 'Understand', 'Clarify', 'Approve', 'Protect'] as const;
export type JourneyPhase = (typeof JOURNEY_PHASES)[number];

export interface JourneyStep {
  id: string;
  label: string;
  phase: JourneyPhase;
  href?: string;
  /** null = the step is a destination, not a state the brief data can prove. */
  done: boolean | null;
  /** Not required for the journey to be complete, e.g. the client steps. */
  optional?: boolean;
  detail?: string;
}

/** The 14 journey steps, each a real link or a state read from the brief. */
export function deriveJourney(brief: BriefDetail | null): JourneyStep[] {
  const base = brief ? `/brief/${brief.id}` : null;
  const link = brief?.activeClarityLink ?? null;
  const quoted = brief?.items.filter((i) => i.verbatimQuote) ?? [];
  const verified = quoted.filter((i) => i.verifiedOffset);
  const open = brief?.questions.length ?? 0;
  const hasGaps = brief?.items.some((i) => i.tier !== 'CONFIRMED') ?? true;
  const to = (suffix: string) => (base ? `${base}${suffix}` : undefined);

  return [
    { id: 'start', label: 'Preferences', phase: 'Start', href: '/start', done: null },
    { id: 'input', label: 'Client message', phase: 'Start', href: '/new', done: brief !== null },
    {
      id: 'audit', label: 'Audit', phase: 'Understand', href: to('?view=list'),
      done: Boolean(brief && brief.items.length > 0),
    },
    { id: 'atlas', label: 'Scope Atlas', phase: 'Understand', href: to('?view=atlas'), done: null },
    {
      id: 'evidence', label: 'Evidence', phase: 'Understand', href: to('?view=list'),
      done: quoted.length > 0 && verified.length === quoted.length,
      detail: brief && quoted.length > 0 ? `${verified.length} of ${quoted.length} quotes verified` : undefined,
    },
    {
      id: 'questions', label: 'Questions', phase: 'Clarify', href: to('#interview'),
      done: brief !== null && open === 0,
      detail: brief ? `${open} open` : undefined,
    },
    {
      id: 'clarityLink', label: 'Clarity Link', phase: 'Clarify', optional: true,
      done: link?.status === 'ACTIVE' || link?.status === 'SUBMITTED',
      detail: brief ? clarityStatusLabel(link) : undefined,
    },
    {
      id: 'clientAnswered', label: 'Client answered', phase: 'Clarify', optional: true,
      done: link?.status === 'SUBMITTED',
    },
    { id: 'gaps', label: 'Gaps resolved', phase: 'Approve', done: brief !== null && brief.items.length > 0 && !hasGaps },
    { id: 'brief', label: 'Brief', phase: 'Approve', href: to('#brief'), done: null },
    { id: 'saved', label: 'Saved', phase: 'Approve', done: brief !== null, detail: brief?.id },
    { id: 'baseline', label: 'Baseline approved', phase: 'Approve', done: Boolean(brief?.isLocked) },
    { id: 'guard', label: 'ScopeGuard', phase: 'Protect', href: to('/guard'), done: null },
    { id: 'history', label: 'History', phase: 'Protect', href: to('#history'), done: null },
  ];
}

/** First required step the brief data says is not done yet. */
export function currentStepId(steps: readonly JourneyStep[]): string | null {
  return steps.find((s) => !s.optional && s.done === false)?.id ?? null;
}
