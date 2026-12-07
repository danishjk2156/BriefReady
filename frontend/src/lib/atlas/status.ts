import type { ItemCategory } from '../../types/brief';
import type { AtlasStatus } from './types';

export type StatusPattern = 'solid' | 'dashed' | 'dotted' | 'hatched';
export type StatusMarker = 'disc' | 'triangle' | 'ring' | 'square' | 'diamond' | 'dash' | 'cross';

export interface AtlasStatusStyle {
  label: string;
  /** Used for WebGL materials, which cannot read CSS variables. */
  hex: string;
  /** CSS custom property that carries the same colour for HTML cards. */
  cssVar: string;
  pattern: StatusPattern;
  /** Shape differs per status so colour is never the only signal. */
  marker: StatusMarker;
}

export const ATLAS_STATUS_ORDER: readonly AtlasStatus[] = [
  'CONFIRMED',
  'UNCLEAR',
  'MISSING',
  'PROPOSED',
  'CONFLICT',
  'SUPERSEDED',
  'EXCLUDED',
];

export const ATLAS_STATUS: Readonly<Record<AtlasStatus, AtlasStatusStyle>> = {
  CONFIRMED: { label: 'Confirmed', hex: '#3B7A57', cssVar: '--atlas-confirmed', pattern: 'solid', marker: 'disc' },
  UNCLEAR: { label: 'Unclear', hex: '#D5B46A', cssVar: '--atlas-unclear', pattern: 'solid', marker: 'triangle' },
  MISSING: { label: 'Missing', hex: '#827871', cssVar: '--atlas-missing', pattern: 'dashed', marker: 'ring' },
  PROPOSED: { label: 'Proposed', hex: '#566E82', cssVar: '--atlas-proposed', pattern: 'solid', marker: 'square' },
  CONFLICT: { label: 'Conflict', hex: '#B8422B', cssVar: '--atlas-conflict', pattern: 'solid', marker: 'diamond' },
  SUPERSEDED: { label: 'Superseded', hex: '#7A6E68', cssVar: '--atlas-superseded', pattern: 'dotted', marker: 'dash' },
  EXCLUDED: { label: 'Excluded', hex: '#702A26', cssVar: '--atlas-excluded', pattern: 'hatched', marker: 'cross' },
};

export const CATEGORY_ORDER: readonly ItemCategory[] = [
  'DELIVERABLE',
  'FEATURE',
  'DESIGN',
  'TECHNICAL',
  'CONSTRAINT',
  'DATE',
  'RESPONSIBILITY',
  'RISK',
];

export const CATEGORY_LABEL: Readonly<Record<ItemCategory, string>> = {
  DELIVERABLE: 'Deliverables',
  FEATURE: 'Features',
  DESIGN: 'Design',
  TECHNICAL: 'Technical',
  CONSTRAINT: 'Constraints',
  DATE: 'Timeline',
  RESPONSIBILITY: 'Responsibilities',
  RISK: 'Risks & Conflicts',
};

/** "2 confirmed · 1 missing" for the statuses that occur, in display order. */
export function statusSummary(statuses: readonly (AtlasStatus | null)[]): string {
  const parts = ATLAS_STATUS_ORDER.flatMap((status) => {
    const count = statuses.filter((s) => s === status).length;
    return count > 0 ? [`${count} ${ATLAS_STATUS[status].label.toLowerCase()}`] : [];
  });
  return parts.join(' · ');
}
