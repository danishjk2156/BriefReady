import { z } from 'zod';

export const CLARITY_LANGUAGES = ['en', 'ta', 'hi'] as const;

export const clarityLanguageSchema = z.enum(CLARITY_LANGUAGES);

export const auditCategorySchema = z.enum([
  'DELIVERABLE',
  'FEATURE',
  'DESIGN',
  'TECHNICAL',
  'CONSTRAINT',
  'DATE',
  'RESPONSIBILITY',
  'RISK'
]);

export const auditTierSchema = z.enum(['CONFIRMED', 'UNCLEAR', 'MISSING']);

export const PROJECT_TYPES = [
  'PORTFOLIO_BROCHURE',
  'ECOMMERCE',
  'BOOKING_SERVICE',
  'SAAS_WEB_APP',
  'CONTENT_CMS',
  'GENERAL'
] as const;

export const projectTypeSchema = z.enum(PROJECT_TYPES);

export const referenceIntentSchema = z.enum([
  'design_visual',
  'specific_feature_or_action',
  'layout_or_structure',
  'content_or_tone',
  'open_ended_etc',
  'vague_reference',
  'none'
]);

export type ReferenceIntent = z.infer<typeof referenceIntentSchema>;

export const confirmationStateSchema = z.enum([
  'CLIENT_CONFIRMED',
  'FREELANCER_ASSUMPTION',
  'UNDECIDED',
  'CLIENT_DELEGATED'
]);

export const sourceTagSchema = z.enum([
  'Original Request',
  'Clarity Link',
  'Manual Edit',
  'Freelancer Draft',
  'Change Order',
  'Manual Waiver',
  'Superseded via Clarity Link',
  'Chat Reply Sync',
  'References Mentioned'
]);

export const quoteMatchStatusSchema = z.enum(['exact', 'normalized', 'paraphrased']);

export const rubricDimensionStatusSchema = z.enum([
  'confirmed',
  'unclear',
  'missing',
  'conflict'
]);

export const rubricCoverageSchema = z
  .object({
    deliverables: rubricDimensionStatusSchema,
    features_pages: rubricDimensionStatusSchema,
    content_ownership: rubricDimensionStatusSchema,
    timeline: rubricDimensionStatusSchema,
    budget_revisions: rubricDimensionStatusSchema,
    definition_of_done: rubricDimensionStatusSchema
  })
  .catchall(rubricDimensionStatusSchema);

export const collisionTypeSchema = z.enum([
  'DIRECT_CONTRADICTION',
  'TEMPORAL_PARADOX',
  'SCOPE_CONTRADICTION',
  'UNVERIFIABLE_DONE'
]);
export const collisionSeveritySchema = z.enum(['CRITICAL', 'WARNING']);
export const collisionStatusSchema = z.enum(['open', 'resolved', 'waived']);

export const collisionSchema = z.object({
  id: z.string().min(1),
  type: collisionTypeSchema,
  severity: collisionSeveritySchema,
  title: z.string().min(1).default('Scope Contradiction Detected'),
  description: z.string().min(1).default('Conflicting stakeholder requirements or timelines require alignment before locking scope.'),
  clauseAId: z.string().min(1),
  clauseBId: z.string().nullable().optional().default(null),
  clauseAQuote: z.string().nullable().optional().default(null),
  clauseBQuote: z.string().nullable().optional().default(null),
  confidence: z.number().int().min(1).max(5).default(5),
  status: collisionStatusSchema.default('open'),
  resolution: z.string().nullable().optional().default(null),
  optionA: z.string().nullable().optional().default(null),
  optionB: z.string().nullable().optional().default(null)
});

export const explicitExclusionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  origin: z.enum(['Original Request', 'Manual Edit', 'Clarity Link', 'AI Suggested']).default('Manual Edit'),
  locked: z.boolean().default(false)
});

export const acceptanceCriterionSchema = z.object({
  deliverableId: z.string().min(1),
  observableProperty: z.string().trim().min(1),
  threshold: z.string().trim().min(1),
  approver: z.string().trim().min(1),
  reference: z.string().trim().min(1)
});

export const readinessBreakdownSchema = z.object({
  basePercent: z.number().int().min(0).max(100),
  confirmedCount: z.number().int().nonnegative(),
  unclearCount: z.number().int().nonnegative(),
  missingCount: z.number().int().nonnegative(),
  openCriticalCount: z.number().int().nonnegative(),
  openWarningCount: z.number().int().nonnegative(),
  cappedAt79: z.boolean(),
  finalScore: z.number().int().min(0).max(100)
});

export const questionPrioritySchema = z.enum(['HIGH', 'MEDIUM', 'LOW']);

