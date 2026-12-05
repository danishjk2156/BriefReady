export type ProvenanceSource =
  | 'ORIGINAL_REQUEST'
  | 'CLARITY_LINK'
  | 'CHANGE_ORDER'
  | 'MANUAL_EDIT'

export type RequirementTier = 'CONFIRMED' | 'UNCLEAR' | 'MISSING'

export type ClarificationInputType = 'DATE' | 'SEGMENTED' | 'YES_NO' | 'TEXT'

export type QuestionPriority = 'HIGH' | 'MEDIUM' | 'LOW'

export interface RequirementItem {
  id: string
  title: string
  description: string
  tier: RequirementTier
  evidenceQuote: string | null
  provenance: ProvenanceSource
  updatedAt?: string
}

export interface DeliverableItem {
  id: string
  title: string
  completed: boolean
  provenance: ProvenanceSource
  updatedAt?: string
}

export interface PrioritizedQuestion {
  id: string
  priority: QuestionPriority
  prompt: string
  reason?: string
  inputType: ClarificationInputType
  options?: string[]
  requirementId?: string
  answered?: boolean
  answerValue?: string
}

export interface ProjectBrief {
  id: string
  title: string
  originalMessage: string
  requirements: RequirementItem[]
  deliverables: DeliverableItem[]
  questions: PrioritizedQuestion[]
  createdAt?: string
  updatedAt?: string
  baselineLocked: boolean
  lockedSnapshotId?: string | null
}

export type ClarityLinkStatus = 'NOT_CREATED' | 'ACTIVE' | 'SUBMITTED' | 'EXPIRED'

export interface ClarityAnswerSubmission {
  questionId: string
  answer: string
}

export interface ClarityAnswerRecord {
  questionId: string
  prompt: string
  answer: string
  answeredAt?: string
}

export interface ClarityLinkInfo {
  token: string
  url: string
  status: ClarityLinkStatus
  expiresAt?: string | null
  createdAt?: string
  submittedAt?: string | null
  projectTitle?: string
  pendingQuestions: PrioritizedQuestion[]
  responses: ClarityAnswerRecord[]
}

export interface BaselineSnapshot {
  snapshotId: string
  briefId: string
  lockedAt: string
  readinessPercentage: number
  confirmedRequirements: RequirementItem[]
  deliverables: DeliverableItem[]
  clientConfirmedAnswers: ClarityAnswerRecord[]
  provenanceSummary: Record<ProvenanceSource, number>
}

export type ScopeClassification = 'IN_SCOPE' | 'GREY_AREA' | 'OUT_OF_SCOPE'

export interface ScopeComparisonItem {
  id: string
  classification: ScopeClassification
  title: string
  summary: string
  originalRequirementQuote?: string | null
  newRequestQuote: string
  rationale: string
}

export interface ScopeCreepAnalysis {
  id: string
  baselineSnapshotId: string
  newRequestText: string
  analyzedAt?: string
  items: ScopeComparisonItem[]
  suggestedChangeOrderReply: string
}

export interface ApiErrorDetail {
  status: number
  code: string
  message: string
  missingCapability?: string
  details?: unknown
}
