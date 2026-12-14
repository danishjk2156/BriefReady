export type ItemCategory =
  | 'DELIVERABLE'
  | 'FEATURE'
  | 'DESIGN'
  | 'TECHNICAL'
  | 'CONSTRAINT'
  | 'DATE'
  | 'RESPONSIBILITY'
  | 'RISK';

export type AuditTier = 'CONFIRMED' | 'UNCLEAR' | 'MISSING';
export type PriorityLevel = 'HIGH' | 'MEDIUM' | 'LOW';
export type ProjectType =
  | 'PORTFOLIO_BROCHURE'
  | 'ECOMMERCE'
  | 'BOOKING_SERVICE'
  | 'SAAS_WEB_APP'
  | 'CONTENT_CMS'
  | 'GENERAL';

export type ConfirmationState =
  | 'CLIENT_CONFIRMED'
  | 'FREELANCER_ASSUMPTION'
  | 'UNDECIDED'
  | 'CLIENT_DELEGATED';

export type ProvenanceSource =
  | 'Original Request'
  | 'Clarity Link'
  | 'Manual Edit'
  | 'Freelancer Draft'
  | 'Change Order'
  | 'Manual Waiver'
  | 'Superseded via Clarity Link'
  | 'Chat Reply Sync'
  | 'References Mentioned';

export type QuoteMatchStatus = 'exact' | 'normalized' | 'paraphrased';
export type RubricDimensionStatus = 'confirmed' | 'unclear' | 'missing' | 'conflict';
export type ScopeReplyTone = 'collaborative' | 'concise' | 'formal';

export interface RubricCoverage {
  deliverables: RubricDimensionStatus;
  features_pages: RubricDimensionStatus;
  content_ownership: RubricDimensionStatus;
  timeline: RubricDimensionStatus;
  budget_revisions: RubricDimensionStatus;
  definition_of_done: RubricDimensionStatus;
  [archetypeDimension: string]: RubricDimensionStatus;
}

export interface ScopeCollision {
  id: string;
  type: 'DIRECT_CONTRADICTION' | 'TEMPORAL_PARADOX' | 'UNVERIFIABLE_DONE';
  severity: 'CRITICAL' | 'WARNING';
  title: string;
  description: string;
  clauseAId: string;
  clauseBId?: string | null;
  clauseAQuote?: string | null;
  clauseBQuote?: string | null;
  confidence: number;
  status: 'open' | 'resolved' | 'waived';
  resolution?: string | null;
  optionA?: string | null;
  optionB?: string | null;
}

export interface ExplicitExclusion {
  id: string;
  text: string;
  origin: 'Original Request' | 'Manual Edit' | 'Clarity Link' | 'AI Suggested';
  locked?: boolean;
}

export interface AcceptanceCriterion {
  deliverableId: string;
  observableProperty: string;
  threshold: string;
  approver: string;
  reference: string;
}

export interface ReadinessBreakdown {
  basePercent: number;
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  openCriticalCount: number;
  openWarningCount: number;
  cappedAt79: boolean;
  finalScore: number;
}

export interface ClarityDraftState {
  status: 'draft' | 'published' | 'submitted';
  reviewedByFreelancer: boolean;
  questions: ClientQuestion[];
  updatedAt?: string;
}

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
  matchStatus?: QuoteMatchStatus | null;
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
  optionA?: string | null;
  optionB?: string | null;
  collisionId?: string | null;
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
  sourceTag: ProvenanceSource;
  previousValue: string | null;
  newValue: string;
  englishGloss: string | null;
  createdAt: string;
}

export interface AttachmentExtractResponse {
  extractedText: string;
  sourceType: 'pdf' | 'docx' | 'txt' | 'image' | 'multi';
  visualStyleSummary?: string;
  visionStatus?: 'ok' | 'unverified';
  warning?: string;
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
  clarityStatus?: 'draft' | 'published' | 'submitted';
  reviewedByFreelancer?: boolean;
  createdAt?: string;
  expiresAt: string;
  submittedAt?: string | null;
  signerName?: string | null;
  signerRole?: string | null;
  acknowledgedAt?: string | null;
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
  projectType?: ProjectType;
  rawMessage: string;
  detectedLanguage: string;
  outputLanguage: string;
  analysisEngine?: 'gemini' | 'rules' | 'adaption';
  readinessScore: number; // 0-100
  isLocked: boolean;
  lockedAt?: string | null;
  items: AuditItem[];
  vagueTerms: {
    term: string;
    quote: string;
    risk: string;
    verifiedOffset?: { start: number; end: number } | null;
    matchStatus?: QuoteMatchStatus | null;
  }[];
  unsettledDecisions: UnsettledDecision[];
  checklist: ChecklistItem[];
  questions: ClientQuestion[];
  rubricCoverage?: RubricCoverage;
  collisions?: ScopeCollision[];
  explicitExclusions?: ExplicitExclusion[];
  acceptanceCriteria?: AcceptanceCriterion[];
  readinessBreakdown?: ReadinessBreakdown;
  clarityDraft?: ClarityDraftState | null;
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
  collisions?: ScopeCollision[];
  explicitExclusions?: ExplicitExclusion[];
  acceptanceCriteria?: AcceptanceCriterion[];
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
  signerName?: string | null;
  signerRole?: string | null;
  questions: ClientQuestion[];
  translations?: ClarityTranslationsMap | null;
  receipt?: ClarityReceiptEntry[] | null;
  /** 'clarity' (default) = question wizard; 'change_order' = addendum sign-off. */
  linkType?: 'clarity' | 'change_order';
  changeOrderPayload?: ChangeOrderPayload | null;
  acknowledgedAt?: string | null;
}