export const questionInputTypeSchema = z.enum([
  'date_picker',
  'option_pills',
  'binary_toggle',
  'text'
]);

export const verifiedOffsetSchema = z.object({
  start: z.number().int().nonnegative(),
  end: z.number().int().nonnegative()
});

export const auditRequestSchema = z.object({
  rawMessage: z
    .string()
    .trim()
    .min(10, 'Client message must be at least 10 characters.')
    .max(8000, 'Client message cannot exceed 8,000 characters.'),
  sourceLanguage: z.string().trim().min(2).max(16).default('auto'),
  outputLanguage: clarityLanguageSchema.default('en'),
  inputMethod: z.enum(['paste', 'voice', 'attachment']).default('paste')
});

export const llmAuditItemSchema = z.object({
  id: z.string().min(1),
  category: auditCategorySchema,
  label: z.string().min(1),
  value: z.string().min(1),
  tier: auditTierSchema,
  verbatimQuote: z.string().nullable(),
  translatedGloss: z.string().nullable().optional().default(null),
  vagueTerm: z.string().nullable().optional().default(null),
  confirmationState: confirmationStateSchema.optional(),
  superseded: z.boolean().optional(),
  dependsOn: z.array(z.string().min(1)).optional()
});

export const llmVagueTermSchema = z.object({
  term: z.string().min(1),
  quote: z.string().min(1),
  risk: z.string().min(1)
});

export const unsettledDecisionSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  whyItMatters: z.string().min(1),
  relatedItemId: z.string().nullable().optional()
});

export const checklistItemSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  isConfirmed: z.boolean(),
  completed: z.boolean().default(false)
});

export const clarifyingQuestionSchema = z.object({
  id: z.string().min(1),
  itemId: z.string().min(1),
  priority: questionPrioritySchema,
  question: z.string().min(1),
  quotedContext: z.string().nullable().default(null),
  inputType: questionInputTypeSchema,
  options: z.array(z.string().min(1)).nullable().optional(),
  whyItMatters: z.string().nullable().optional(),
  deferred: z.boolean().optional(),
  isFollowUp: z.boolean().optional(),
  optionA: z.string().nullable().optional(),
  optionB: z.string().nullable().optional(),
  collisionId: z.string().nullable().optional()
});

export const llmCollisionSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['DIRECT_CONTRADICTION', 'TEMPORAL_PARADOX', 'SCOPE_CONTRADICTION']),
  severity: collisionSeveritySchema.default('CRITICAL'),
  title: z.string().min(1).default('Scope Contradiction Detected'),
  description: z.string().min(1).default('Conflicting stakeholder requirements or timelines require alignment before locking scope.'),
  clauseAId: z.string().min(1),
  clauseBId: z.string().nullable().optional().default(null),
  confidence: z.number().int().min(1).max(5).default(4),
  optionA: z.string().nullable().optional().default(null),
  optionB: z.string().nullable().optional().default(null)
});

export const llmAuditOutputSchema = z.object({
  title: z.string().min(1),
  detectedLanguage: z.string().min(2).max(16),
  projectType: projectTypeSchema.optional().default('GENERAL'),
  referenceIntent: referenceIntentSchema.optional().default('none'),
  items: z.array(llmAuditItemSchema).min(1),
  vagueTerms: z.array(llmVagueTermSchema).default([]),
  unsettledDecisions: z.array(unsettledDecisionSchema).default([]),
  checklist: z.array(checklistItemSchema).default([]),
  questions: z.array(clarifyingQuestionSchema).default([]),
  collisions: z.array(llmCollisionSchema).optional().default([]),
  suggestedExclusions: z.array(z.string().min(1)).optional().default([])
});

export const verifiedAuditItemSchema = llmAuditItemSchema.extend({
  verifiedOffset: verifiedOffsetSchema.nullable(),
  matchStatus: quoteMatchStatusSchema.nullable().optional(),
  provenance: z.object({
    source: sourceTagSchema,
    timestamp: z.string()
  })
});

export const verifiedVagueTermSchema = llmVagueTermSchema.extend({
  verifiedOffset: verifiedOffsetSchema.nullable().optional(),
  matchStatus: quoteMatchStatusSchema.nullable().optional()
});

export const scopeVerdictSchema = z.enum(['IN_SCOPE', 'GREY_AREA', 'OUT_OF_SCOPE']);
export const scopeReplyToneSchema = z.enum(['collaborative', 'concise', 'formal']);

export const scopeDiffItemSchema = z.object({
  id: z.string().min(1),
  requestedText: z.string().min(1),
  verdict: scopeVerdictSchema,
  newMessageQuote: z.string().min(1),
  baselineQuote: z.string().nullable().default(null),
  matchedExclusionId: z.string().nullable().optional().default(null),
  matchedExclusionText: z.string().nullable().optional().default(null),
  rationale: z.string().min(1),
  suggestedImpact: z.string().min(1)
});

