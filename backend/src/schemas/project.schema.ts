import { z } from 'zod';
import {
  acceptanceCriterionSchema,
  auditPayloadSchema,
  clarityLanguageSchema,
  clarifyingQuestionSchema,
  checklistItemSchema,
  collisionSchema,
  explicitExclusionSchema,
  projectTypeSchema,
  scopeCheckResultSchema,
  verifiedAuditItemSchema,
  type ActiveClarityLinkSummary,
  type AuditPayload,
  type ProvenanceEntry
} from './audit.schema.js';

export interface ClarityReceiptEntry {
  questionId: string;
  itemId: string;
  question: string;
  value: string;
  answer: string;
  isCustom: boolean;
  englishGloss: string | null;
  answeredAt: string;
}

export const messageRoleSchema = z.enum(['user', 'assistant', 'system']);
export type MessageRole = z.infer<typeof messageRoleSchema>;

export const messageSourceTypeSchema = z.enum([
  'paste',
  'dictate',
  'ocr',
  'instruction',
  'clarity_sync'
]);
export type MessageSourceType = z.infer<typeof messageSourceTypeSchema>;

export const messageAttachmentMetaSchema = z.object({
  name: z.string().min(1),
  mimeType: z.string().min(1),
  previewDataUrl: z.string().max(400_000).optional(),
  isImage: z.boolean().optional()
});

export type MessageAttachmentMeta = z.infer<typeof messageAttachmentMetaSchema>;

export const urlFindingMetaSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  summary: z.string().min(1),
  category: z.enum(['DESIGN', 'FEATURES', 'CONTENT', 'TECHNICAL', 'EXCLUSIONS']),
  sourceUrl: z.string().min(1),
  evidence: z.string().min(1)
});

export const urlReferenceArtifactSchema = z.object({
  url: z.string().min(1),
  domain: z.string().min(1),
  pageTitle: z.string(),
  objective: z.string().min(1),
  stance: z.enum(['adopt', 'avoid', 'clarify_first']),
  traversedUrls: z.array(z.string()),
  found: z.boolean(),
  findings: z.array(urlFindingMetaSchema),
  status: z.enum(['scanned', 'unverified']),
  visualSummary: z.string().nullable().optional(),
  error: z.string().optional()
});

export const messageArtifactMetaSchema = z
  .object({
    version: z.number().int().positive().optional(),
    changedIds: z.array(z.string()).optional(),
    mode: z.enum(['initial_audit', 'draft_patch', 'locked_scope_guard', 'clarity_sync', 'system', 'chat_qa']).optional(),
    type: z.enum(['clarity_draft_ready']).optional(),
    questionIds: z.array(z.string()).optional(),
    intent: z.enum(['chat_qa', 'brief_update', 'scope_guard']).optional(),
    route: z
      .enum(['chitchat_or_help', 'brief_qa', 'clarity_action', 'brief_intake', 'brief_edit', 'scope_guard'])
      .optional(),
    routeConfidence: z.number().min(0).max(1).optional(),
    didUpdateBrief: z.boolean().optional(),
    classification: z.enum(['initial_request', 'client_followup', 'freelancer_edit', 'exclusion_note', 'reminder', 'scope_creep', 'chat_qa']).optional(),
    scopeCheck: scopeCheckResultSchema.optional(),
    appliedChangeOrder: z.boolean().optional(),
    signerName: z.string().nullable().optional(),
    signerRole: z.string().nullable().optional(),
    attachments: z.array(messageAttachmentMetaSchema).max(3).optional(),
    urlReference: urlReferenceArtifactSchema.optional()
  })
  .nullable()
  .optional();

export type MessageArtifactMeta = z.infer<typeof messageArtifactMetaSchema>;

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
  role: MessageRole;
  content: string;
  sourceType: MessageSourceType;
  artifactMeta: MessageArtifactMeta;
  senderUserId?: string | null;
  senderName?: string | null;
  createdAt: string;
}