export type ChangeOrderDecision = 'approved' | 'deferred';

export interface ChangeOrderVariant {
  title: string;
  scopeItems: string[];
  costDelta: string;
  timelineDelta: string;
}

export interface ChangeOrderPayload extends ChangeOrderVariant {
  scopeCheckId?: string | null;
  translations?: Partial<Record<ClarityLanguage, ChangeOrderVariant>> | null;
}

export interface PublishChangeOrderPayload {
  title: string;
  scopeItems: string[];
  costDelta: string;
  timelineDelta: string;
  scopeCheckId?: string;
}

export interface PublishedChangeOrderLink {
  token: string;
  url: string;
  expiresAt?: string;
  whatsAppInviteText?: string;
}

export interface BriefVersionSummary {
  id: string;
  projectId: string;
  version: number;
  summary: string | null;
  readinessScore: number;
  createdAt: string;
}

export interface BriefVersionDiff {
  fromVersion: number;
  toVersion: number;
  readinessDelta: number;
  addedItems: Array<{ id: string; label: string; value: string; tier: string }>;
  removedItems: Array<{ id: string; label: string; value: string; tier: string }>;
  modifiedItems: Array<{
    id: string;
    label: string;
    fromValue: string;
    toValue: string;
    fromTier: string;
    toTier: string;
  }>;
  addedExclusions: string[];
}

export interface ChangeOrderSubmitPayload {
  decision: ChangeOrderDecision;
  answers: [];
  signerName: string;
  signerRole: string;
  acknowledged: boolean;
}

export interface ClaritySubmitPayload {
  answers: {
    questionId?: string;
    itemId: string;
    value: string;
    answer?: string;
    isCustom: boolean;
    delegatedToFreelancer?: boolean;
    language?: ClarityLanguage;
  }[];
  signerName?: string;
  signerRole?: string;
  acknowledged?: boolean;
  requireSignOff?: boolean;
}

export interface ClarityFlaggedField {
  questionId: string;
  itemId: string;
  reason: string;
}

export interface ClaritySubmitResponse {
  status: 'SUBMITTED' | 'needs_clarification';
  briefId?: string;
  submittedAt?: string;
  updatedItemCount?: number;
  receipt?: ClarityReceiptEntry[];
  signerName?: string | null;
  signerRole?: string | null;
  acknowledgedAt?: string | null;
  flaggedFields?: ClarityFlaggedField[];
  decision?: ChangeOrderDecision;
  changeOrder?: { id: string; code?: string; decision?: ChangeOrderDecision } | null;
}

export interface ReplySyncProposal {
  proposedItemUpdates: Array<{
    itemId: string;
    label: string;
    previousValue: string;
    newValue: string;
    verbatimQuote: string;
    matchStatus: QuoteMatchStatus;
  }>;
  resolvedQuestionIds: string[];
  resolvedCollisionIds: string[];
  summary: string;
}

export interface ScopeDiffItem {
  id: string;
  requestedText: string;
  verdict: ScopeVerdict;
  newMessageQuote: string;
  baselineQuote?: string | null;
  matchedExclusionId?: string | null;
  matchedExclusionText?: string | null;
  rationale: string;
  suggestedImpact: string;
}

export interface ScopeCheckResponse {
  briefId: string;
  checkedAt: string;
  tone?: ScopeReplyTone;
  summary: {
    inScopeCount: number;
    greyAreaCount: number;
    outOfScopeCount: number;
  };
  diffs: ScopeDiffItem[];
  changeOrderReply: string;
  optionsReply?: {
    option1Phase2: string;
    option2Swap: string;
    option3AddNow: string;
  };
}

export type MessageSourceType = 'paste' | 'dictate' | 'ocr' | 'instruction' | 'clarity_sync';

export interface MessageAttachmentMeta {
  name: string;
  mimeType: string;
  previewDataUrl?: string;
  isImage?: boolean;
}

export interface FormattedBriefItem {
  label: string;
  detail: string;
  isClientDelegated?: boolean;
  quote?: string | null;
}

export interface FormattedScopeGroup {
  groupTitle: string;
  items: FormattedBriefItem[];
}

export interface FormattedDocument {
  executiveSummary: string;
  confirmedScopeGroups: FormattedScopeGroup[];
  technicalRequirements: FormattedBriefItem[];
  deliverablesAndTimeline: FormattedBriefItem[];
  explicitExclusions: string[];
  remainingOpenDecisions: FormattedBriefItem[];
  clientSignOff?: {
    signerName?: string | null;
    signerRole?: string | null;
    submittedAt?: string | null;
    summaryNote?: string | null;
  } | null;
  synthesizedAt: string;
}