export const scopeOptionsReplySchema = z.object({
  option1Phase2: z.string(),
  option2Swap: z.string(),
  option3AddNow: z.string()
});

export const scopeCheckResultSchema = z.object({
  briefId: z.string().min(1),
  checkedAt: z.string(),
  tone: scopeReplyToneSchema.optional().default('collaborative'),
  summary: z.object({
    inScopeCount: z.number().int().nonnegative(),
    greyAreaCount: z.number().int().nonnegative(),
    outOfScopeCount: z.number().int().nonnegative()
  }),
  diffs: z.array(scopeDiffItemSchema),
  changeOrderReply: z.string(),
  optionsReply: scopeOptionsReplySchema.optional()
});

export const clarityDraftStateSchema = z.object({
  status: z.enum(['draft', 'published', 'submitted']).default('draft'),
  reviewedByFreelancer: z.boolean().default(false),
  questions: z.array(clarifyingQuestionSchema).default([]),
  updatedAt: z.string().optional()
});

export const formattedBriefItemSchema = z.object({
  label: z.string().min(1),
  detail: z.string().min(1),
  isClientDelegated: z.boolean().optional().default(false),
  quote: z.string().nullable().optional().default(null)
});

export const formattedScopeGroupSchema = z.object({
  groupTitle: z.string().min(1),
  items: z.array(formattedBriefItemSchema)
});

export const formattedDocumentSchema = z.object({
  executiveSummary: z.string().min(1),
  confirmedScopeGroups: z.array(formattedScopeGroupSchema).default([]),
  technicalRequirements: z.array(formattedBriefItemSchema).default([]),
  deliverablesAndTimeline: z.array(formattedBriefItemSchema).default([]),
  explicitExclusions: z.array(z.string().min(1)).default([]),
  remainingOpenDecisions: z.array(formattedBriefItemSchema).default([]),
  clientSignOff: z
    .object({
      signerName: z.string().nullable().optional().default(null),
      signerRole: z.string().nullable().optional().default(null),
      submittedAt: z.string().nullable().optional().default(null),
      summaryNote: z.string().nullable().optional().default(null)
    })
    .nullable()
    .optional()
    .default(null),
  synthesizedAt: z.string()
});

export const changeOrderRecordSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  title: z.string().min(1),
  scopeItems: z.array(z.string().min(1)).default([]),
  costDelta: z.string().min(1),
  timelineDelta: z.string().min(1),
  decision: z.enum(['approved', 'deferred']),
  signerName: z.string().min(1),
  signerRole: z.string().min(1),
  signedAt: z.string(),
  scopeCheckId: z.string().nullable().optional().default(null)
});

export type ChangeOrderRecord = z.infer<typeof changeOrderRecordSchema>;

export const auditPayloadSchema = z.object({
  projectType: projectTypeSchema.optional().default('GENERAL'),
  items: z.array(verifiedAuditItemSchema),
  vagueTerms: z.array(verifiedVagueTermSchema),
  unsettledDecisions: z.array(unsettledDecisionSchema),
  checklist: z.array(checklistItemSchema),
  questions: z.array(clarifyingQuestionSchema),
  rubricCoverage: rubricCoverageSchema.optional(),
  collisions: z.array(collisionSchema).optional().default([]),
  explicitExclusions: z.array(explicitExclusionSchema).optional().default([]),
  acceptanceCriteria: z.array(acceptanceCriterionSchema).optional().default([]),
  readinessBreakdown: readinessBreakdownSchema.optional(),
  clarityDraft: clarityDraftStateSchema.nullable().optional(),
  formattedDocument: formattedDocumentSchema.nullable().optional().default(null),
  isLocked: z.boolean().optional(),
  lockedAt: z.string().nullable().optional(),
  scopeChecks: z.array(scopeCheckResultSchema).optional(),
  changeOrders: z.array(changeOrderRecordSchema).optional().default([])
});

export const patchBriefSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    items: z.array(verifiedAuditItemSchema).min(1).optional(),
    vagueTerms: z.array(verifiedVagueTermSchema).optional(),
    unsettledDecisions: z.array(unsettledDecisionSchema).optional(),
    checklist: z.array(checklistItemSchema).optional(),
    questions: z.array(clarifyingQuestionSchema).optional(),
    collisions: z.array(collisionSchema).optional(),
    explicitExclusions: z.array(explicitExclusionSchema).optional(),
    acceptanceCriteria: z.array(acceptanceCriterionSchema).optional()
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.items !== undefined ||
      data.vagueTerms !== undefined ||
      data.unsettledDecisions !== undefined ||
      data.checklist !== undefined ||
      data.questions !== undefined ||
      data.collisions !== undefined ||
      data.explicitExclusions !== undefined ||
      data.acceptanceCriteria !== undefined,
    { message: 'At least one editable brief field must be provided.' }
  );