export interface WorkspaceProject {
  id: string;
  userId?: string | null;
  title: string;
  status: 'draft' | 'locked';
  version: number;
  outputLanguage: 'en' | 'ta' | 'hi';
  rawMessage: string;
  briefData: AuditPayload;
  lockedSnapshot: AuditPayload | null;
  chats: WorkspaceChat[];
  provenanceLogs: ProvenanceEntry[];
  activeClarityLink: ActiveClarityLinkSummary | null;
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
  outputLanguage: 'en' | 'ta' | 'hi';
  readinessScore: number;
  openCount: number;
  confirmedCount: number;
  itemCount: number;
  chats: WorkspaceChat[];
  updatedAt: string;
  createdAt: string;
}

export const createProjectBodySchema = z.object({
  title: z.string().trim().min(1).max(120).optional().default('Untitled Scope Brief'),
  outputLanguage: clarityLanguageSchema.optional().default('en'),
  initialChatTitle: z.string().trim().min(1).max(80).optional().default('Initial Request')
});

export const createChatBodySchema = z.object({
  title: z.string().trim().min(1).max(80).optional().default('Follow-up Chat')
});

export const patchProjectBodySchema = z.object({
  expectedVersion: z.number().int().positive().optional(),
  title: z.string().trim().min(1).max(120).optional(),
  outputLanguage: clarityLanguageSchema.optional(),
  projectType: projectTypeSchema.optional(),
  items: z.array(verifiedAuditItemSchema).optional(),
  checklist: z.array(checklistItemSchema).optional(),
  questions: z.array(clarifyingQuestionSchema).optional(),
  explicitExclusions: z.array(explicitExclusionSchema).optional(),
  acceptanceCriteria: z.array(acceptanceCriterionSchema).optional(),
  collisions: z.array(collisionSchema).optional()
});

export type PatchProjectBody = z.infer<typeof patchProjectBodySchema>;

export const sendProjectMessageBodySchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty.')
    .max(8000, 'Message cannot exceed 8,000 characters.'),
  sourceType: messageSourceTypeSchema.optional().default('paste'),
  outputLanguage: clarityLanguageSchema.optional(),
  tone: z.enum(['collaborative', 'concise', 'formal']).optional().default('collaborative'),
  applyChangeOrder: z.boolean().optional().default(false),
  attachments: z.array(messageAttachmentMetaSchema).max(3).optional()
});

export type SendProjectMessageBody = z.infer<typeof sendProjectMessageBodySchema>;

export const publishProjectClarityBodySchema = z.object({
  questions: z.array(clarifyingQuestionSchema).min(1).optional(),
  revokePreviousActive: z.boolean().optional().default(false),
  label: z.string().trim().min(1).max(120).optional()
});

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

export const publishChangeOrderBodySchema = z.object({
  title: z.string().trim().min(1).max(160),
  scopeItems: z.array(z.string().trim().min(1)).min(1),
  costDelta: z.string().trim().min(1).max(120),
  timelineDelta: z.string().trim().min(1).max(120),
  scopeCheckId: z.string().trim().min(1).optional()
});

export type PublishChangeOrderBody = z.infer<typeof publishChangeOrderBodySchema>;

export interface BriefVersionSummary {
  id: string;
  projectId: string;
  version: number;
  summary: string | null;
  readinessScore: number;
  createdAt: string;
}

export interface BriefVersionSnapshot extends BriefVersionSummary {
  briefData: AuditPayload;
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

export function createEmptyBriefData(): AuditPayload {
  return auditPayloadSchema.parse({
    projectType: 'GENERAL',
    items: [],
    vagueTerms: [],
    unsettledDecisions: [],
    checklist: [],
    questions: [],
    rubricCoverage: {
      deliverables: 'missing',
      features_pages: 'missing',
      content_ownership: 'missing',
      timeline: 'missing',
      budget_revisions: 'missing',
      definition_of_done: 'missing'
    },
    collisions: [],
    explicitExclusions: [],
    acceptanceCriteria: [],
    readinessBreakdown: {
      basePercent: 0,
      confirmedCount: 0,
      unclearCount: 0,
      missingCount: 5,
      openCriticalCount: 0,
      openWarningCount: 0,
      cappedAt79: false,
      finalScore: 0
    },
    clarityDraft: null,
    isLocked: false,
    lockedAt: null,
    scopeChecks: []
  });
}