export interface UrlFindingMeta {
  id: string;
  label: string;
  summary: string;
  category: 'DESIGN' | 'FEATURES' | 'CONTENT' | 'TECHNICAL' | 'EXCLUSIONS';
  sourceUrl: string;
  evidence: string;
}

export interface UrlReferenceArtifact {
  url: string;
  domain: string;
  pageTitle: string;
  objective: string;
  stance: 'adopt' | 'avoid' | 'clarify_first';
  traversedUrls: string[];
  found: boolean;
  findings: UrlFindingMeta[];
  status: 'scanned' | 'unverified';
  visualSummary?: string | null;
  error?: string;
}

export interface MessageArtifactMeta {
  version?: number;
  changedIds?: string[];
  mode?: 'initial_audit' | 'draft_patch' | 'locked_scope_guard' | 'clarity_sync' | 'system' | 'chat_qa';
  type?: 'clarity_draft_ready';
  questionIds?: string[];
  intent?: 'chat_qa' | 'brief_update' | 'scope_guard';
  didUpdateBrief?: boolean;
  classification?:
    | 'initial_request'
    | 'client_followup'
    | 'freelancer_edit'
    | 'exclusion_note'
    | 'reminder'
    | 'scope_creep'
    | 'chat_qa';
  scopeCheck?: ScopeCheckResponse;
  appliedChangeOrder?: boolean;
  signerName?: string | null;
  signerRole?: string | null;
  attachments?: MessageAttachmentMeta[];
  urlReference?: UrlReferenceArtifact;
}

export interface WorkspaceChat {
  id: string;
  projectId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMessage {
  id: string;
  chatId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sourceType: MessageSourceType;
  artifactMeta: MessageArtifactMeta | null;
  senderUserId?: string | null;
  senderName?: string | null;
  createdAt: string;
}

export interface ProjectBriefData {
  projectType?: ProjectType;
  items: AuditItem[];
  vagueTerms: BriefDetail['vagueTerms'];
  unsettledDecisions: UnsettledDecision[];
  checklist: ChecklistItem[];
  questions: ClientQuestion[];
  rubricCoverage?: RubricCoverage;
  collisions?: ScopeCollision[];
  explicitExclusions?: ExplicitExclusion[];
  acceptanceCriteria?: AcceptanceCriterion[];
  readinessBreakdown?: ReadinessBreakdown;
  clarityDraft?: ClarityDraftState | null;
  formattedDocument?: FormattedDocument | null;
  isLocked?: boolean;
  lockedAt?: string | null;
  scopeChecks?: ScopeCheckResponse[];
}

export interface WorkspaceProject {
  id: string;
  userId?: string | null;
  currentUserRole?: 'owner' | 'editor' | 'viewer';
  title: string;
  status: 'draft' | 'locked';
  version: number;
  outputLanguage: ClarityLanguage;
  rawMessage: string;
  briefData: ProjectBriefData;
  lockedSnapshot: ProjectBriefData | null;
  chats: WorkspaceChat[];
  provenanceLogs: BackendProvenanceEntry[];
  activeClarityLink: ActiveClarityLink | null;
  clarityReceipt: ClarityReceiptEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary {
  id: string;
  title: string;
  status: 'draft' | 'locked';
  role?: 'owner' | 'editor' | 'viewer';
  version: number;
  outputLanguage: ClarityLanguage;
  readinessScore: number;
  openCount: number;
  confirmedCount: number;
  itemCount: number;
  chats: WorkspaceChat[];
  updatedAt: string;
  createdAt: string;
}

export interface SendWorkspaceMessageResponse {
  userMessage: WorkspaceMessage;
  assistantMessage: WorkspaceMessage;
  project: WorkspaceProject;
  briefData: ProjectBriefData;
  version: number;
  changedIds: string[];
  intent?: 'chat_qa' | 'brief_update' | 'scope_guard';
  didUpdateBrief?: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  tokenVersion?: number;
  createdAt?: string;
}

export interface AuthSessionInfo {
  id: string;
  userId: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface AuthResponse {
  user: AuthUser;
  migratedCount?: number;
}

export interface AuthMeResponse {
  user: AuthUser | null;
}

export interface ClarityLinkHistoryItem {
  id: string;
  token: string;
  roundNumber: number;
  label: string | null;
  status: 'ACTIVE' | 'SUBMITTED' | 'REVOKED' | 'EXPIRED';
  url: string;
  questionCount: number;
  questionLabels: string[];
  createdAt: string;
  expiresAt: string;
  submittedAt: string | null;
  revokedAt: string | null;
  signerName: string | null;
  signerRole: string | null;
}

export interface ProjectCollaborator {
  userId: string;
  name: string;
  email: string;
  role: 'owner' | 'editor' | 'viewer';
  joinedAt: string;
}

export interface ProjectCollaboratorsResponse {
  collaborators: ProjectCollaborator[];
  canManage: boolean;
  isGuestProject: boolean;
}
