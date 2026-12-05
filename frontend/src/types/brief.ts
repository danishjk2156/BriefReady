import { z } from 'zod'

export type ItemCategory =
  | 'DELIVERABLE'
  | 'FEATURE'
  | 'CONSTRAINT'
  | 'DATE'
  | 'RESPONSIBILITY'

export type AuditTier = 'CONFIRMED' | 'UNCLEAR' | 'MISSING'
export type PriorityLevel = 'HIGH' | 'MEDIUM' | 'LOW'
export type ProvenanceSource =
  | 'Original Request'
  | 'Clarity Link'
  | 'Manual Edit'
  | 'Change Order'

export interface VerifiedOffset {
  start: number
  end: number
}

export interface AuditItem {
  id: string
  category: ItemCategory
  label: string
  value: string // "To be confirmed" when tier === 'MISSING'
  tier: AuditTier
  verbatimQuote?: string | null // Always in original source language
  translatedGloss?: string | null // Optional English gloss for non-English inputs
  verifiedOffset?: VerifiedOffset | null
  vagueTerm?: string | null
  provenance: {
    source: ProvenanceSource
    timestamp: string
  }
}

export interface UnsettledDecision {
  id: string
  topic: string
  whyItMatters: string
  relatedItemId?: string
}

export interface ChecklistItem {
  id: string
  text: string
  isConfirmed: boolean // False => displays "To be confirmed"
  completed: boolean
}

export interface ClientQuestion {
  id: string
  itemId: string
  priority: PriorityLevel
  question: string
  quotedContext?: string | null
  inputType: 'date_picker' | 'option_pills' | 'binary_toggle' | 'text'
  options?: string[]
}

export interface ActiveClarityLinkSummary {
  token: string
  url: string
  status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED'
  expiresAt: string
}

export interface BriefDetail {
  id: string
  title: string
  rawMessage: string
  detectedLanguage: string
  outputLanguage: string
  readinessScore: number // 0-100
  isLocked: boolean
  lockedAt?: string | null
  items: AuditItem[]
  vagueTerms: { term: string; quote: string; risk: string }[]
  unsettledDecisions: UnsettledDecision[]
  checklist: ChecklistItem[]
  questions: ClientQuestion[]
  activeClarityLink?: ActiveClarityLinkSummary | null
}

export interface AuditRequestPayload {
  rawMessage: string
  sourceLanguage: string
  outputLanguage: string
  inputMethod: 'paste' | 'voice'
}

export interface PatchBriefPayload {
  title?: string
  items?: Array<{ id: string; value: string; tier?: AuditTier }>
  checklist?: ChecklistItem[]
  questions?: Array<{ id: string; question: string; priority?: PriorityLevel }>
}

export interface ClarityLinkCreateResponse {
  token: string
  url: string
  status: 'ACTIVE'
  expiresAt: string
}

export interface ClarityReceiptEntry {
  itemId: string
  question: string
  value: string
  isCustom: boolean
  answeredAt?: string
}

export interface ClaritySessionResponse {
  token: string
  briefTitle: string
  status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED'
  expiresAt: string
  submittedAt?: string | null
  outputLanguage: string
  questions: ClientQuestion[]
  receipt?: ClarityReceiptEntry[]
}

export interface ClaritySubmitAnswer {
  itemId: string
  value: string
  isCustom: boolean
}

export interface ClaritySubmitResponse {
  status: 'SUBMITTED'
  submittedAt: string
  receipt: ClarityReceiptEntry[]
}

export type ScopeVerdict = 'IN_SCOPE' | 'GREY_AREA' | 'OUT_OF_SCOPE'

export interface ScopeDiffItem {
  id: string
  verdict: ScopeVerdict
  title: string
  summary: string
  newMessageQuote: string
  lockedBriefQuote?: string | null
  rationale: string
}

export interface ScopeCheckResponse {
  briefId: string
  checkedAt: string
  items: ScopeDiffItem[]
  changeOrderReply: string
}

export interface SpeechTranscribeResponse {
  transcript: string
  language?: string
}

export const AuditInputSchema = z.object({
  rawMessage: z
    .string()
    .trim()
    .min(10, 'Client message must be at least 10 characters.')
    .max(10000, 'Client message cannot exceed 10,000 characters.'),
  sourceLanguage: z.string().min(2),
  outputLanguage: z.string().min(2),
  inputMethod: z.enum(['paste', 'voice']),
})

export const ScopeCheckInputSchema = z.object({
  newMessage: z
    .string()
    .trim()
    .min(10, 'New client message must be at least 10 characters.')
    .max(10000, 'Message cannot exceed 10,000 characters.'),
})
