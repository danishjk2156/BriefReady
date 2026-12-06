export type ItemCategory =
  | 'DELIVERABLE'
  | 'FEATURE'
  | 'DESIGN'
  | 'CONSTRAINT'
  | 'DATE'
  | 'RESPONSIBILITY'
  | 'RISK';

export type AuditTier = 'CONFIRMED' | 'UNCLEAR' | 'MISSING';
export type PriorityLevel = 'HIGH' | 'MEDIUM' | 'LOW';
export type ConfirmationState =
  | 'CLIENT_CONFIRMED'
  | 'FREELANCER_ASSUMPTION'
  | 'UNDECIDED';

export type ProvenanceSource =
  | 'Original Request'
  | 'Clarity Link'
  | 'Manual Edit'
  | 'Freelancer Draft'
  | 'Change Order';

export type ScopeVerdict = 'IN_SCOPE' | 'GREY_AREA' | 'OUT_OF_SCOPE';

export interface ProvenanceEvent {
  id: string;
  at: string;
  source: ProvenanceSource | 'Baseline Lock' | 'ScopeGuard';
  kind:
    | 'AUDIT'
    | 'EDIT'
    | 'ASSUMPTION'
    | 'DEFERRED'
    | 'CLIENT_ANSWER'
    | 'LOCK'
    | 'SCOPE_CHECK';
  itemId?: string;
  title: string;
  previousValue?: string | null;
  newValue?: string | null;
  note?: string;
}

export interface AuditItem {
  id: string;
  category: ItemCategory;
  label: string;
  value: string; // "To be confirmed" when tier === 'MISSING'
  tier: AuditTier;
  /** Distinguishes client-verified facts from freelancer proposals or deferred gaps. */
  confirmationState?: ConfirmationState;
  /** IDs of other AuditItems this requirement depends on. */
  dependsOn?: string[];
  verbatimQuote?: string | null; // Always in original source language
  translatedGloss?: string | null; // Optional English gloss for non-English inputs
  verifiedOffset?: { start: number; end: number } | null;
  vagueTerm?: string | null;
  provenance: {
    source: ProvenanceSource;
    timestamp: string;
  };
}

export interface UnsettledDecision {
  id: string;
  topic: string;
  whyItMatters: string;
  relatedItemId?: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  isConfirmed: boolean; // False => displays "To be confirmed"
  completed: boolean;
}

export interface ClientQuestion {
  id: string;
  itemId: string;
  priority: PriorityLevel;
  question: string;
  whyItMatters?: string;
  quotedContext?: string | null;
  inputType: 'date_picker' | 'option_pills' | 'binary_toggle' | 'text';
  options?: string[];
  deferred?: boolean;
  isFollowUp?: boolean;
}

export type ClarityLanguage = 'en' | 'ta' | 'hi';

export interface TranslatedQuestionVariant {
  id: string;
  itemId: string;
  question: string;
  options?: string[] | null;
}

export interface ClarityTranslationsMap {
  en: TranslatedQuestionVariant[];
  ta: TranslatedQuestionVariant[];
  hi: TranslatedQuestionVariant[];
}

export interface BackendProvenanceEntry {
  id: number;
  itemId: string;
  sourceTag: 'Original Request' | 'Clarity Link' | 'Manual Edit';
  previousValue: string | null;
  newValue: string;
  englishGloss: string | null;
  createdAt: string;
}

export interface AttachmentExtractResponse {
  extractedText: string;
  sourceType: 'pdf' | 'docx' | 'txt' | 'image' | 'multi';
}

export interface BackendHealthResponse {
  status: string;
  service: string;
  phase: number;
}

export interface ActiveClarityLink {
  token: string;
  url: string;
  status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED';
  createdAt?: string;
  expiresAt: string;
  submittedAt?: string | null;
  questionCount?: number;
}

export interface ClarityReceiptEntry {
  questionId?: string;
  itemId: string;
  label?: string;
  question: string;
  value?: string;
  answer: string;
  isCustom: boolean;
  englishGloss?: string | null;
  answeredAt: string;
}

export interface BriefDetail {
  id: string;
  title: string;
  rawMessage: string;
  detectedLanguage: string;
  outputLanguage: string;
  analysisEngine?: 'gemini' | 'rules' | 'adaption';
  readinessScore: number; // 0-100
  isLocked: boolean;
  lockedAt?: string | null;
  items: AuditItem[];
  vagueTerms: { term: string; quote: string; risk: string; verifiedOffset?: { start: number; end: number } | null }[];
  unsettledDecisions: UnsettledDecision[];
  checklist: ChecklistItem[];
  questions: ClientQuestion[];
  activeClarityLink?: ActiveClarityLink | null;
  clarityReceipt?: ClarityReceiptEntry[];
  events?: ProvenanceEvent[];
  provenanceLogs?: BackendProvenanceEntry[];
  scopeChecks?: ScopeCheckResponse[];
  createdAt?: string;
  updatedAt?: string;
}

export interface AuditRequestPayload {
  rawMessage: string;
  sourceLanguage: string;
  outputLanguage: string;
  inputMethod: 'paste' | 'voice' | 'sample' | 'attachment';
}

export interface PatchBriefPayload {
  title?: string;
  itemEdit?: {
    itemId: string;
    value: string;
    tier?: AuditTier;
    asAssumption?: boolean;
    leaveUndecided?: boolean;
    confirmationState?: ConfirmationState;
  };
  items?: AuditItem[];
  vagueTerms?: BriefDetail['vagueTerms'];
  unsettledDecisions?: UnsettledDecision[];
  checklist?: ChecklistItem[];
  questions?: ClientQuestion[];
}

export interface FollowUpRequestPayload {
  itemId: string;
  answer: string;
}

export interface FollowUpResponse {
  questions: ClientQuestion[];
  addedCount: number;
  engine: 'gemini' | 'rules';
}

export interface ClarityLinkLoadResponse {
  token: string;
  briefId?: string;
  briefTitle: string;
  outputLanguage: string;
  detectedLanguage?: string;
  status: 'ACTIVE' | 'SUBMITTED';
  expiresAt: string;
  submittedAt?: string | null;
  questions: ClientQuestion[];
  translations?: ClarityTranslationsMap | null;
  receipt?: ClarityReceiptEntry[] | null;
}

export interface ClaritySubmitPayload {
  answers: {
    questionId?: string;
    itemId: string;
    value: string;
    answer?: string;
    isCustom: boolean;
    language?: ClarityLanguage;
  }[];
}

export interface ClaritySubmitResponse {
  status: 'SUBMITTED';
  briefId?: string;
  submittedAt: string;
  updatedItemCount?: number;
  receipt: ClarityReceiptEntry[];
}

export interface ScopeDiffItem {
  id: string;
  requestedText: string;
  verdict: ScopeVerdict;
  newMessageQuote: string;
  baselineQuote?: string | null;
  rationale: string;
  suggestedImpact: string;
}

export interface ScopeCheckResponse {
  briefId: string;
  checkedAt: string;
  summary: {
    inScopeCount: number;
    greyAreaCount: number;
    outOfScopeCount: number;
  };
  diffs: ScopeDiffItem[];
  changeOrderReply: string;
}