export type ClarityLanguage = z.infer<typeof clarityLanguageSchema>;
export type ProjectType = z.infer<typeof projectTypeSchema>;
export type AuditRequest = z.infer<typeof auditRequestSchema>;
export type AuditCategory = z.infer<typeof auditCategorySchema>;
export type AuditTier = z.infer<typeof auditTierSchema>;
export type SourceTag = z.infer<typeof sourceTagSchema>;
export type VerifiedOffset = z.infer<typeof verifiedOffsetSchema>;
export type LlmAuditOutput = z.infer<typeof llmAuditOutputSchema>;
export type VerifiedAuditItem = z.infer<typeof verifiedAuditItemSchema>;
export type VerifiedVagueTerm = z.infer<typeof verifiedVagueTermSchema>;
export type UnsettledDecision = z.infer<typeof unsettledDecisionSchema>;
export type ChecklistItem = z.infer<typeof checklistItemSchema>;
export type ClarifyingQuestion = z.infer<typeof clarifyingQuestionSchema>;
export type AuditPayload = z.infer<typeof auditPayloadSchema>;
export type PatchBriefRequest = z.infer<typeof patchBriefSchema>;

export interface ProvenanceEntry {
  id: number;
  itemId: string;
  sourceTag: SourceTag;
  previousValue: string | null;
  newValue: string;
  englishGloss: string | null;
  createdAt: string;
}

export type ScopeDiffItem = z.infer<typeof scopeDiffItemSchema>;
export type ScopeCheckResult = z.infer<typeof scopeCheckResultSchema>;
export type ScopeReplyTone = z.infer<typeof scopeReplyToneSchema>;
export type QuoteMatchStatus = z.infer<typeof quoteMatchStatusSchema>;
export type RubricDimensionStatus = z.infer<typeof rubricDimensionStatusSchema>;
export type RubricCoverage = z.infer<typeof rubricCoverageSchema>;
export type ScopeCollision = z.infer<typeof collisionSchema>;
export type ExplicitExclusion = z.infer<typeof explicitExclusionSchema>;
export type AcceptanceCriterion = z.infer<typeof acceptanceCriterionSchema>;
export type ReadinessBreakdown = z.infer<typeof readinessBreakdownSchema>;
export type ClarityDraftState = z.infer<typeof clarityDraftStateSchema>;
export type FormattedBriefItem = z.infer<typeof formattedBriefItemSchema>;
export type FormattedScopeGroup = z.infer<typeof formattedScopeGroupSchema>;
export type FormattedDocument = z.infer<typeof formattedDocumentSchema>;

export interface ActiveClarityLinkSummary {
  token: string;
  url: string;
  status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED';
  clarityStatus?: 'draft' | 'published' | 'submitted';
  reviewedByFreelancer?: boolean;
  expiresAt: string;
  submittedAt: string | null;
  signerName?: string | null;
  signerRole?: string | null;
  acknowledgedAt?: string | null;
  questionCount: number;
}

export interface ClarityReceiptEntryBrief {
  questionId: string;
  itemId: string;
  question: string;
  value: string;
  answer: string;
  isCustom: boolean;
  englishGloss: string | null;
  answeredAt: string;
}

export interface BriefDetail {
  id: string;
  title: string;
  rawMessage: string;
  detectedLanguage: string;
  outputLanguage: ClarityLanguage;
  isLocked?: boolean;
  lockedAt?: string | null;
  items: VerifiedAuditItem[];
  vagueTerms: VerifiedVagueTerm[];
  unsettledDecisions: UnsettledDecision[];
  checklist: ChecklistItem[];
  questions: ClarifyingQuestion[];
  rubricCoverage?: RubricCoverage;
  collisions?: ScopeCollision[];
  explicitExclusions?: ExplicitExclusion[];
  acceptanceCriteria?: AcceptanceCriterion[];
  readinessBreakdown?: ReadinessBreakdown;
  clarityDraft?: ClarityDraftState | null;
  formattedDocument?: FormattedDocument | null;
  activeClarityLink: ActiveClarityLinkSummary | null;
  clarityReceipt?: ClarityReceiptEntryBrief[];
  provenanceLogs?: ProvenanceEntry[];
  scopeChecks?: ScopeCheckResult[];
  createdAt?: string;
  updatedAt?: string;
}
