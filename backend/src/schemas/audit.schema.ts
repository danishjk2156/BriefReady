import { z } from 'zod';

export const CLARITY_LANGUAGES = ['en', 'ta', 'hi'] as const;

export const clarityLanguageSchema = z.enum(CLARITY_LANGUAGES);

export const auditCategorySchema = z.enum([
  'DELIVERABLE',
  'FEATURE',
  'CONSTRAINT',
  'DATE',
  'RESPONSIBILITY'
]);

export const auditTierSchema = z.enum(['CONFIRMED', 'UNCLEAR', 'MISSING']);

export const sourceTagSchema = z.enum([
  'Original Request',
  'Clarity Link',
  'Manual Edit'
]);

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
    .max(10000, 'Client message cannot exceed 10,000 characters.'),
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
  vagueTerm: z.string().nullable().optional().default(null)
});

export const llmVagueTermSchema = z.object({
  term: z.string().min(1),
  quote: z.string().min(1),
  risk: z.string().min(1)
});

export const unsettledDecisionSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  whyItMatters: z.string().min(1)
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
  options: z.array(z.string().min(1)).nullable().optional()
});

export const llmAuditOutputSchema = z.object({
  title: z.string().min(1),
  detectedLanguage: z.string().min(2).max(16),
  items: z.array(llmAuditItemSchema).min(1),
  vagueTerms: z.array(llmVagueTermSchema).default([]),
  unsettledDecisions: z.array(unsettledDecisionSchema).default([]),
  checklist: z.array(checklistItemSchema).default([]),
  questions: z.array(clarifyingQuestionSchema).default([])
});

export const verifiedAuditItemSchema = llmAuditItemSchema.extend({
  verifiedOffset: verifiedOffsetSchema.nullable(),
  provenance: z.object({
    source: sourceTagSchema,
    timestamp: z.string()
  })
});

export const verifiedVagueTermSchema = llmVagueTermSchema.extend({
  verifiedOffset: verifiedOffsetSchema.nullable().optional()
});

export const scopeVerdictSchema = z.enum(['IN_SCOPE', 'GREY_AREA', 'OUT_OF_SCOPE']);

export const scopeDiffItemSchema = z.object({
  id: z.string().min(1),
  requestedText: z.string().min(1),
  verdict: scopeVerdictSchema,
  newMessageQuote: z.string().min(1),
  baselineQuote: z.string().nullable().default(null),
  rationale: z.string().min(1),
  suggestedImpact: z.string().min(1)
});

export const scopeCheckResultSchema = z.object({
  briefId: z.string().min(1),
  checkedAt: z.string(),
  summary: z.object({
    inScopeCount: z.number().int().nonnegative(),
    greyAreaCount: z.number().int().nonnegative(),
    outOfScopeCount: z.number().int().nonnegative()
  }),
  diffs: z.array(scopeDiffItemSchema),
  changeOrderReply: z.string()
});

export const auditPayloadSchema = z.object({
  items: z.array(verifiedAuditItemSchema),
  vagueTerms: z.array(verifiedVagueTermSchema),
  unsettledDecisions: z.array(unsettledDecisionSchema),
  checklist: z.array(checklistItemSchema),
  questions: z.array(clarifyingQuestionSchema),
  isLocked: z.boolean().optional(),
  lockedAt: z.string().nullable().optional(),
  scopeChecks: z.array(scopeCheckResultSchema).optional()
});

export const patchBriefSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    items: z.array(verifiedAuditItemSchema).min(1).optional(),
    vagueTerms: z.array(verifiedVagueTermSchema).optional(),
    unsettledDecisions: z.array(unsettledDecisionSchema).optional(),
    checklist: z.array(checklistItemSchema).optional(),
    questions: z.array(clarifyingQuestionSchema).optional()
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.items !== undefined ||
      data.vagueTerms !== undefined ||
      data.unsettledDecisions !== undefined ||
      data.checklist !== undefined ||
      data.questions !== undefined,
    { message: 'At least one editable brief field must be provided.' }
  );

export type ClarityLanguage = z.infer<typeof clarityLanguageSchema>;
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

export interface ActiveClarityLinkSummary {
  token: string;
  url: string;
  status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED';
  expiresAt: string;
  submittedAt: string | null;
  questionCount: number;
}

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
  activeClarityLink: ActiveClarityLinkSummary | null;
  provenanceLogs?: ProvenanceEntry[];
  scopeChecks?: ScopeCheckResult[];
  createdAt?: string;
  updatedAt?: string;
}
