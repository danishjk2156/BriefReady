import type { AuditTier, ConfirmationState, ItemCategory, PriorityLevel } from '../../types/brief';

export type Vec3 = readonly [number, number, number];

export type AtlasStatus =
  | 'CONFIRMED'
  | 'UNCLEAR'
  | 'MISSING'
  | 'PROPOSED'
  | 'CONFLICT'
  | 'SUPERSEDED'
  | 'EXCLUDED';

export type AtlasNodeKind =
  | 'hub'
  | 'category'
  | 'requirement'
  | 'evidence'
  | 'question'
  | 'decision'
  | 'scopeChange';

export type AtlasEdgeKind =
  | 'contains'
  | 'evidenced_by'
  | 'raises_question'
  | 'concerns'
  | 'depends_on';

export interface AtlasNode {
  id: string;
  kind: AtlasNodeKind;
  label: string;
  detail?: string;
  /** null for hub, category and evidence nodes: they carry no requirement status. */
  status: AtlasStatus | null;
  category?: ItemCategory;
  /** Owning node: hub for categories, category for requirements, requirement for satellites. */
  parentId?: string;
  tier?: AuditTier;
  quote?: string | null;
  offset?: { start: number; end: number } | null;
  provenance?: string;
  priority?: PriorityLevel;
  options?: string[];
  whyItMatters?: string;
  confirmationState?: ConfirmationState;
  /** Count of unresolved clarification questions linked to this node or category. */
  openQuestionCount?: number;
  /** Id of the requirement node a question asks about. */
  targetId?: string;
  /** True only for hand-written landing demo nodes. Never set on real briefs. */
  sample?: boolean;
}

export interface AtlasEdge {
  id: string;
  from: string;
  to: string;
  kind: AtlasEdgeKind;
}

export interface AtlasGraph {
  hub: AtlasNode;
  categories: AtlasNode[];
  nodes: AtlasNode[];
  edges: AtlasEdge[];
}

export type AtlasPositions = Readonly<Record<string, Vec3>>;
