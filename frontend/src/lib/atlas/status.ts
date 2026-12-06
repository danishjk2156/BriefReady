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
  CONFIRMED: { label: 'Confirmed', hex: '#246B59', cssVar: '--atlas-confirmed', pattern: 'solid', marker: 'disc' },
  UNCLEAR: { label: 'Unclear', hex: '#D0B17C', cssVar: '--atlas-unclear', pattern: 'solid', marker: 'triangle' },
  MISSING: { label: 'Missing', hex: '#7C7E77', cssVar: '--atlas-missing', pattern: 'dashed', marker: 'ring' },
  PROPOSED: { label: 'Proposed', hex: '#58738E', cssVar: '--atlas-proposed', pattern: 'solid', marker: 'square' },
  CONFLICT: { label: 'Conflict', hex: '#BF7658', cssVar: '--atlas-conflict', pattern: 'solid', marker: 'diamond' },
  SUPERSEDED: { label: 'Superseded', hex: '#6E7571', cssVar: '--atlas-superseded', pattern: 'dotted', marker: 'dash' },
  EXCLUDED: { label: 'Excluded', hex: '#76667E', cssVar: '--atlas-excluded', pattern: 'hatched', marker: 'cross' },
};

export const CATEGORY_ORDER: readonly ItemCategory[] = [
  'DELIVERABLE',
  'FEATURE',
  'DESIGN',
  'CONSTRAINT',
  'DATE',
  'RESPONSIBILITY',
  'RISK',
];

export const CATEGORY_LABEL: Readonly<Record<ItemCategory, string>> = {
  DELIVERABLE: 'Deliverables',
  FEATURE: 'Features',
  DESIGN: 'Design',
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
