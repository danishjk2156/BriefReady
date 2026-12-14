import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';
import { getPool, withTransaction } from '../db/pool.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  auditPayloadSchema,
  clarityLanguageSchema,
  type ActiveClarityLinkSummary,
  type AuditPayload,
  type ChangeOrderRecord,
  type ClarityLanguage,
  type ClarifyingQuestion,
  type FormattedDocument,
  type ProvenanceEntry,
  type SourceTag
} from '../schemas/audit.schema.js';
import type {
  ClarityTranslationsMap,
  NormalizedClarityAnswer
} from '../schemas/clarity.schema.js';
import {
  createEmptyBriefData,
  type BriefVersionSnapshot,
  type BriefVersionSummary,
  type ClarityLinkHistoryItem,
  type ClarityReceiptEntry,
  type PatchProjectBody,
  type ProjectCollaborator,
  type ProjectSummary,
  type WorkspaceChat,
  type WorkspaceMessage,
  type WorkspaceProject
} from '../schemas/project.schema.js';
import {
  cascadeResolveOverlappingDimensionItems,
  ensureArchetypeMandatoryRequirements,
  evaluateRubricAndLint,
  selectOpenQuestionsForBrief
} from './readinessAndLinter.js';
import { projectSseHub } from './sseHub.service.js';

export type OwnerInput = string | { sessionId: string; userId?: string | null };

function normalizeOwner(owner: OwnerInput): { sessionId: string; userId: string | null } {
  if (typeof owner === 'string') {
    return { sessionId: owner, userId: null };
  }
  return { sessionId: owner.sessionId, userId: owner.userId ?? null };
}

function isOwnerMatch(
  record: { sessionId: string; userId?: string | null; collaboratorUserIds?: string[] },
  owner: OwnerInput
): boolean {
  const { sessionId, userId } = normalizeOwner(owner);
  if (record.userId) {
    if (!userId) return false;
    return record.userId === userId || Boolean(record.collaboratorUserIds?.includes(userId));
  }
  if (userId) return false;
  return Boolean(sessionId && record.sessionId === sessionId);
}

function assertOwnerAccess(
  record: { sessionId: string; userId?: string | null; collaboratorUserIds?: string[] },
  owner: OwnerInput
): void {
  const { sessionId, userId } = normalizeOwner(owner);
  if (record.userId) {
    if (!userId) {
      throw new AppError(401, 'AUTH_REQUIRED', 'Please sign in to access this shared workspace.');
    }
    if (record.userId === userId || record.collaboratorUserIds?.includes(userId)) {
      return;
    }
    throw new AppError(
      403,
      'FORBIDDEN_COLLABORATOR',
      'You do not have collaborator access to this workspace.'
    );
  }
  if (!sessionId || record.sessionId !== sessionId) {
    throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
  }
}

export interface ChangeOrderTranslatedVariant {
  title: string;
  scopeItems: string[];
  costDelta: string;
  timelineDelta: string;
}

export interface ChangeOrderLinkPayload {
  title: string;
  scopeItems: string[];
  costDelta: string;
  timelineDelta: string;
  scopeCheckId?: string | null;
  translations?: Record<ClarityLanguage, ChangeOrderTranslatedVariant>;
}

export interface ScopedClarityPayload {
  questions: ClarifyingQuestion[];
  translations: ClarityTranslationsMap;
  reviewedByFreelancer?: boolean;
}

export interface ClaritySubmitMeta {
  signerName?: string | null;
  signerRole?: string | null;
  acknowledgedAt?: string | null;
  verifyCustomWithLlm?: boolean;
  decision?: 'approved' | 'deferred';
}

export interface StoredClientAnswersEnvelope {
  answers: NormalizedClarityAnswer[];
  signerName?: string | null;
  signerRole?: string | null;
  acknowledgedAt?: string | null;
}

export interface ClarityGetResult {
  token: string;
  briefId?: string;
  linkType?: 'clarity' | 'change_order';
  changeOrderPayload?: ChangeOrderLinkPayload | null;
  changeOrderReceipt?: ChangeOrderRecord | null;
  status: 'ACTIVE' | 'SUBMITTED';
  briefTitle: string;
  outputLanguage: ClarityLanguage;
  reviewedByFreelancer?: boolean;
  expiresAt: string;
  submittedAt: string | null;
  signerName?: string | null;
  signerRole?: string | null;
  acknowledgedAt?: string | null;
  questions: ClarifyingQuestion[];
  translations: ClarityTranslationsMap | null;
  receipt: ClarityReceiptEntry[] | null;
}

export type ClaritySubmitResult =
  | {
      status: 'SUBMITTED';
      linkType?: 'clarity' | 'change_order';
      briefId: string;
      submittedAt: string;
      updatedItemCount: number;
      receipt: ClarityReceiptEntry[];
      changeOrder?: ChangeOrderRecord | null;
      signerName?: string | null;
      signerRole?: string | null;
      acknowledgedAt?: string | null;
    }
  | {
      status: 'needs_clarification';
      briefId: string;
      flaggedFields: Array<{ questionId: string; itemId: string; reason: string }>;
    };

export interface LockBriefOptions {
  waiveCritical?: boolean;
  waiverReason?: string;
}

export function buildClarityUrl(token: string): string {
  const base = env.PUBLIC_APP_URL.replace(/\/+$/, '');
  return `${base}/c/${token}`;
}

export function unwrapClientAnswersEnvelope(
  raw: StoredClientAnswersEnvelope | NormalizedClarityAnswer[] | null | undefined
): StoredClientAnswersEnvelope {
  if (!raw) return { answers: [] };
  if (Array.isArray(raw)) return { answers: raw };
  return {
    answers: Array.isArray(raw.answers) ? raw.answers : [],
    signerName: raw.signerName ?? null,
    signerRole: raw.signerRole ?? null,
    acknowledgedAt: raw.acknowledgedAt ?? null
  };
}

export interface AppendChatMessagesInput {
  projectId: string;
  chatId: string;
  userMessage?: Omit<WorkspaceMessage, 'id' | 'chatId' | 'createdAt'> & { id?: string; createdAt?: string };
  assistantMessage?: Omit<WorkspaceMessage, 'id' | 'chatId' | 'createdAt'> & { id?: string; createdAt?: string };
  systemMessage?: Omit<WorkspaceMessage, 'id' | 'chatId' | 'createdAt'> & { id?: string; createdAt?: string };
  nextTitle?: string;
  nextRawMessage?: string;
  nextOutputLanguage?: ClarityLanguage;
  nextBriefData?: AuditPayload;
  incrementVersion?: boolean;
  newProvenance?: Array<Omit<ProvenanceEntry, 'id' | 'createdAt'>>;
  baseVersion?: number;
  expectedMode?: 'initial_audit' | 'draft_patch' | 'locked_scope_guard' | 'chat_qa';
  changedIds?: string[];
}

function mergeConcurrentBriefData(
  fresh: AuditPayload,
  proposed: AuditPayload,
  changedIds: string[]
): AuditPayload {
  const changedSet = new Set(changedIds);
  const freshById = new Map(fresh.items.map((item) => [item.id, item]));
  const mergedMap = new Map(fresh.items.map((item) => [item.id, item]));

  for (const item of proposed.items) {
    const existing = freshById.get(item.id);
    if (!existing) {
      mergedMap.set(item.id, item);
      continue;
    }
    if (changedSet.has(item.id)) {
      // Never downgrade an item that was concurrently confirmed (e.g. via Clarity Link)
      if (existing.tier === 'CONFIRMED' && item.tier !== 'CONFIRMED') {
        continue;
      }
      mergedMap.set(item.id, item);
    }
  }

  const mergedItems = Array.from(mergedMap.values());
  const confirmedIds = new Set(
    mergedItems.filter((i) => i.tier === 'CONFIRMED').map((i) => i.id)
  );

  const questionMap = new Map<string, ClarifyingQuestion>();
  for (const q of fresh.questions) {
    if (!confirmedIds.has(q.itemId)) {
      questionMap.set(q.itemId, q);
    }
  }
  for (const q of proposed.questions) {
    if (!confirmedIds.has(q.itemId) && !questionMap.has(q.itemId)) {
      questionMap.set(q.itemId, q);
    }
  }

  const mergedExclusions = Array.from(
    new Set([...(fresh.explicitExclusions ?? []), ...(proposed.explicitExclusions ?? [])])
  );
  const mergedVague = Array.from(
    new Set([...(fresh.vagueTerms ?? []), ...(proposed.vagueTerms ?? [])])
  );
  const mergedUnsettled = Array.from(
    new Set([...(fresh.unsettledDecisions ?? []), ...(proposed.unsettledDecisions ?? [])])
  );

  const scopeCheckMap = new Map((fresh.scopeChecks ?? []).map((sc) => [sc.checkedAt, sc]));
  for (const sc of proposed.scopeChecks ?? []) {
    if (!scopeCheckMap.has(sc.checkedAt)) scopeCheckMap.set(sc.checkedAt, sc);
  }

  const collisionMap = new Map((fresh.collisions ?? []).map((c) => [c.id, c]));
  for (const c of proposed.collisions ?? []) {
    if (!collisionMap.has(c.id)) collisionMap.set(c.id, c);
  }

  const projectType = proposed.projectType ?? fresh.projectType ?? 'GENERAL';
  const evalResult = evaluateRubricAndLint({
    items: mergedItems,
    acceptanceCriteria: fresh.acceptanceCriteria ?? [],
    existingCollisions: Array.from(collisionMap.values()),
    projectType
  });

  const mergedQuestions = selectOpenQuestionsForBrief(
    mergedItems,
    Array.from(questionMap.values())
  );

  return {
    ...fresh,
    ...proposed,
    projectType,
    items: mergedItems,
    questions: mergedQuestions,
    explicitExclusions: mergedExclusions,
    vagueTerms: mergedVague,
    unsettledDecisions: mergedUnsettled,
    scopeChecks: Array.from(scopeCheckMap.values()),
    changeOrders: fresh.changeOrders ?? proposed.changeOrders,
    formattedDocument: fresh.formattedDocument ?? proposed.formattedDocument,
    rubricCoverage: evalResult.rubricCoverage,
    collisions: evalResult.collisions,
    readinessBreakdown: evalResult.readinessBreakdown
  };
}

export interface ProjectSyncCursor {
  version: number;
  status: 'draft' | 'locked';
  updatedAt: string;
  latestMessageId: string | null;
  collaboratorCount: number;
  activeClarityCount: number;
}

export interface ProjectRecord {
  sessionId: string;
  userId?: string | null;
  collaboratorUserIds?: string[];
  collaboratorRoles?: Record<string, 'editor' | 'viewer'>;
  project: WorkspaceProject;
}

export interface ProjectRepository {
  listProjectsBySession(sessionId: string): Promise<ProjectSummary[]>;
  listProjectsByOwner(owner: OwnerInput): Promise<ProjectSummary[]>;
  migrateGuestProjectsToUser(sessionId: string, userId: string): Promise<number>;
  createProject(input: {
    sessionId: string;
    userId?: string | null;
    title?: string;
    outputLanguage?: ClarityLanguage;
    initialChatTitle?: string;
  }): Promise<WorkspaceProject>;
  getProject(projectId: string): Promise<ProjectRecord | null>;
  getProjectWithOwner(projectId: string): Promise<ProjectRecord | null>;
  createCollaboratorInvite?(
    projectId: string,
    owner: OwnerInput,
    ttlDays?: number,
    role?: 'editor' | 'viewer'
  ): Promise<{ token: string; url: string; expiresAt: string; role: 'editor' | 'viewer' }>;
  joinProjectByInviteToken?(token: string, userId: string): Promise<WorkspaceProject>;
  listProjectCollaborators?(
    projectId: string,
    owner: OwnerInput,
    resolveUser?: (userId: string) => Promise<{ name: string; email: string } | null>
  ): Promise<{ collaborators: ProjectCollaborator[]; canManage: boolean; isGuestProject: boolean }>;
  removeProjectCollaborator?(
    projectId: string,
    targetUserId: string,
    owner: OwnerInput
  ): Promise<void>;
  patchProject(
    projectId: string,
    sessionId: OwnerInput,
    patch: PatchProjectBody
  ): Promise<WorkspaceProject>;
  deleteProject(projectId: string, sessionId: OwnerInput): Promise<void>;
  createChat(
    projectId: string,
    sessionId: OwnerInput,
    title: string
  ): Promise<WorkspaceChat>;
  listChatMessages(
    projectId: string,
    chatId: string,
    sessionId: OwnerInput
  ): Promise<WorkspaceMessage[]>;
  appendMessagesAndUpdateBrief(
    sessionId: OwnerInput,
    input: AppendChatMessagesInput
  ): Promise<{
    project: WorkspaceProject;
    userMessage: WorkspaceMessage | null;
    assistantMessage: WorkspaceMessage | null;
    systemMessage: WorkspaceMessage | null;
  }>;
  lockProject(
    projectId: string,
    sessionId: OwnerInput,
    options?: LockBriefOptions
  ): Promise<WorkspaceProject>;
  listProjectVersions(projectId: string, owner: OwnerInput): Promise<BriefVersionSummary[]>;
  getProjectVersionSnapshot(
    projectId: string,
    version: number,
    owner: OwnerInput
  ): Promise<BriefVersionSnapshot>;
  rollbackProjectVersion(
    projectId: string,
    version: number,
    owner: OwnerInput
  ): Promise<WorkspaceProject>;
  publishProjectClarityLink(
    projectId: string,
    sessionId: OwnerInput,
    ttlDays: number,
    scopedPayload: ScopedClarityPayload,
    options?: { revokePreviousActive?: boolean; label?: string }
  ): Promise<ActiveClarityLinkSummary>;
  listClarityLinksByProject(
    projectId: string,
    owner: OwnerInput
  ): Promise<ClarityLinkHistoryItem[]>;
  revokeClarityLink(
    projectId: string,
    linkId: string,
    owner: OwnerInput
  ): Promise<ClarityLinkHistoryItem>;
  publishProjectChangeOrderLink(
    projectId: string,
    owner: OwnerInput,
    ttlDays: number,
    payload: ChangeOrderLinkPayload
  ): Promise<ActiveClarityLinkSummary>;
  hasClarityToken(token: string): Promise<boolean>;
  getClarityLink(token: string): Promise<ClarityGetResult>;
  submitClarityAnswers(
    token: string,
    answers: NormalizedClarityAnswer[],
    meta?: ClaritySubmitMeta
  ): Promise<ClaritySubmitResult>;
  getSyncCursor?(projectId: string): Promise<ProjectSyncCursor | null>;
  updateFormattedDocument?(
    projectId: string,
    buildFn: (project: WorkspaceProject) => Promise<FormattedDocument>
  ): Promise<void>;
}

function makeReceiptEntries(
  questions: ClarifyingQuestion[],
  answers: NormalizedClarityAnswer[],
  submittedAt: string
): ClarityReceiptEntry[] {
  const byQId = new Map(questions.map((q) => [q.id, q]));
  const byItemId = new Map(questions.map((q) => [q.itemId, q]));
  return answers.map((ans) => {
    const q =
      (ans.questionId ? byQId.get(ans.questionId) : undefined) ??
      (ans.itemId ? byItemId.get(ans.itemId) : undefined);
    return {
      questionId: q?.id ?? ans.questionId ?? ans.itemId ?? 'q_unknown',
      itemId: q?.itemId ?? ans.itemId ?? 'itm_unknown',
      question: q?.question ?? 'Client confirmation',
      value: ans.answer,
      answer: ans.answer,
      isCustom: ans.isCustom,
      englishGloss: ans.englishGloss ?? null,
      answeredAt: submittedAt
    };
  });
}

export function summarizeProject(project: WorkspaceProject): ProjectSummary {
  const items = project.briefData.items ?? [];
  const confirmedCount = items.filter((i) => i.tier === 'CONFIRMED').length;
  const openCount = items.filter((i) => i.tier !== 'CONFIRMED').length;
  const readinessScore = project.briefData.readinessBreakdown?.finalScore ?? 0;
  return {
    id: project.id,
    title: project.title,
    status: project.status,
    version: project.version,
    outputLanguage: project.outputLanguage,
    readinessScore,
    openCount,
    confirmedCount,
    itemCount: items.length,
    chats: project.chats,
    updatedAt: project.updatedAt,
    createdAt: project.createdAt
  };
}

function applyPatchToBriefData(
  prevPayload: AuditPayload,
  prevTitle: string,
  patch: PatchProjectBody,
  now: string,
  addProv: (entry: Omit<ProvenanceEntry, 'id' | 'createdAt'>) => void
): { nextPayload: AuditPayload; nextTitle: string } {
  const prevItemsMap = new Map(prevPayload.items.map((i) => [i.id, i]));
  const nextItems = (patch.items ?? prevPayload.items).map((nextItem) => {
    const prevItem = prevItemsMap.get(nextItem.id);
    if (
      !prevItem ||
      prevItem.value !== nextItem.value ||
      prevItem.tier !== nextItem.tier ||
      prevItem.confirmationState !== nextItem.confirmationState
    ) {
      const tag: SourceTag =
        nextItem.provenance?.source === 'Freelancer Draft' ||
        nextItem.provenance?.source === 'Change Order' ||
        nextItem.provenance?.source === 'Chat Reply Sync' ||
        nextItem.provenance?.source === 'Manual Waiver' ||
        nextItem.provenance?.source === 'Superseded via Clarity Link'
          ? nextItem.provenance.source
          : 'Manual Edit';
      addProv({
        itemId: nextItem.id,
        sourceTag: tag,
        previousValue: prevItem?.value ?? null,
        newValue: nextItem.value,
        englishGloss: null
      });
      return {
        ...nextItem,
        provenance: { source: tag, timestamp: now }
      };
    }
    return nextItem;
  });

  if (patch.title !== undefined && patch.title !== prevTitle) {
    addProv({
      itemId: 'title',
      sourceTag: 'Manual Edit',
      previousValue: prevTitle,
      newValue: patch.title,
      englishGloss: null
    });
  }

  const nextProjectType = patch.projectType ?? prevPayload.projectType ?? 'GENERAL';
  let nextQuestions = patch.questions ?? prevPayload.questions;
  let finalItems = nextItems;

  if (patch.projectType !== undefined && patch.projectType !== prevPayload.projectType) {
    addProv({
      itemId: 'projectType',
      sourceTag: 'Manual Edit',
      previousValue: prevPayload.projectType ?? 'GENERAL',
      newValue: patch.projectType,
      englishGloss: null
    });
    const ensured = ensureArchetypeMandatoryRequirements(
      nextProjectType,
      nextItems,
      nextQuestions,
      now
    );
    finalItems = ensured.items;
    nextQuestions = ensured.questions;
  }

  const mergedAcceptance = patch.acceptanceCriteria ?? prevPayload.acceptanceCriteria ?? [];
  const mergedCollisions = patch.collisions ?? prevPayload.collisions ?? [];
  const linted = evaluateRubricAndLint({
    items: finalItems,
    acceptanceCriteria: mergedAcceptance,
    existingCollisions: mergedCollisions,
    projectType: nextProjectType
  });

  for (const nextCol of linted.collisions) {
    const prevCol = (prevPayload.collisions ?? []).find((c) => c.id === nextCol.id);
    if (nextCol.status === 'waived' && prevCol?.status !== 'waived') {
      addProv({
        itemId: nextCol.clauseAId,
        sourceTag: 'Manual Waiver',
        previousValue: nextCol.title,
        newValue: nextCol.resolution ?? 'Waived by freelancer',
        englishGloss: null
      });
    }
  }

  return {
    nextTitle: patch.title ?? prevTitle,
    nextPayload: auditPayloadSchema.parse({
      ...prevPayload,
      projectType: nextProjectType,
      items: finalItems,
      checklist: patch.checklist ?? prevPayload.checklist,
      questions: nextQuestions,
      explicitExclusions: patch.explicitExclusions ?? prevPayload.explicitExclusions ?? [],
      acceptanceCriteria: mergedAcceptance,
      collisions: linted.collisions,
      rubricCoverage: linted.rubricCoverage,
      readinessBreakdown: linted.readinessBreakdown
    })
  };
}

function applyLockToBriefData(
  payload: AuditPayload,
  now: string,
  options: LockBriefOptions | undefined,
  addProv: (entry: Omit<ProvenanceEntry, 'id' | 'createdAt'>) => void
): AuditPayload {
  const collisions = payload.collisions ?? [];
  const openCritical = collisions.filter((c) => c.status === 'open' && c.severity === 'CRITICAL');
  if (openCritical.length > 0 && !options?.waiveCritical) {
    throw new AppError(
      409,
      'OPEN_CRITICAL_COLLISIONS',
      `${openCritical.length} open critical scope collision(s) must be resolved or explicitly waived before locking baseline.`,
      { openCollisions: openCritical }
    );
  }

  const updatedCollisions = collisions.map((c) => {
    if (c.status === 'open' && c.severity === 'CRITICAL' && options?.waiveCritical) {
      addProv({
        itemId: c.clauseAId,
        sourceTag: 'Manual Waiver',
        previousValue: c.title,
        newValue: options.waiverReason?.trim() || 'Waived critical collision at baseline lock',
        englishGloss: null
      });
      return {
        ...c,
        status: 'waived' as const,
        resolution: options.waiverReason?.trim() || 'Waived at baseline lock'
      };
    }
    return c;
  });

  const linted = evaluateRubricAndLint({
    items: payload.items,
    acceptanceCriteria: payload.acceptanceCriteria ?? [],
    existingCollisions: updatedCollisions,
    projectType: payload.projectType ?? 'GENERAL'
  });

  return auditPayloadSchema.parse({
    ...payload,
    collisions: linted.collisions,
    rubricCoverage: linted.rubricCoverage,
    readinessBreakdown: linted.readinessBreakdown,
    explicitExclusions: (payload.explicitExclusions ?? []).map((e) => ({ ...e, locked: true })),
    isLocked: true,
    lockedAt: now
  });
}

function applyClaritySubmissionToBriefData(
  payload: AuditPayload,
  questions: ClarifyingQuestion[],
  matched: Array<NormalizedClarityAnswer & { resolvedItemId: string }>,
  submittedAt: string,
  addProv: (entry: Omit<ProvenanceEntry, 'id' | 'createdAt'>) => void
): { nextPayload: AuditPayload; updatedItemCount: number } {
  const updatesByItemId = new Map(matched.map((m) => [m.resolvedItemId, m]));
  const resolvedItemIds = new Set(matched.map((m) => m.resolvedItemId));
  const matchedQuestionIds = new Set(matched.map((m) => m.questionId));
  let updatedItemCount = 0;

  const hasVisualOnlySelection = matched.some(
    (m) => !m.delegatedToFreelancer && /visual style\s*&\s*colors(?:\s*only)?/i.test(m.answer)
  );
  const filteredBaseItems = hasVisualOnlySelection
    ? payload.items.filter(
        (item) =>
          updatesByItemId.has(item.id) ||
          item.tier === 'CONFIRMED' ||
          !/^https?:\/\/|^[a-z0-9-]+\.(com|org|net|io|test)\b/i.test((item.verbatimQuote ?? '').trim())
      )
    : payload.items;

  const updatedItems = filteredBaseItems.map((item) => {
    const ans = updatesByItemId.get(item.id);
    if (!ans) return item;
    updatedItemCount += 1;
    const isDelegated = Boolean(ans.delegatedToFreelancer);
    const isVisualOnlyChoice = !isDelegated && /visual style\s*&\s*colors(?:\s*only)?/i.test(ans.answer);
    const resolvedValue = isDelegated
      ? "Delegated to freelancer's professional discretion"
      : isVisualOnlyChoice && item.translatedGloss
        ? `${ans.answer}: ${item.translatedGloss}`
        : ans.answer;
    const tag: SourceTag =
      item.value && item.value !== 'To be confirmed' && item.value !== resolvedValue
        ? 'Superseded via Clarity Link'
        : 'Clarity Link';
    addProv({
      itemId: item.id,
      sourceTag: tag,
      previousValue: item.value,
      newValue: resolvedValue,
      englishGloss: isDelegated ? '[Client Delegated]' : (ans.englishGloss ?? null)
    });
    return {
      ...item,
      tier: 'CONFIRMED' as const,
      confirmationState: isDelegated ? ('CLIENT_DELEGATED' as const) : ('CLIENT_CONFIRMED' as const),
      value: resolvedValue,
      translatedGloss: isDelegated
        ? '[Client Delegated]'
        : (ans.englishGloss ?? item.translatedGloss ?? null),
      provenance: { source: tag, timestamp: submittedAt }
    };
  });

  const delegatedItemIds = new Set(
    matched.filter((m) => Boolean(m.delegatedToFreelancer)).map((m) => m.resolvedItemId)
  );
  const { items: cascadedItems, supersededIds } = cascadeResolveOverlappingDimensionItems(
    updatedItems,
    resolvedItemIds,
    delegatedItemIds,
    submittedAt,
    (supersededItem, sourceItem) => {
      addProv({
        itemId: supersededItem.id,
        sourceTag: 'Superseded via Clarity Link',
        previousValue: supersededItem.value,
        newValue: sourceItem.value,
        englishGloss: `[Superseded by ${sourceItem.label}]`
      });
    }
  );
  for (const supId of supersededIds) {
    resolvedItemIds.add(supId);
  }

  const updatedByLabel = new Map(
    cascadedItems
      .filter((i) => updatesByItemId.has(i.id) || supersededIds.has(i.id))
      .map((i) => [i.label.toLowerCase(), i])
  );
  const updatedChecklist = payload.checklist.map((chk) => {
    if (chk.isConfirmed) return chk;
    const lower = chk.text.toLowerCase();
    for (const [lbl, item] of updatedByLabel) {
      if (lower.includes(lbl)) {
        return { ...chk, isConfirmed: true, text: `${item.label}: ${item.value}` };
      }
    }
    return chk;
  });

  const updatedQuestions = payload.questions.filter(
    (q) => !resolvedItemIds.has(q.itemId) && !matchedQuestionIds.has(q.id)
  );
  const updatedDecisions = payload.unsettledDecisions.filter((d) => {
    if (d.relatedItemId && resolvedItemIds.has(d.relatedItemId)) return false;
    const topicLower = d.topic.toLowerCase();
    if (hasVisualOnlySelection && /\b(design|visual|style|color|reference)\b/i.test(topicLower)) {
      return false;
    }
    for (const [lbl] of updatedByLabel) {
      if (topicLower.includes(lbl) || lbl.includes(topicLower)) return false;
    }
    return true;
  });

  const resolvedCollisionIds = new Set(
    questions.filter((q) => matchedQuestionIds.has(q.id) && q.collisionId).map((q) => q.collisionId!)
  );
  const updatedCollisions = (payload.collisions ?? []).map((col) =>
    resolvedCollisionIds.has(col.id) ||
    resolvedItemIds.has(col.clauseAId) ||
    (col.clauseBId !== null && col.clauseBId !== undefined && resolvedItemIds.has(col.clauseBId))
      ? { ...col, status: 'resolved' as const, resolution: 'Resolved via Clarity Link' }
      : col
  );

  const linted = evaluateRubricAndLint({
    items: cascadedItems,
    acceptanceCriteria: payload.acceptanceCriteria ?? [],
    existingCollisions: updatedCollisions,
    projectType: payload.projectType ?? 'GENERAL'
  });

  return {
    updatedItemCount,
    nextPayload: auditPayloadSchema.parse({
      ...payload,
      items: cascadedItems,
      checklist: updatedChecklist,
      questions: updatedQuestions,
      unsettledDecisions: updatedDecisions,
      collisions: linted.collisions,
      rubricCoverage: linted.rubricCoverage,
      readinessBreakdown: linted.readinessBreakdown,
      clarityDraft: payload.clarityDraft
        ? { ...payload.clarityDraft, status: 'submitted' }
        : payload.clarityDraft
    })
  };
}

interface StoredProjectRecord {
  id: string;
  sessionId: string;
  userId?: string | null;
  collaboratorUserIds?: string[];
  collaboratorRoles?: Record<string, 'editor' | 'viewer'>;
  title: string;
  status: 'draft' | 'locked';
  version: number;
  outputLanguage: ClarityLanguage;
  rawMessage: string;
  briefData: AuditPayload;
  lockedSnapshot: AuditPayload | null;
  createdAt: string;
  updatedAt: string;
}

interface StoredProjectClarityLink {
  token: string;
  projectId: string;
  linkType?: 'clarity' | 'change_order';
  changeOrderPayload?: ChangeOrderLinkPayload | null;
  changeOrderReceipt?: ChangeOrderRecord | null;
  status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED';
  scopedQuestions: ScopedClarityPayload;
  clientAnswers: StoredClientAnswersEnvelope | NormalizedClarityAnswer[] | null;
  expiresAt: string;
  submittedAt: string | null;
  revokedAt?: string | null;
  label?: string | null;
  createdAt: string;
}

interface StoredCollaboratorInvite {
  token: string;
  projectId: string;
  createdBy: string | null;
  role?: 'editor' | 'viewer';
  expiresAt: string;
}

interface ProjectDiskStore {
  projects: Record<string, StoredProjectRecord>;
  chats: Record<string, WorkspaceChat>;
  messages: Record<string, WorkspaceMessage[]>;
  links: Record<string, StoredProjectClarityLink>;
  provenance: Record<string, ProvenanceEntry[]>;
  versions?: Record<string, BriefVersionSnapshot[]>;
  collaborators?: Record<string, string[]>;
  invites?: Record<string, StoredCollaboratorInvite>;
  provCounter: number;
}

const DEFAULT_PROJECTS_STORE_PATH = process.env.VERCEL
  ? '/tmp/.briefready-projects-store.json'
  : path.resolve(process.cwd(), '.briefready-projects-store.json');

export class InMemoryProjectRepository implements ProjectRepository {
  protected store: ProjectDiskStore = {
    projects: {},
    chats: {},
    messages: {},
    links: {},
    provenance: {},
    versions: {},
    provCounter: 1
  };

  protected recordVersionSnapshot(record: StoredProjectRecord, summary: string | null = null): void {
    if (!this.store.versions) this.store.versions = {};
    const list = this.store.versions[record.id] ?? [];
    if (list.some((s) => s.version === record.version)) return;
    list.push({
      id: `ver_${crypto.randomBytes(6).toString('base64url')}`,
      projectId: record.id,
      version: record.version,
      summary,
      readinessScore: record.briefData.readinessBreakdown?.finalScore ?? 0,
      briefData: structuredClone(record.briefData),
      createdAt: record.updatedAt
    });
    this.store.versions[record.id] = list;
  }

  protected persist(): void {
    // No-op in memory
  }

  protected assemble(record: StoredProjectRecord): WorkspaceProject {
    const chats = Object.values(this.store.chats)
      .filter((c) => c.projectId === record.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const links = Object.values(this.store.links)
      .filter((l) => l.projectId === record.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const latestLink = links.find((l) => l.status === 'ACTIVE' || l.status === 'SUBMITTED') ?? null;

    let activeClarityLink: ActiveClarityLinkSummary | null = null;
    let clarityReceipt: ClarityReceiptEntry[] = [];

    if (latestLink) {
      activeClarityLink = {
        token: latestLink.token,
        url: buildClarityUrl(latestLink.token),
        status: latestLink.status,
        clarityStatus: latestLink.status === 'SUBMITTED' ? 'submitted' : 'published',
        reviewedByFreelancer: Boolean(latestLink.scopedQuestions.reviewedByFreelancer),
        expiresAt: latestLink.expiresAt,
        submittedAt: latestLink.submittedAt ?? null,
        questionCount: latestLink.scopedQuestions.questions.length
      };
      if (latestLink.status === 'SUBMITTED' && latestLink.clientAnswers) {
        const envAns = unwrapClientAnswersEnvelope(latestLink.clientAnswers);
        clarityReceipt = makeReceiptEntries(
          latestLink.scopedQuestions.questions,
          envAns.answers,
          latestLink.submittedAt ?? record.updatedAt
        );
      }
    }

    return {
      id: record.id,
      userId: record.userId ?? null,
      title: record.title,
      status: record.status,
      version: record.version,
      outputLanguage: record.outputLanguage,
      rawMessage: record.rawMessage,
      briefData: record.briefData,
      lockedSnapshot: record.lockedSnapshot,
      chats,
      provenanceLogs: [...(this.store.provenance[record.id] ?? [])],
      activeClarityLink,
      clarityReceipt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt
    };
  }

  public async listProjectsBySession(sessionId: string): Promise<ProjectSummary[]> {
    return this.listProjectsByOwner({ sessionId });
  }

  public async listProjectsByOwner(owner: OwnerInput): Promise<ProjectSummary[]> {
    const { userId } = normalizeOwner(owner);
    return Object.values(this.store.projects)
      .filter((p) => isOwnerMatch(p, owner))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((p) => {
        const summary = summarizeProject(this.assemble(p));
        const role: 'owner' | 'editor' | 'viewer' =
          !p.userId || (userId && p.userId === userId)
            ? 'owner'
            : (userId && p.collaboratorRoles?.[userId]) || 'editor';
        return { ...summary, role };
      });
  }

  public async migrateGuestProjectsToUser(sessionId: string, userId: string): Promise<number> {
    let migrated = 0;
    for (const proj of Object.values(this.store.projects)) {
      if (proj.sessionId === sessionId && !proj.userId) {
        proj.userId = userId;
        migrated += 1;
      }
    }
    if (migrated > 0) this.persist();
    return migrated;
  }

  public async createProject(input: {
    sessionId: string;
    userId?: string | null;
    title?: string;
    outputLanguage?: ClarityLanguage;
    initialChatTitle?: string;
  }): Promise<WorkspaceProject> {
    const now = new Date().toISOString();
    const projectId = `prj_${crypto.randomBytes(6).toString('base64url')}`;
    const chatId = `cht_${crypto.randomBytes(6).toString('base64url')}`;
    const record: StoredProjectRecord = {
      id: projectId,
      sessionId: input.sessionId,
      userId: input.userId ?? null,
      title: input.title ?? 'Untitled Scope Brief',
      status: 'draft',
      version: 1,
      outputLanguage: input.outputLanguage ?? 'en',
      rawMessage: '',
      briefData: createEmptyBriefData(),
      lockedSnapshot: null,
      createdAt: now,
      updatedAt: now
    };
    const chat: WorkspaceChat = {
      id: chatId,
      projectId,
      title: input.initialChatTitle ?? 'Initial Request',
      createdAt: now,
      updatedAt: now
    };
    this.store.projects[projectId] = record;
    this.store.chats[chatId] = chat;
    this.store.messages[chatId] = [];
    this.store.provenance[projectId] = [];
    this.recordVersionSnapshot(record, 'Project created');
    this.persist();
    return this.assemble(record);
  }

  public async getProject(projectId: string): Promise<ProjectRecord | null> {
    return this.getProjectWithOwner(projectId);
  }

  public async getProjectWithOwner(projectId: string): Promise<ProjectRecord | null> {
    const record = this.store.projects[projectId];
    if (!record) return null;
    return {
      sessionId: record.sessionId,
      userId: record.userId ?? null,
      collaboratorUserIds: record.collaboratorUserIds ?? [],
      collaboratorRoles: record.collaboratorRoles ?? {},
      project: this.assemble(record)
    };
  }

  public async createCollaboratorInvite(
    projectId: string,
    owner: OwnerInput,
    ttlDays = 7,
    role: 'editor' | 'viewer' = 'editor'
  ): Promise<{ token: string; url: string; expiresAt: string; role: 'editor' | 'viewer' }> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!isOwnerMatch(existing, owner)) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }
    const token = crypto.randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000).toISOString();
    const { userId } = normalizeOwner(owner);
    this.store.invites = this.store.invites ?? {};
    this.store.invites[token] = {
      token,
      projectId,
      createdBy: userId,
      role,
      expiresAt
    };
    this.persist();
    return {
      token,
      url: `${env.PUBLIC_APP_URL.replace(/\/$/, '')}/workspace/join/${token}`,
      expiresAt,
      role
    };
  }

  public async joinProjectByInviteToken(token: string, userId: string): Promise<WorkspaceProject> {
    const invite = this.store.invites?.[token];
    if (!invite) {
      throw new AppError(404, 'INVITE_NOT_FOUND', 'Collaborator invite link was not found.');
    }
    if (Date.now() >= new Date(invite.expiresAt).getTime()) {
      throw new AppError(410, 'INVITE_EXPIRED', 'This collaborator invite link has expired.');
    }
    const project = this.store.projects[invite.projectId];
    if (!project) {
      throw new AppError(404, 'PROJECT_NOT_FOUND', 'Target project no longer exists.');
    }
    const inviteRole: 'editor' | 'viewer' = invite.role === 'viewer' ? 'viewer' : 'editor';
    project.collaboratorUserIds = project.collaboratorUserIds ?? [];
    project.collaboratorRoles = project.collaboratorRoles ?? {};
    if (project.userId !== userId) {
      const isNew = !project.collaboratorUserIds.includes(userId);
      if (isNew) project.collaboratorUserIds.push(userId);
      const prevRole = project.collaboratorRoles[userId];
      project.collaboratorRoles[userId] = inviteRole;
      if (isNew || prevRole !== inviteRole) {
        this.persist();
        projectSseHub.emitProjectUpdated({
          event: 'collaborators_updated',
          projectId: project.id,
          version: project.version,
          updatedAt: new Date().toISOString()
        });
      }
    }
    return this.assemble(project);
  }

  public async listProjectCollaborators(
    projectId: string,
    owner: OwnerInput,
    resolveUser?: (userId: string) => Promise<{ name: string; email: string } | null>
  ): Promise<{ collaborators: ProjectCollaborator[]; canManage: boolean; isGuestProject: boolean }> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!isOwnerMatch(existing, owner)) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }
    if (!existing.userId) {
      return { collaborators: [], canManage: false, isGuestProject: true };
    }

    const { userId: callerUserId } = normalizeOwner(owner);
    const canManage = Boolean(callerUserId && existing.userId === callerUserId);

    const collaborators: ProjectCollaborator[] = [];
    const ownerInfo = resolveUser ? await resolveUser(existing.userId) : null;
    collaborators.push({
      userId: existing.userId,
      name: ownerInfo?.name ?? 'Project Owner',
      email: ownerInfo?.email ?? '',
      role: 'owner',
      joinedAt: existing.createdAt
    });

    for (const collabId of existing.collaboratorUserIds ?? []) {
      if (collabId === existing.userId) continue;
      const info = resolveUser ? await resolveUser(collabId) : null;
      const collabRole: 'editor' | 'viewer' = existing.collaboratorRoles?.[collabId] === 'viewer' ? 'viewer' : 'editor';
      collaborators.push({
        userId: collabId,
        name: info?.name ?? 'Collaborator',
        email: info?.email ?? '',
        role: collabRole,
        joinedAt: existing.updatedAt
      });
    }

    return { collaborators, canManage, isGuestProject: false };
  }

  public async removeProjectCollaborator(
    projectId: string,
    targetUserId: string,
    owner: OwnerInput
  ): Promise<void> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    const { userId: callerUserId } = normalizeOwner(owner);
    if (!callerUserId || existing.userId !== callerUserId) {
      throw new AppError(403, 'FORBIDDEN_OWNER_ONLY', 'Only the project owner can remove collaborators.');
    }
    if (targetUserId === existing.userId) {
      throw new AppError(400, 'CANNOT_REMOVE_OWNER', 'The project owner cannot remove themselves.');
    }
    existing.collaboratorUserIds = (existing.collaboratorUserIds ?? []).filter(
      (id) => id !== targetUserId
    );
    if (existing.collaboratorRoles) {
      delete existing.collaboratorRoles[targetUserId];
    }
    this.persist();
    projectSseHub.emitProjectUpdated({
      event: 'collaborators_updated',
      projectId,
      version: existing.version,
      updatedAt: new Date().toISOString()
    });
  }

  public async patchProject(
    projectId: string,
    sessionId: OwnerInput,
    patch: PatchProjectBody
  ): Promise<WorkspaceProject> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    assertOwnerAccess(existing, sessionId);
    if (existing.status === 'locked' || existing.briefData.isLocked) {
      throw new AppError(
        409,
        'BASELINE_LOCKED',
        'This project baseline is locked. Mid-project changes must go through Scope Creep Guard.'
      );
    }
    if (patch.expectedVersion !== undefined && patch.expectedVersion !== existing.version) {
      throw new AppError(
        409,
        'VERSION_CONFLICT',
        'Brief was updated elsewhere (e.g., Clarity Link client submission). Reloading latest version.',
        { latestProject: this.assemble(existing) }
      );
    }

    const now = new Date().toISOString();
    const logs = this.store.provenance[projectId] ?? [];
    const { nextPayload, nextTitle } = applyPatchToBriefData(
      existing.briefData,
      existing.title,
      patch,
      now,
      (entry) => {
        logs.push({ ...entry, id: this.store.provCounter++, createdAt: now });
      }
    );

    existing.title = nextTitle;
    existing.outputLanguage = patch.outputLanguage ?? existing.outputLanguage;
    existing.briefData = nextPayload;
    existing.version += 1;
    existing.updatedAt = now;
    this.store.provenance[projectId] = logs;
    this.recordVersionSnapshot(existing, 'Inline brief edit');
    this.persist();
    return this.assemble(existing);
  }

  public async deleteProject(projectId: string, sessionId: OwnerInput): Promise<void> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    assertOwnerAccess(existing, sessionId);
    delete this.store.projects[projectId];
    delete this.store.provenance[projectId];
    if (this.store.versions) delete this.store.versions[projectId];
    for (const [cid, chat] of Object.entries(this.store.chats)) {
      if (chat.projectId === projectId) {
        delete this.store.chats[cid];
        delete this.store.messages[cid];
      }
    }
    for (const [token, link] of Object.entries(this.store.links)) {
      if (link.projectId === projectId) delete this.store.links[token];
    }
    this.persist();
  }

  public async createChat(
    projectId: string,
    sessionId: OwnerInput,
    title: string
  ): Promise<WorkspaceChat> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    assertOwnerAccess(existing, sessionId);
    const now = new Date().toISOString();
    const chat: WorkspaceChat = {
      id: `cht_${crypto.randomBytes(6).toString('base64url')}`,
      projectId,
      title,
      createdAt: now,
      updatedAt: now
    };
    this.store.chats[chat.id] = chat;
    this.store.messages[chat.id] = [];
    existing.updatedAt = now;
    this.persist();
    return chat;
  }

  public async listChatMessages(
    projectId: string,
    chatId: string,
    sessionId: OwnerInput
  ): Promise<WorkspaceMessage[]> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    assertOwnerAccess(existing, sessionId);
    const chat = this.store.chats[chatId];
    if (!chat || chat.projectId !== projectId) {
      throw new AppError(404, 'CHAT_NOT_FOUND', `Chat '${chatId}' not found in project '${projectId}'.`);
    }
    return [...(this.store.messages[chatId] ?? [])];
  }

  public async appendMessagesAndUpdateBrief(
    sessionId: OwnerInput,
    input: AppendChatMessagesInput
  ) {
    const existing = this.store.projects[input.projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${input.projectId}' not found.`);
    assertOwnerAccess(existing, sessionId);
    if (
      (input.expectedMode === 'initial_audit' || input.expectedMode === 'draft_patch') &&
      existing.status === 'locked'
    ) {
      throw new AppError(
        409,
        'BASELINE_LOCKED',
        'Baseline was locked while this request was being processed.'
      );
    }
    const chat = this.store.chats[input.chatId];
    if (!chat || chat.projectId !== input.projectId) {
      throw new AppError(404, 'CHAT_NOT_FOUND', `Chat '${input.chatId}' not found.`);
    }

    const now = new Date().toISOString();
    const list = this.store.messages[input.chatId] ?? [];
    const pushMsg = (
      m?: Omit<WorkspaceMessage, 'id' | 'chatId' | 'createdAt'> & { id?: string; createdAt?: string }
    ): WorkspaceMessage | null => {
      if (!m) return null;
      const created: WorkspaceMessage = {
        id: m.id ?? `msg_${crypto.randomBytes(6).toString('base64url')}`,
        chatId: input.chatId,
        role: m.role,
        content: m.content,
        sourceType: m.sourceType,
        artifactMeta: m.artifactMeta ?? null,
        senderUserId: m.senderUserId ?? null,
        senderName: m.senderName ?? null,
        createdAt: m.createdAt ?? new Date().toISOString()
      };
      list.push(created);
      return created;
    };

    const userMessage = pushMsg(input.userMessage);
    const assistantMessage = pushMsg(input.assistantMessage);
    const systemMessage = pushMsg(input.systemMessage);
    this.store.messages[input.chatId] = list;
    chat.updatedAt = now;

    if (input.nextTitle) existing.title = input.nextTitle;
    if (input.nextRawMessage !== undefined) existing.rawMessage = input.nextRawMessage;
    if (input.nextOutputLanguage) existing.outputLanguage = input.nextOutputLanguage;
    if (input.nextBriefData) {
      existing.briefData =
        input.baseVersion !== undefined && existing.version !== input.baseVersion
          ? mergeConcurrentBriefData(existing.briefData, input.nextBriefData, input.changedIds ?? [])
          : input.nextBriefData;
    }
    if (input.incrementVersion) existing.version += 1;
    if (input.newProvenance && input.newProvenance.length > 0) {
      const logs = this.store.provenance[input.projectId] ?? [];
      for (const p of input.newProvenance) {
        logs.push({ ...p, id: this.store.provCounter++, createdAt: now });
      }
      this.store.provenance[input.projectId] = logs;
    }
    existing.updatedAt = now;
    if (input.incrementVersion || input.nextBriefData) {
      this.recordVersionSnapshot(
        existing,
        input.assistantMessage?.content.slice(0, 120) ?? 'Chat brief update'
      );
    }
    this.persist();

    return {
      project: this.assemble(existing),
      userMessage,
      assistantMessage,
      systemMessage
    };
  }

  public async lockProject(
    projectId: string,
    sessionId: OwnerInput,
    options?: LockBriefOptions
  ): Promise<WorkspaceProject> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    assertOwnerAccess(existing, sessionId);

    const now = new Date().toISOString();
    const logs = this.store.provenance[projectId] ?? [];
    const nextPayload = applyLockToBriefData(existing.briefData, now, options, (entry) => {
      logs.push({ ...entry, id: this.store.provCounter++, createdAt: now });
    });

    existing.briefData = nextPayload;
    existing.lockedSnapshot = structuredClone(nextPayload);
    existing.status = 'locked';
    existing.version += 1;
    existing.updatedAt = now;
    this.store.provenance[projectId] = logs;

    for (const link of Object.values(this.store.links)) {
      if (link.projectId === projectId && link.status === 'ACTIVE') {
        link.status = 'REVOKED';
        link.revokedAt = now;
      }
    }

    const latestChat = Object.values(this.store.chats)
      .filter((c) => c.projectId === projectId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (latestChat) {
      const msgList = this.store.messages[latestChat.id] ?? [];
      msgList.push({
        id: `msg_${crypto.randomBytes(6).toString('base64url')}`,
        chatId: latestChat.id,
        role: 'system',
        content: `Baseline locked at v${existing.version}. Any new requests sent in chat will automatically run Scope Creep Guard against this baseline.`,
        sourceType: 'instruction',
        artifactMeta: { version: existing.version, mode: 'system' },
        createdAt: now
      });
      this.store.messages[latestChat.id] = msgList;
    }

    this.recordVersionSnapshot(existing, 'Baseline locked');
    this.persist();
    return this.assemble(existing);
  }

  public async listProjectVersions(
    projectId: string,
    owner: OwnerInput
  ): Promise<BriefVersionSummary[]> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!isOwnerMatch(existing, owner)) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }
    const list = this.store.versions?.[projectId] ?? [];
    if (list.length === 0) {
      this.recordVersionSnapshot(existing, 'Initial snapshot');
    }
    return [...(this.store.versions?.[projectId] ?? [])]
      .sort((a, b) => b.version - a.version)
      .map(({ briefData: _bd, ...summary }) => summary);
  }

  public async getProjectVersionSnapshot(
    projectId: string,
    version: number,
    owner: OwnerInput
  ): Promise<BriefVersionSnapshot> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!isOwnerMatch(existing, owner)) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }
    const snap = (this.store.versions?.[projectId] ?? []).find((v) => v.version === version);
    if (!snap) {
      throw new AppError(404, 'VERSION_NOT_FOUND', `Version v${version} not found for project '${projectId}'.`);
    }
    return structuredClone(snap);
  }

  public async rollbackProjectVersion(
    projectId: string,
    version: number,
    owner: OwnerInput
  ): Promise<WorkspaceProject> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!isOwnerMatch(existing, owner)) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }
    if (existing.status === 'locked' || existing.briefData.isLocked) {
      throw new AppError(
        409,
        'BASELINE_LOCKED',
        'Cannot rollback a locked baseline. Create a Change Order instead.'
      );
    }
    const snap = (this.store.versions?.[projectId] ?? []).find((v) => v.version === version);
    if (!snap) {
      throw new AppError(404, 'VERSION_NOT_FOUND', `Version v${version} not found for project '${projectId}'.`);
    }

    const now = new Date().toISOString();
    const restoredData = auditPayloadSchema.parse(structuredClone(snap.briefData));
    existing.briefData = restoredData;
    existing.version += 1;
    existing.updatedAt = now;

    const logs = this.store.provenance[projectId] ?? [];
    logs.push({
      id: this.store.provCounter++,
      itemId: 'brief_rollback',
      sourceTag: 'Manual Edit',
      previousValue: `v${existing.version - 1}`,
      newValue: `Rolled back to snapshot v${version}`,
      englishGloss: null,
      createdAt: now
    });
    this.store.provenance[projectId] = logs;
    this.recordVersionSnapshot(existing, `Rolled back to v${version}`);
    this.persist();

    projectSseHub.emitProjectUpdated({
      event: 'version_rolled_back',
      projectId,
      version: existing.version,
      updatedAt: now
    });

    return this.assemble(existing);
  }

  public async publishProjectClarityLink(
    projectId: string,
    sessionId: OwnerInput,
    ttlDays: number,
    scopedPayload: ScopedClarityPayload,
    options?: { revokePreviousActive?: boolean; label?: string }
  ): Promise<ActiveClarityLinkSummary> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    assertOwnerAccess(existing, sessionId);

    const now = new Date().toISOString();
    if (options?.revokePreviousActive) {
      for (const link of Object.values(this.store.links)) {
        if (link.projectId === projectId && (link.linkType ?? 'clarity') === 'clarity' && link.status === 'ACTIVE') {
          link.status = 'REVOKED';
          link.revokedAt = now;
        }
      }
    }

    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000).toISOString();
    this.store.links[token] = {
      token,
      projectId,
      linkType: 'clarity',
      status: 'ACTIVE',
      scopedQuestions: structuredClone(scopedPayload),
      clientAnswers: null,
      expiresAt,
      submittedAt: null,
      revokedAt: null,
      label: options?.label ?? null,
      createdAt: now
    };
    this.persist();

    return {
      token,
      url: buildClarityUrl(token),
      status: 'ACTIVE',
      clarityStatus: 'published',
      reviewedByFreelancer: Boolean(scopedPayload.reviewedByFreelancer),
      expiresAt,
      submittedAt: null,
      questionCount: scopedPayload.questions.length
    };
  }

  private toHistoryItem(link: StoredProjectClarityLink, roundNumber: number): ClarityLinkHistoryItem {
    const effectiveStatus: ClarityLinkHistoryItem['status'] =
      link.status === 'ACTIVE' && Date.now() >= new Date(link.expiresAt).getTime()
        ? 'EXPIRED'
        : link.status;
    const envAns = link.clientAnswers ? unwrapClientAnswersEnvelope(link.clientAnswers) : null;
    const qs = link.scopedQuestions?.questions ?? [];
    return {
      id: link.token,
      token: link.token,
      roundNumber,
      label: link.label ?? null,
      status: effectiveStatus,
      url: buildClarityUrl(link.token),
      questionCount: qs.length,
      questionLabels: qs.slice(0, 4).map((q) => q.question),
      createdAt: link.createdAt,
      expiresAt: link.expiresAt,
      submittedAt: link.submittedAt,
      revokedAt: link.revokedAt ?? null,
      signerName: envAns?.signerName ?? null,
      signerRole: envAns?.signerRole ?? null
    };
  }

  public async listClarityLinksByProject(
    projectId: string,
    owner: OwnerInput
  ): Promise<ClarityLinkHistoryItem[]> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!isOwnerMatch(existing, owner)) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }
    const chronological = Object.values(this.store.links)
      .filter((l) => l.projectId === projectId && (l.linkType ?? 'clarity') === 'clarity')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    return chronological
      .map((link, idx) => this.toHistoryItem(link, idx + 1))
      .reverse();
  }

  public async revokeClarityLink(
    projectId: string,
    linkId: string,
    owner: OwnerInput
  ): Promise<ClarityLinkHistoryItem> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!isOwnerMatch(existing, owner)) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }
    const link = this.store.links[linkId];
    if (!link || link.projectId !== projectId) {
      throw new AppError(404, 'CLARITY_LINK_NOT_FOUND', 'Clarity Link was not found.');
    }
    if (link.status === 'SUBMITTED') {
      throw new AppError(
        409,
        'LINK_ALREADY_SUBMITTED',
        'Cannot revoke a Clarity Link that has already been submitted.'
      );
    }
    if (link.status === 'ACTIVE') {
      link.status = 'REVOKED';
      link.revokedAt = new Date().toISOString();
      this.persist();
    }
    const chronological = Object.values(this.store.links)
      .filter((l) => l.projectId === projectId && (l.linkType ?? 'clarity') === 'clarity')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const roundNumber = Math.max(1, chronological.findIndex((l) => l.token === link.token) + 1);
    return this.toHistoryItem(link, roundNumber);
  }

  public async publishProjectChangeOrderLink(
    projectId: string,
    owner: OwnerInput,
    ttlDays: number,
    payload: ChangeOrderLinkPayload
  ): Promise<ActiveClarityLinkSummary> {
    const existing = this.store.projects[projectId];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!isOwnerMatch(existing, owner)) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }

    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000).toISOString();
    this.store.links[token] = {
      token,
      projectId,
      linkType: 'change_order',
      changeOrderPayload: structuredClone(payload),
      status: 'ACTIVE',
      scopedQuestions: {
        questions: [],
        translations: { en: [], ta: [], hi: [] },
        reviewedByFreelancer: true
      },
      clientAnswers: null,
      expiresAt,
      submittedAt: null,
      createdAt: new Date().toISOString()
    };
    this.persist();

    return {
      token,
      url: buildClarityUrl(token),
      status: 'ACTIVE',
      clarityStatus: 'published',
      reviewedByFreelancer: true,
      expiresAt,
      submittedAt: null,
      questionCount: 0
    };
  }

  public async hasClarityToken(token: string): Promise<boolean> {
    return Boolean(this.store.links[token]);
  }

  public async getClarityLink(token: string): Promise<ClarityGetResult> {
    const link = this.store.links[token];
    if (!link) throw new AppError(404, 'CLARITY_LINK_NOT_FOUND', 'Clarity Link was not found.');
    const project = this.store.projects[link.projectId];
    if (!project) throw new AppError(404, 'CLARITY_LINK_NOT_FOUND', 'Parent project not found.');
    if (link.status === 'REVOKED') {
      throw new AppError(410, 'CLARITY_LINK_REVOKED', 'This Clarity Link has been revoked.');
    }
    if (
      link.status === 'EXPIRED' ||
      (link.status === 'ACTIVE' && Date.now() >= new Date(link.expiresAt).getTime())
    ) {
      link.status = 'EXPIRED';
      this.persist();
      throw new AppError(
        410,
        'CLARITY_LINK_EXPIRED',
        `This Clarity Link expired after ${env.CLARITY_LINK_TTL_DAYS} days.`
      );
    }

    const { questions, translations, reviewedByFreelancer } = {
      ...link.scopedQuestions,
      reviewedByFreelancer: Boolean(link.scopedQuestions.reviewedByFreelancer)
    };

    const linkType = link.linkType ?? 'clarity';
    const changeOrderPayload = link.changeOrderPayload ?? null;

    if (link.status === 'SUBMITTED') {
      const submittedAt = link.submittedAt ?? new Date().toISOString();
      const envAns = unwrapClientAnswersEnvelope(link.clientAnswers);
      return {
        token: link.token,
        briefId: link.projectId,
        linkType,
        status: 'SUBMITTED',
        briefTitle: project.title,
        outputLanguage: project.outputLanguage,
        reviewedByFreelancer,
        expiresAt: link.expiresAt,
        submittedAt,
        signerName: envAns.signerName ?? null,
        signerRole: envAns.signerRole ?? null,
        acknowledgedAt: envAns.acknowledgedAt ?? null,
        questions,
        translations,
        receipt: makeReceiptEntries(questions, envAns.answers, submittedAt),
        changeOrderPayload
      };
    }

    return {
      token: link.token,
      briefId: link.projectId,
      linkType,
      status: 'ACTIVE',
      briefTitle: project.title,
      outputLanguage: project.outputLanguage,
      reviewedByFreelancer,
      expiresAt: link.expiresAt,
      submittedAt: null,
      signerName: null,
      signerRole: null,
      acknowledgedAt: null,
      questions,
      translations: translations as ClarityTranslationsMap,
      receipt: null,
      changeOrderPayload
    };
  }

  public async submitClarityAnswers(
    token: string,
    answers: NormalizedClarityAnswer[],
    meta?: ClaritySubmitMeta
  ): Promise<ClaritySubmitResult> {
    const link = this.store.links[token];
    if (!link) throw new AppError(404, 'CLARITY_LINK_NOT_FOUND', 'Clarity Link was not found.');
    if (link.status === 'REVOKED') {
      throw new AppError(410, 'CLARITY_LINK_REVOKED', 'This Clarity Link has been revoked.');
    }
    if (link.status === 'SUBMITTED') {
      throw new AppError(409, 'LINK_ALREADY_SUBMITTED', 'This Clarity Link has already been submitted.');
    }
    if (new Date(link.expiresAt).getTime() <= Date.now()) {
      link.status = 'EXPIRED';
      this.persist();
      throw new AppError(410, 'CLARITY_EXPIRED', 'This Clarity Link has expired.');
    }
    const project = this.store.projects[link.projectId];
    if (!project) throw new AppError(404, 'PROJECT_NOT_FOUND', 'Parent project no longer exists.');

    // Claim link atomically before running side effects
    link.status = 'SUBMITTED';
    const linkType = link.linkType ?? 'clarity';
    const submittedAt = new Date().toISOString();
    const logs = this.store.provenance[project.id] ?? [];

    if (linkType === 'change_order' && link.changeOrderPayload) {
      const decision = meta?.decision ?? 'approved';
      const existingCos = project.briefData.changeOrders ?? [];
      const coId = `CO-${existingCos.length + 1}`;
      const coRecord = {
        id: coId,
        code: coId,
        title: link.changeOrderPayload.title,
        scopeItems: [...link.changeOrderPayload.scopeItems],
        costDelta: link.changeOrderPayload.costDelta,
        timelineDelta: link.changeOrderPayload.timelineDelta,
        decision,
        signerName: meta?.signerName ?? 'Client',
        signerRole: meta?.signerRole ?? 'Client',
        signedAt: submittedAt,
        scopeCheckId: link.changeOrderPayload.scopeCheckId ?? null
      };

      project.briefData = {
        ...project.briefData,
        changeOrders: [...existingCos, coRecord]
      };
      if (project.lockedSnapshot) {
        const lockedCos = project.lockedSnapshot.changeOrders ?? [];
        project.lockedSnapshot = {
          ...project.lockedSnapshot,
          changeOrders: [...lockedCos, coRecord]
        };
      }
      project.version += 1;
      project.updatedAt = submittedAt;

      logs.push({
        id: this.store.provCounter++,
        itemId: coId,
        sourceTag: 'Change Order',
        previousValue: null,
        newValue: `${coId} (${decision}): ${coRecord.title} [${coRecord.costDelta} / ${coRecord.timelineDelta}]`,
        englishGloss: null,
        createdAt: submittedAt
      });
      this.store.provenance[project.id] = logs;

      link.status = 'SUBMITTED';
      link.clientAnswers = {
        answers: [],
        signerName: meta?.signerName ?? null,
        signerRole: meta?.signerRole ?? null,
        acknowledgedAt: meta?.acknowledgedAt ?? submittedAt
      };
      link.submittedAt = submittedAt;

      const latestChat = Object.values(this.store.chats)
        .filter((c) => c.projectId === project.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      if (latestChat) {
        const signerLabel = meta?.signerName
          ? `${meta.signerName}${meta.signerRole ? ` (${meta.signerRole})` : ''}`
          : 'Client';
        const msgs = this.store.messages[latestChat.id] ?? [];
        msgs.push({
          id: `msg_${crypto.randomBytes(6).toString('base64url')}`,
          chatId: latestChat.id,
          role: 'system',
          content: `${signerLabel} ${decision === 'approved' ? 'approved' : 'deferred'} Change Order ${coId} ("${coRecord.title}") — Brief updated to v${project.version}.`,
          sourceType: 'clarity_sync',
          artifactMeta: {
            version: project.version,
            mode: 'clarity_sync',
            changedIds: [coId],
            signerName: meta?.signerName ?? null,
            signerRole: meta?.signerRole ?? null
          },
          createdAt: submittedAt
        });
        this.store.messages[latestChat.id] = msgs;
      }

      this.recordVersionSnapshot(project, `Change Order ${coId} (${decision})`);
      this.persist();
      projectSseHub.emitProjectUpdated({
        event: 'change_order_submitted',
        projectId: project.id,
        version: project.version,
        updatedAt: submittedAt
      });

      return {
        status: 'SUBMITTED',
        briefId: project.id,
        linkType: 'change_order',
        submittedAt,
        updatedItemCount: coRecord.scopeItems.length,
        signerName: meta?.signerName ?? null,
        signerRole: meta?.signerRole ?? null,
        acknowledgedAt: meta?.acknowledgedAt ?? submittedAt,
        receipt: [],
        changeOrder: coRecord
      };
    }

    const { questions } = link.scopedQuestions;
    const byQId = new Map(questions.map((q) => [q.id, q]));
    const byItemId = new Map(questions.map((q) => [q.itemId, q]));
    const matched: Array<NormalizedClarityAnswer & { resolvedItemId: string }> = [];
    for (const ans of answers) {
      const q = ans.questionId
        ? byQId.get(ans.questionId)
        : ans.itemId
          ? byItemId.get(ans.itemId)
          : undefined;
      if (q) matched.push({ ...ans, questionId: q.id, itemId: q.itemId, resolvedItemId: q.itemId });
    }
    if (matched.length === 0) {
      link.status = 'ACTIVE';
      throw new AppError(400, 'INVALID_CLARITY_ANSWERS', 'No matching questions found.');
    }

    const { nextPayload, updatedItemCount } = applyClaritySubmissionToBriefData(
      project.briefData,
      questions,
      matched,
      submittedAt,
      (entry) => {
        logs.push({ ...entry, id: this.store.provCounter++, createdAt: submittedAt });
      }
    );

    project.briefData = nextPayload;
    project.version += 1;
    project.updatedAt = submittedAt;
    this.store.provenance[project.id] = logs;
    link.status = 'SUBMITTED';
    link.clientAnswers = {
      answers: matched,
      signerName: meta?.signerName ?? null,
      signerRole: meta?.signerRole ?? null,
      acknowledgedAt: meta?.acknowledgedAt ?? submittedAt
    };
    link.submittedAt = submittedAt;

    const latestChat = Object.values(this.store.chats)
      .filter((c) => c.projectId === project.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (latestChat) {
      const signerLabel = meta?.signerName
        ? `${meta.signerName}${meta.signerRole ? ` (${meta.signerRole})` : ''}`
        : 'Client';
      const msgs = this.store.messages[latestChat.id] ?? [];
      msgs.push({
        id: `msg_${crypto.randomBytes(6).toString('base64url')}`,
        chatId: latestChat.id,
        role: 'system',
        content: `${signerLabel} confirmed ${updatedItemCount} item${updatedItemCount === 1 ? '' : 's'} via Clarity Link — Live Brief updated to v${project.version}.`,
        sourceType: 'clarity_sync',
        artifactMeta: {
          version: project.version,
          mode: 'clarity_sync',
          changedIds: matched.map((m) => m.resolvedItemId),
          signerName: meta?.signerName ?? null,
          signerRole: meta?.signerRole ?? null
        },
        createdAt: submittedAt
      });
      this.store.messages[latestChat.id] = msgs;
    }

    this.recordVersionSnapshot(project, 'Clarity Link submitted');
    this.persist();
    projectSseHub.emitProjectUpdated({
      event: 'clarity_submitted',
      projectId: project.id,
      version: project.version,
      updatedAt: submittedAt
    });

    return {
      status: 'SUBMITTED',
      briefId: project.id,
      linkType: 'clarity',
      submittedAt,
      updatedItemCount,
      signerName: meta?.signerName ?? null,
      signerRole: meta?.signerRole ?? null,
      acknowledgedAt: meta?.acknowledgedAt ?? submittedAt,
      receipt: makeReceiptEntries(questions, matched, submittedAt)
    };
  }

  public async updateFormattedDocument(
    projectId: string,
    buildFn: (project: WorkspaceProject) => Promise<FormattedDocument>
  ): Promise<void> {
    const project = this.store.projects[projectId];
    if (!project) return;
    const workspaceProject: WorkspaceProject = {
      ...project,
      chats: Object.values(this.store.chats).filter((c) => c.projectId === project.id),
      provenanceLogs: this.store.provenance[project.id] ?? [],
      activeClarityLink: null,
      clarityReceipt: []
    };
    const formatted = await buildFn(workspaceProject);
    project.briefData = {
      ...project.briefData,
      formattedDocument: formatted
    };
    this.persist();
  }

  public async getSyncCursor(projectId: string): Promise<ProjectSyncCursor | null> {
    const project = this.store.projects[projectId];
    if (!project) return null;

    const chatIds = Object.values(this.store.chats)
      .filter((c) => c.projectId === projectId)
      .map((c) => c.id);
    let latestMessage: WorkspaceMessage | null = null;
    for (const cid of chatIds) {
      for (const m of this.store.messages[cid] ?? []) {
        if (!latestMessage || m.createdAt > latestMessage.createdAt) {
          latestMessage = m;
        }
      }
    }

    const collabs = this.store.collaborators?.[projectId] ?? [];
    const collaboratorCount = collabs.length + (project.userId ? 1 : 0);
    const nowMs = Date.now();
    const activeClarityCount = Object.values(this.store.links).filter(
      (l) =>
        l.projectId === projectId &&
        l.status === 'ACTIVE' &&
        !l.revokedAt &&
        new Date(l.expiresAt).getTime() > nowMs
    ).length;

    return {
      version: project.version,
      status: project.status,
      updatedAt: project.updatedAt,
      latestMessageId: latestMessage?.id ?? null,
      collaboratorCount,
      activeClarityCount
    };
  }
}

export class FileProjectRepository extends InMemoryProjectRepository {
  private readonly storePath: string;

  constructor(storePath: string = DEFAULT_PROJECTS_STORE_PATH) {
    super();
    this.storePath = storePath;
    this.store = this.load();
  }

  private load(): ProjectDiskStore {
    try {
      if (fs.existsSync(this.storePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.storePath, 'utf8')) as Partial<ProjectDiskStore>;
        return {
          projects: parsed.projects ?? {},
          chats: parsed.chats ?? {},
          messages: parsed.messages ?? {},
          links: parsed.links ?? {},
          provenance: parsed.provenance ?? {},
          versions: parsed.versions ?? {},
          collaborators: parsed.collaborators ?? {},
          invites: parsed.invites ?? {},
          provCounter: parsed.provCounter ?? 1
        };
      }
    } catch {
      // ignore corrupted store and start fresh
    }
    return {
      projects: {},
      chats: {},
      messages: {},
      links: {},
      provenance: {},
      versions: {},
      collaborators: {},
      invites: {},
      provCounter: 1
    };
  }

  protected override persist(): void {
    const dir = path.dirname(this.storePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.storePath, JSON.stringify(this.store, null, 2), 'utf8');
  }
}

interface PgProjectRow {
  id: string;
  session_id: string;
  user_id?: string | null;
  title: string;
  status: 'draft' | 'locked';
  version: number;
  output_language: ClarityLanguage;
  raw_message: string;
  brief_data: AuditPayload;
  locked_snapshot: AuditPayload | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface PgChatRow {
  id: string;
  project_id: string;
  title: string;
  created_at: Date | string;
  updated_at: Date | string;
}

interface PgMessageRow {
  id: string;
  chat_id: string;
  role: WorkspaceMessage['role'];
  content: string;
  source_type: WorkspaceMessage['sourceType'];
  artifact_meta: WorkspaceMessage['artifactMeta'];
  sender_user_id?: string | null;
  sender_name?: string | null;
  created_at: Date | string;
}

function toIsoString(d: Date | string): string {
  return d instanceof Date ? d.toISOString() : new Date(d).toISOString();
}

const WORKSPACE_SCHEMA_BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS projects (
  id              TEXT PRIMARY KEY,
  session_id      TEXT NOT NULL,
  title           TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'locked')),
  version         INTEGER NOT NULL DEFAULT 1,
  output_language TEXT NOT NULL DEFAULT 'en' CHECK (output_language IN ('en', 'ta', 'hi')),
  raw_message     TEXT NOT NULL DEFAULT '',
  brief_data      JSONB NOT NULL,
  locked_snapshot JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_projects_session_id ON projects(session_id);

CREATE TABLE IF NOT EXISTS chats (
  id          TEXT PRIMARY KEY,
  project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_chats_project_id ON chats(project_id);

CREATE TABLE IF NOT EXISTS messages (
  id            TEXT PRIMARY KEY,
  chat_id       TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  role          TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content       TEXT NOT NULL,
  source_type   TEXT NOT NULL DEFAULT 'paste' CHECK (source_type IN ('paste', 'dictate', 'ocr', 'instruction', 'clarity_sync')),
  artifact_meta JSONB,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_messages_chat_id ON messages(chat_id);

CREATE TABLE IF NOT EXISTS clarity_links (
  token            TEXT PRIMARY KEY,
  brief_id         TEXT,
  project_id       TEXT REFERENCES projects(id) ON DELETE CASCADE,
  status           TEXT NOT NULL DEFAULT 'ACTIVE',
  scoped_questions JSONB NOT NULL,
  client_answers   JSONB,
  expires_at       TIMESTAMPTZ NOT NULL,
  submitted_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS provenance_logs (
  id             BIGSERIAL PRIMARY KEY,
  brief_id       TEXT,
  project_id     TEXT REFERENCES projects(id) ON DELETE CASCADE,
  item_id        TEXT NOT NULL,
  source_tag     TEXT NOT NULL,
  previous_value TEXT,
  new_value      TEXT NOT NULL,
  english_gloss  TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE clarity_links ALTER COLUMN brief_id DROP NOT NULL;
ALTER TABLE clarity_links ADD COLUMN IF NOT EXISTS project_id TEXT REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_clarity_links_project_id ON clarity_links(project_id);

ALTER TABLE provenance_logs ALTER COLUMN brief_id DROP NOT NULL;
ALTER TABLE provenance_logs ADD COLUMN IF NOT EXISTS project_id TEXT REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_provenance_project_id ON provenance_logs(project_id);

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE projects ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);

CREATE TABLE IF NOT EXISTS brief_versions (
  id         TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version    INTEGER NOT NULL,
  brief_data JSONB NOT NULL,
  summary    TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, version)
);
CREATE INDEX IF NOT EXISTS idx_brief_versions_project_id ON brief_versions(project_id, version DESC);

ALTER TABLE clarity_links ADD COLUMN IF NOT EXISTS link_type TEXT NOT NULL DEFAULT 'clarity' CHECK (link_type IN ('clarity', 'change_order'));
ALTER TABLE clarity_links ADD COLUMN IF NOT EXISTS change_order_payload JSONB;

CREATE TABLE IF NOT EXISTS project_collaborators (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('owner', 'editor')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_project_collaborators_user ON project_collaborators(user_id);

CREATE TABLE IF NOT EXISTS project_invites (
  token      TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_project_invites_project ON project_invites(project_id);
`;

export class PostgresProjectRepository implements ProjectRepository {
  private schemaReadyPromise: Promise<void> | null = null;

  private ensureSchema(): Promise<void> {
    if (!this.schemaReadyPromise) {
      const pool = getPool();
      this.schemaReadyPromise = pool
        .query<{
          invites_tbl: string | null;
          cache_tbl: string | null;
          sessions_tbl: string | null;
          has_revoked_at: boolean;
          has_invite_role: boolean;
        }>(
          `SELECT
            to_regclass('public.project_invites') AS invites_tbl,
            to_regclass('public.url_reference_cache') AS cache_tbl,
            to_regclass('public.auth_sessions') AS sessions_tbl,
            EXISTS (
              SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'clarity_links' AND column_name = 'revoked_at'
            ) AS has_revoked_at,
            EXISTS (
              SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'project_invites' AND column_name = 'role'
            ) AS has_invite_role`
        )
        .then(async (res) => {
          const row = res.rows[0];
          if (
            row?.invites_tbl &&
            row?.cache_tbl &&
            row?.sessions_tbl &&
            row?.has_revoked_at &&
            row?.has_invite_role
          ) {
            return;
          }
          try {
            if (!row?.invites_tbl) {
              await pool.query(WORKSPACE_SCHEMA_BOOTSTRAP_SQL);
            }
            await pool.query(`
              ALTER TABLE clarity_links ADD COLUMN IF NOT EXISTS label TEXT;
              ALTER TABLE clarity_links ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;
              ALTER TABLE messages ADD COLUMN IF NOT EXISTS sender_user_id TEXT REFERENCES users(id) ON DELETE SET NULL;
              ALTER TABLE messages ADD COLUMN IF NOT EXISTS sender_name TEXT;
              ALTER TABLE provenance_logs DROP CONSTRAINT IF EXISTS provenance_logs_source_tag_check;
              ALTER TABLE provenance_logs ADD CONSTRAINT provenance_logs_source_tag_check
                CHECK (source_tag IN (
                  'Original Request',
                  'Clarity Link',
                  'Manual Edit',
                  'Freelancer Draft',
                  'Change Order',
                  'Manual Waiver',
                  'Superseded via Clarity Link',
                  'Chat Reply Sync',
                  'References Mentioned'
                ));
              CREATE TABLE IF NOT EXISTS rate_limit_buckets (
                bucket_key   TEXT PRIMARY KEY,
                window_start TIMESTAMPTZ NOT NULL,
                hit_count    INTEGER NOT NULL
              );
              CREATE TABLE IF NOT EXISTS idempotency_keys (
                idempotency_key TEXT NOT NULL,
                scope           TEXT NOT NULL,
                request_hash    TEXT NOT NULL,
                status          TEXT NOT NULL CHECK (status IN ('IN_PROGRESS', 'COMPLETED')),
                response_code   INTEGER,
                response_body   JSONB,
                created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                expires_at      TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
                PRIMARY KEY (idempotency_key, scope)
              );
              CREATE TABLE IF NOT EXISTS change_orders (
                id              TEXT PRIMARY KEY,
                project_id      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                co_number       INTEGER NOT NULL,
                code            TEXT NOT NULL,
                title           TEXT NOT NULL,
                scope_items     JSONB NOT NULL DEFAULT '[]'::jsonb,
                cost_delta      TEXT NOT NULL DEFAULT '',
                timeline_delta  TEXT NOT NULL DEFAULT '',
                decision        TEXT NOT NULL DEFAULT 'approved' CHECK (decision IN ('approved', 'deferred')),
                signer_name     TEXT NOT NULL DEFAULT 'Client',
                signer_role     TEXT NOT NULL DEFAULT 'Client',
                signed_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                scope_check_id  TEXT,
                UNIQUE (project_id, co_number)
              );
              CREATE TABLE IF NOT EXISTS url_reference_cache (
                url_hash   TEXT PRIMARY KEY,
                payload    JSONB NOT NULL,
                expires_at TIMESTAMPTZ NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
              );
              CREATE INDEX IF NOT EXISTS idx_url_reference_cache_expires_at
                ON url_reference_cache (expires_at);
              ALTER TABLE project_collaborators
                DROP CONSTRAINT IF EXISTS project_collaborators_role_check;
              ALTER TABLE project_collaborators
                ADD CONSTRAINT project_collaborators_role_check
                CHECK (role IN ('owner', 'editor', 'viewer'));
              ALTER TABLE project_invites
                ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'editor';
              ALTER TABLE project_invites
                DROP CONSTRAINT IF EXISTS project_invites_role_check;
              ALTER TABLE project_invites
                ADD CONSTRAINT project_invites_role_check
                CHECK (role IN ('editor', 'viewer'));
            `);
          } catch (ddlErr) {
            if ((ddlErr as { code?: string })?.code === '42501') {
              console.warn(
                '[PostgresProjectRepository] Skipping runtime DDL (role is not table owner); assuming migrations are applied.'
              );
              return;
            }
            throw ddlErr;
          }
        })
        .catch((err) => {
          this.schemaReadyPromise = null;
          throw err;
        });
    }
    return this.schemaReadyPromise;
  }

  private async assertPgOwnerOrCollaborator(
    client: { query: <T>(text: string, params?: unknown[]) => Promise<{ rows: T[] }> },
    projectId: string,
    projectSessionId: string,
    projectUserId: string | null | undefined,
    owner: OwnerInput
  ): Promise<void> {
    const { sessionId, userId } = normalizeOwner(owner);
    if (projectUserId) {
      if (!userId) {
        throw new AppError(401, 'AUTH_REQUIRED', 'Please sign in to access this shared workspace.');
      }
      if (projectUserId === userId) return;
      const collab = await client.query<{ user_id: string }>(
        'SELECT user_id FROM project_collaborators WHERE project_id = $1 AND user_id = $2 LIMIT 1',
        [projectId, userId]
      );
      if (collab.rows.length > 0) return;
      throw new AppError(
        403,
        'FORBIDDEN_COLLABORATOR',
        'You do not have collaborator access to this workspace.'
      );
    }
    if (!sessionId || projectSessionId !== sessionId) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }
  }

  private async isPgOwnerOrCollaborator(
    client: { query: <T>(text: string, params?: unknown[]) => Promise<{ rows: T[] }> },
    projectId: string,
    projectSessionId: string,
    projectUserId: string | null | undefined,
    owner: OwnerInput
  ): Promise<boolean> {
    if (isOwnerMatch({ sessionId: projectSessionId, userId: projectUserId }, owner)) return true;
    const { userId } = normalizeOwner(owner);
    if (!userId) return false;
    const collab = await client.query<{ user_id: string }>(
      'SELECT user_id FROM project_collaborators WHERE project_id = $1 AND user_id = $2 LIMIT 1',
      [projectId, userId]
    );
    return collab.rows.length > 0;
  }

  private async recordPgVersionSnapshot(
    client: { query: (text: string, params?: unknown[]) => Promise<unknown> },
    projectId: string,
    version: number,
    briefData: AuditPayload,
    summary: string
  ): Promise<void> {
    const id = `ver_${crypto.randomBytes(6).toString('base64url')}`;
    await client.query(
      `INSERT INTO brief_versions (id, project_id, version, brief_data, summary)
       VALUES ($1, $2, $3, $4::jsonb, $5)
       ON CONFLICT (project_id, version) DO UPDATE SET brief_data = EXCLUDED.brief_data, summary = EXCLUDED.summary`,
      [id, projectId, version, JSON.stringify(briefData), summary]
    );
  }

  private async assembleProject(row: PgProjectRow): Promise<WorkspaceProject> {
    const pool = getPool();
    const [chatsRes, provRes, linkRes] = await Promise.all([
      pool.query<PgChatRow>(
        'SELECT * FROM chats WHERE project_id = $1 ORDER BY created_at ASC',
        [row.id]
      ),
      pool.query<{
        id: string | number;
        item_id: string;
        source_tag: SourceTag;
        previous_value: string | null;
        new_value: string;
        english_gloss: string | null;
        created_at: Date | string;
      }>(
        'SELECT id, item_id, source_tag, previous_value, new_value, english_gloss, created_at FROM provenance_logs WHERE project_id = $1 ORDER BY id ASC',
        [row.id]
      ),
      pool.query<{
        token: string;
        status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED';
        scoped_questions: ScopedClarityPayload;
        client_answers: StoredClientAnswersEnvelope | NormalizedClarityAnswer[] | null;
        expires_at: Date | string;
        submitted_at: Date | string | null;
      }>(
        `SELECT token, status, scoped_questions, client_answers, expires_at, submitted_at
         FROM clarity_links
         WHERE project_id = $1 AND status IN ('ACTIVE', 'SUBMITTED')
         ORDER BY created_at DESC LIMIT 1`,
        [row.id]
      )
    ]);

    const briefData = auditPayloadSchema.parse(row.brief_data);
    const lockedSnapshot = row.locked_snapshot ? auditPayloadSchema.parse(row.locked_snapshot) : null;

    let activeClarityLink: ActiveClarityLinkSummary | null = null;
    let clarityReceipt: ClarityReceiptEntry[] = [];
    const link = linkRes.rows[0];
    if (link) {
      activeClarityLink = {
        token: link.token,
        url: buildClarityUrl(link.token),
        status: link.status,
        clarityStatus: link.status === 'SUBMITTED' ? 'submitted' : 'published',
        reviewedByFreelancer: Boolean(link.scoped_questions.reviewedByFreelancer),
        expiresAt: toIsoString(link.expires_at),
        submittedAt: link.submitted_at ? toIsoString(link.submitted_at) : null,
        questionCount: link.scoped_questions.questions.length
      };
      if (link.status === 'SUBMITTED' && link.client_answers) {
        const envAns = unwrapClientAnswersEnvelope(link.client_answers);
        clarityReceipt = makeReceiptEntries(
          link.scoped_questions.questions,
          envAns.answers,
          link.submitted_at ? toIsoString(link.submitted_at) : toIsoString(row.updated_at)
        );
      }
    }

    return {
      id: row.id,
      userId: row.user_id ?? null,
      title: row.title,
      status: row.status,
      version: row.version,
      outputLanguage: clarityLanguageSchema.parse(row.output_language),
      rawMessage: row.raw_message,
      briefData,
      lockedSnapshot,
      chats: chatsRes.rows.map((c) => ({
        id: c.id,
        projectId: c.project_id,
        title: c.title,
        createdAt: toIsoString(c.created_at),
        updatedAt: toIsoString(c.updated_at)
      })),
      provenanceLogs: provRes.rows.map((p) => ({
        id: Number(p.id),
        itemId: p.item_id,
        sourceTag: p.source_tag,
        previousValue: p.previous_value,
        newValue: p.new_value,
        englishGloss: p.english_gloss,
        createdAt: toIsoString(p.created_at)
      })),
      activeClarityLink,
      clarityReceipt,
      createdAt: toIsoString(row.created_at),
      updatedAt: toIsoString(row.updated_at)
    };
  }

  public async listProjectsBySession(sessionId: string): Promise<ProjectSummary[]> {
    return this.listProjectsByOwner({ sessionId });
  }

  public async listProjectsByOwner(owner: OwnerInput): Promise<ProjectSummary[]> {
    await this.ensureSchema();
    const { sessionId, userId } = normalizeOwner(owner);
    const pool = getPool();
    const res = userId
      ? await pool.query<PgProjectRow>(
          `SELECT DISTINCT p.*
           FROM projects p
           LEFT JOIN project_collaborators pc ON pc.project_id = p.id
           WHERE p.user_id = $1 OR pc.user_id = $1
           ORDER BY p.updated_at DESC`,
          [userId]
        )
      : await pool.query<PgProjectRow>(
          'SELECT * FROM projects WHERE session_id = $1 AND user_id IS NULL ORDER BY updated_at DESC',
          [sessionId]
        );
    const assembled = await Promise.all(res.rows.map((r) => this.assembleProject(r)));
    const roleMap = new Map<string, 'owner' | 'editor' | 'viewer'>();
    if (userId && res.rows.length > 0) {
      const collabRows = await pool.query<{ project_id: string; role: 'owner' | 'editor' | 'viewer' }>(
        `SELECT project_id, role FROM project_collaborators WHERE user_id = $1`,
        [userId]
      );
      for (const cr of collabRows.rows) {
        roleMap.set(cr.project_id, cr.role);
      }
    }
    return assembled.map((proj, idx) => {
      const row = res.rows[idx]!;
      const role: 'owner' | 'editor' | 'viewer' =
        !row.user_id || (userId && row.user_id === userId)
          ? 'owner'
          : (roleMap.get(row.id) ?? 'editor');
      return { ...summarizeProject(proj), role };
    });
  }

  public async migrateGuestProjectsToUser(sessionId: string, userId: string): Promise<number> {
    await this.ensureSchema();
    const pool = getPool();
    const res = await pool.query<{ id: string }>(
      'UPDATE projects SET user_id = $1 WHERE session_id = $2 AND user_id IS NULL RETURNING id',
      [userId, sessionId]
    );
    return res.rowCount ?? res.rows.length;
  }

  public async createProject(input: {
    sessionId: string;
    userId?: string | null;
    title?: string;
    outputLanguage?: ClarityLanguage;
    initialChatTitle?: string;
  }): Promise<WorkspaceProject> {
    await this.ensureSchema();
    const projectId = `prj_${crypto.randomBytes(6).toString('base64url')}`;
    const chatId = `cht_${crypto.randomBytes(6).toString('base64url')}`;
    const briefData = createEmptyBriefData();

    const row = await withTransaction(async (client) => {
      const res = await client.query<PgProjectRow>(
        `INSERT INTO projects (id, session_id, user_id, title, status, version, output_language, raw_message, brief_data)
         VALUES ($1, $2, $3, $4, 'draft', 1, $5, '', $6::jsonb) RETURNING *`,
        [
          projectId,
          input.sessionId,
          input.userId ?? null,
          input.title ?? 'Untitled Scope Brief',
          input.outputLanguage ?? 'en',
          JSON.stringify(briefData)
        ]
      );
      await client.query(
        'INSERT INTO chats (id, project_id, title) VALUES ($1, $2, $3)',
        [chatId, projectId, input.initialChatTitle ?? 'Initial Request']
      );
      await this.recordPgVersionSnapshot(client, projectId, 1, briefData, 'Initial workspace brief');
      return res.rows[0]!;
    });

    return this.assembleProject(row);
  }

  public async getProject(projectId: string): Promise<ProjectRecord | null> {
    return this.getProjectWithOwner(projectId);
  }

  public async getProjectWithOwner(projectId: string): Promise<ProjectRecord | null> {
    await this.ensureSchema();
    const pool = getPool();
    const res = await pool.query<PgProjectRow>('SELECT * FROM projects WHERE id = $1', [projectId]);
    const row = res.rows[0];
    if (!row) return null;
    const collabRes = await pool.query<{ user_id: string; role: 'owner' | 'editor' | 'viewer' }>(
      'SELECT user_id, role FROM project_collaborators WHERE project_id = $1',
      [projectId]
    );
    const collaboratorRoles: Record<string, 'editor' | 'viewer'> = {};
    for (const c of collabRes.rows) {
      if (c.role === 'editor' || c.role === 'viewer') {
        collaboratorRoles[c.user_id] = c.role;
      }
    }
    return {
      sessionId: row.session_id,
      userId: row.user_id ?? null,
      collaboratorUserIds: collabRes.rows.map((c) => c.user_id),
      collaboratorRoles,
      project: await this.assembleProject(row)
    };
  }

  public async createCollaboratorInvite(
    projectId: string,
    owner: OwnerInput,
    ttlDays = 7,
    role: 'editor' | 'viewer' = 'editor'
  ): Promise<{ token: string; url: string; expiresAt: string; role: 'editor' | 'viewer' }> {
    await this.ensureSchema();
    const pool = getPool();
    const pRes = await pool.query<{ session_id: string; user_id: string | null }>(
      'SELECT session_id, user_id FROM projects WHERE id = $1',
      [projectId]
    );
    const existing = pRes.rows[0];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!(await this.isPgOwnerOrCollaborator(pool, projectId, existing.session_id, existing.user_id, owner))) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }
    const token = crypto.randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
    const { userId } = normalizeOwner(owner);
    await pool.query(
      'INSERT INTO project_invites (token, project_id, created_by, role, expires_at) VALUES ($1, $2, $3, $4, $5)',
      [token, projectId, userId, role, expiresAt.toISOString()]
    );
    return {
      token,
      url: `${env.PUBLIC_APP_URL.replace(/\/$/, '')}/workspace/join/${token}`,
      expiresAt: expiresAt.toISOString(),
      role
    };
  }

  public async joinProjectByInviteToken(token: string, userId: string): Promise<WorkspaceProject> {
    await this.ensureSchema();
    const pool = getPool();
    const invRes = await pool.query<{ project_id: string; role: string | null; expires_at: Date | string }>(
      'SELECT project_id, role, expires_at FROM project_invites WHERE token = $1',
      [token]
    );
    const invite = invRes.rows[0];
    if (!invite) {
      throw new AppError(404, 'INVITE_NOT_FOUND', 'Collaborator invite link was not found.');
    }
    if (Date.now() >= new Date(invite.expires_at).getTime()) {
      throw new AppError(410, 'INVITE_EXPIRED', 'This collaborator invite link has expired.');
    }
    const pRes = await pool.query<PgProjectRow>('SELECT * FROM projects WHERE id = $1', [invite.project_id]);
    const row = pRes.rows[0];
    if (!row) {
      throw new AppError(404, 'PROJECT_NOT_FOUND', 'Target project no longer exists.');
    }
    const inviteRole: 'editor' | 'viewer' = invite.role === 'viewer' ? 'viewer' : 'editor';
    if (row.user_id !== userId) {
      const ins = await pool.query(
        `INSERT INTO project_collaborators (project_id, user_id, role)
         VALUES ($1, $2, $3)
         ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role
         RETURNING user_id`,
        [invite.project_id, userId, inviteRole]
      );
      if ((ins.rowCount ?? ins.rows.length) > 0) {
        projectSseHub.emitProjectUpdated({
          event: 'collaborators_updated',
          projectId: invite.project_id,
          version: row.version,
          updatedAt: new Date().toISOString()
        });
      }
    }
    return this.assembleProject(row);
  }

  public async listProjectCollaborators(
    projectId: string,
    owner: OwnerInput
  ): Promise<{ collaborators: ProjectCollaborator[]; canManage: boolean; isGuestProject: boolean }> {
    await this.ensureSchema();
    const pool = getPool();
    const pRes = await pool.query<{
      session_id: string;
      user_id: string | null;
      created_at: Date | string;
    }>('SELECT session_id, user_id, created_at FROM projects WHERE id = $1', [projectId]);
    const proj = pRes.rows[0];
    if (!proj) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!(await this.isPgOwnerOrCollaborator(pool, projectId, proj.session_id, proj.user_id, owner))) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }
    if (!proj.user_id) {
      return { collaborators: [], canManage: false, isGuestProject: true };
    }

    const { userId: callerUserId } = normalizeOwner(owner);
    const canManage = Boolean(callerUserId && proj.user_id === callerUserId);

    const [ownerRes, collabRes] = await Promise.all([
      pool.query<{ id: string; name: string; email: string }>(
        'SELECT id, name, email FROM users WHERE id = $1 LIMIT 1',
        [proj.user_id]
      ),
      pool.query<{
        user_id: string;
        name: string;
        email: string;
        role: 'owner' | 'editor' | 'viewer';
        created_at: Date | string;
      }>(
        `SELECT pc.user_id, u.name, u.email, pc.role, pc.created_at
         FROM project_collaborators pc
         JOIN users u ON u.id = pc.user_id
         WHERE pc.project_id = $1 AND pc.user_id <> $2
         ORDER BY pc.created_at ASC`,
        [projectId, proj.user_id]
      )
    ]);

    const ownerRow = ownerRes.rows[0];
    const collaborators: ProjectCollaborator[] = [
      {
        userId: proj.user_id,
        name: ownerRow?.name ?? 'Project Owner',
        email: ownerRow?.email ?? '',
        role: 'owner',
        joinedAt: toIsoString(proj.created_at)
      },
      ...collabRes.rows.map((r) => ({
        userId: r.user_id,
        name: r.name,
        email: r.email,
        role: (r.role === 'owner' ? 'owner' : r.role === 'viewer' ? 'viewer' : 'editor') as
          | 'owner'
          | 'editor'
          | 'viewer',
        joinedAt: toIsoString(r.created_at)
      }))
    ];

    return { collaborators, canManage, isGuestProject: false };
  }

  public async removeProjectCollaborator(
    projectId: string,
    targetUserId: string,
    owner: OwnerInput
  ): Promise<void> {
    await this.ensureSchema();
    const pool = getPool();
    const pRes = await pool.query<{ user_id: string | null; version: number }>(
      'SELECT user_id, version FROM projects WHERE id = $1',
      [projectId]
    );
    const proj = pRes.rows[0];
    if (!proj) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    const { userId: callerUserId } = normalizeOwner(owner);
    if (!callerUserId || proj.user_id !== callerUserId) {
      throw new AppError(403, 'FORBIDDEN_OWNER_ONLY', 'Only the project owner can remove collaborators.');
    }
    if (targetUserId === proj.user_id) {
      throw new AppError(400, 'CANNOT_REMOVE_OWNER', 'The project owner cannot remove themselves.');
    }
    await pool.query(
      'DELETE FROM project_collaborators WHERE project_id = $1 AND user_id = $2',
      [projectId, targetUserId]
    );
    projectSseHub.emitProjectUpdated({
      event: 'collaborators_updated',
      projectId,
      version: proj.version,
      updatedAt: new Date().toISOString()
    });
  }

  public async patchProject(
    projectId: string,
    sessionId: OwnerInput,
    patch: PatchProjectBody
  ): Promise<WorkspaceProject> {
    const updatedRow = await withTransaction(async (client) => {
      const res = await client.query<PgProjectRow>(
        'SELECT * FROM projects WHERE id = $1 FOR UPDATE',
        [projectId]
      );
      const existing = res.rows[0];
      if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      await this.assertPgOwnerOrCollaborator(client, projectId, existing.session_id, existing.user_id, sessionId);
      if (existing.status === 'locked') {
        throw new AppError(409, 'BASELINE_LOCKED', 'Baseline is locked.');
      }
      if (patch.expectedVersion !== undefined && patch.expectedVersion !== existing.version) {
        throw new AppError(409, 'VERSION_CONFLICT', 'Brief version conflict.', {
          latestProject: await this.assembleProject(existing)
        });
      }

      const now = new Date().toISOString();
      const pendingProv: Array<Omit<ProvenanceEntry, 'id' | 'createdAt'>> = [];
      const { nextPayload, nextTitle } = applyPatchToBriefData(
        auditPayloadSchema.parse(existing.brief_data),
        existing.title,
        patch,
        now,
        (entry) => pendingProv.push(entry)
      );

      for (const p of pendingProv) {
        await client.query(
          `INSERT INTO provenance_logs (project_id, item_id, source_tag, previous_value, new_value, english_gloss)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [projectId, p.itemId, p.sourceTag, p.previousValue, p.newValue, p.englishGloss]
        );
      }

      const upd = await client.query<PgProjectRow>(
        `UPDATE projects
         SET title = $2, output_language = $3, brief_data = $4::jsonb, version = version + 1, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [
          projectId,
          nextTitle,
          patch.outputLanguage ?? existing.output_language,
          JSON.stringify(nextPayload)
        ]
      );
      const updated = upd.rows[0]!;
      await this.recordPgVersionSnapshot(client, projectId, updated.version, nextPayload, 'Manual brief edit');
      return updated;
    });

    return this.assembleProject(updatedRow);
  }

  public async deleteProject(projectId: string, sessionId: OwnerInput): Promise<void> {
    await withTransaction(async (client) => {
      const res = await client.query<{ session_id: string; user_id: string | null }>(
        'SELECT session_id, user_id FROM projects WHERE id = $1 FOR UPDATE',
        [projectId]
      );
      const row = res.rows[0];
      if (!row) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      if (!isOwnerMatch({ sessionId: row.session_id, userId: row.user_id }, sessionId)) {
        throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
      }
      await client.query('DELETE FROM projects WHERE id = $1', [projectId]);
    });
  }

  public async createChat(projectId: string, sessionId: OwnerInput, title: string): Promise<WorkspaceChat> {
    const pool = getPool();
    const res = await pool.query<{ session_id: string; user_id: string | null }>(
      'SELECT session_id, user_id FROM projects WHERE id = $1',
      [projectId]
    );
    const row = res.rows[0];
    if (!row) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!isOwnerMatch({ sessionId: row.session_id, userId: row.user_id }, sessionId)) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }
    const chatId = `cht_${crypto.randomBytes(6).toString('base64url')}`;
    const inserted = await pool.query<PgChatRow>(
      'INSERT INTO chats (id, project_id, title) VALUES ($1, $2, $3) RETURNING *',
      [chatId, projectId, title]
    );
    await pool.query('UPDATE projects SET updated_at = NOW() WHERE id = $1', [projectId]);
    const c = inserted.rows[0]!;
    return {
      id: c.id,
      projectId: c.project_id,
      title: c.title,
      createdAt: toIsoString(c.created_at),
      updatedAt: toIsoString(c.updated_at)
    };
  }

  public async listChatMessages(
    projectId: string,
    chatId: string,
    sessionId: OwnerInput
  ): Promise<WorkspaceMessage[]> {
    const pool = getPool();
    const pRes = await pool.query<{ session_id: string; user_id: string | null }>(
      'SELECT session_id, user_id FROM projects WHERE id = $1',
      [projectId]
    );
    const row = pRes.rows[0];
    if (!row) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!isOwnerMatch({ sessionId: row.session_id, userId: row.user_id }, sessionId)) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }
    const msgs = await pool.query<PgMessageRow>(
      'SELECT m.* FROM messages m JOIN chats c ON c.id = m.chat_id WHERE m.chat_id = $1 AND c.project_id = $2 ORDER BY m.created_at ASC',
      [chatId, projectId]
    );
    return msgs.rows.map((m) => ({
      id: m.id,
      chatId: m.chat_id,
      role: m.role,
      content: m.content,
      sourceType: m.source_type,
      artifactMeta: m.artifact_meta ?? null,
      senderUserId: m.sender_user_id ?? null,
      senderName: m.sender_name ?? null,
      createdAt: toIsoString(m.created_at)
    }));
  }

  public async appendMessagesAndUpdateBrief(sessionId: OwnerInput, input: AppendChatMessagesInput) {
    let uMsg: WorkspaceMessage | null = null;
    let aMsg: WorkspaceMessage | null = null;
    let sMsg: WorkspaceMessage | null = null;

    const updatedRow = await withTransaction(async (client) => {
      const pRes = await client.query<PgProjectRow>('SELECT * FROM projects WHERE id = $1 FOR UPDATE', [
        input.projectId
      ]);
      const existing = pRes.rows[0];
      if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${input.projectId}' not found.`);
      if (!isOwnerMatch({ sessionId: existing.session_id, userId: existing.user_id }, sessionId)) {
        throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
      }
      if (
        (input.expectedMode === 'initial_audit' || input.expectedMode === 'draft_patch') &&
        existing.status === 'locked'
      ) {
        throw new AppError(
          409,
          'BASELINE_LOCKED',
          'Baseline was locked while this request was being processed.'
        );
      }

      const insertMsg = async (
        m?: AppendChatMessagesInput['userMessage']
      ): Promise<WorkspaceMessage | null> => {
        if (!m) return null;
        const id = m.id ?? `msg_${crypto.randomBytes(6).toString('base64url')}`;
        const res = await client.query<PgMessageRow>(
          `INSERT INTO messages (id, chat_id, role, content, source_type, artifact_meta, sender_user_id, sender_name)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8) RETURNING *`,
          [
            id,
            input.chatId,
            m.role,
            m.content,
            m.sourceType,
            JSON.stringify(m.artifactMeta ?? null),
            m.senderUserId ?? null,
            m.senderName ?? null
          ]
        );
        const r = res.rows[0]!;
        return {
          id: r.id,
          chatId: r.chat_id,
          role: r.role,
          content: r.content,
          sourceType: r.source_type,
          artifactMeta: r.artifact_meta ?? null,
          senderUserId: r.sender_user_id ?? null,
          senderName: r.sender_name ?? null,
          createdAt: toIsoString(r.created_at)
        };
      };

      uMsg = await insertMsg(input.userMessage);
      aMsg = await insertMsg(input.assistantMessage);
      sMsg = await insertMsg(input.systemMessage);
      await client.query('UPDATE chats SET updated_at = NOW() WHERE id = $1', [input.chatId]);

      if (input.newProvenance && input.newProvenance.length > 0) {
        for (const p of input.newProvenance) {
          await client.query(
            `INSERT INTO provenance_logs (project_id, item_id, source_tag, previous_value, new_value, english_gloss)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [input.projectId, p.itemId, p.sourceTag, p.previousValue, p.newValue, p.englishGloss]
          );
        }
      }

      const freshBriefData = auditPayloadSchema.parse(existing.brief_data);
      const finalBriefData = input.nextBriefData
        ? input.baseVersion !== undefined && existing.version !== input.baseVersion
          ? mergeConcurrentBriefData(freshBriefData, input.nextBriefData, input.changedIds ?? [])
          : input.nextBriefData
        : freshBriefData;

      const upd = await client.query<PgProjectRow>(
        `UPDATE projects
         SET title = $2,
             raw_message = $3,
             output_language = $4,
             brief_data = $5::jsonb,
             version = version + $6,
             updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [
          input.projectId,
          input.nextTitle ?? existing.title,
          input.nextRawMessage ?? existing.raw_message,
          input.nextOutputLanguage ?? existing.output_language,
          JSON.stringify(finalBriefData),
          input.incrementVersion ? 1 : 0
        ]
      );
      const updated = upd.rows[0]!;
      if (input.incrementVersion && input.nextBriefData) {
        await this.recordPgVersionSnapshot(
          client,
          input.projectId,
          updated.version,
          finalBriefData,
          'Chat brief update'
        );
      }
      return updated;
    });

    return {
      project: await this.assembleProject(updatedRow),
      userMessage: uMsg,
      assistantMessage: aMsg,
      systemMessage: sMsg
    };
  }

  public async lockProject(
    projectId: string,
    sessionId: OwnerInput,
    options?: LockBriefOptions
  ): Promise<WorkspaceProject> {
    const lockedRow = await withTransaction(async (client) => {
      const pRes = await client.query<PgProjectRow>('SELECT * FROM projects WHERE id = $1 FOR UPDATE', [
        projectId
      ]);
      const existing = pRes.rows[0];
      if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      await this.assertPgOwnerOrCollaborator(client, projectId, existing.session_id, existing.user_id, sessionId);

      const now = new Date().toISOString();
      const pendingProv: Array<Omit<ProvenanceEntry, 'id' | 'createdAt'>> = [];
      const nextPayload = applyLockToBriefData(
        auditPayloadSchema.parse(existing.brief_data),
        now,
        options,
        (entry) => pendingProv.push(entry)
      );

      for (const p of pendingProv) {
        await client.query(
          `INSERT INTO provenance_logs (project_id, item_id, source_tag, previous_value, new_value, english_gloss)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [projectId, p.itemId, p.sourceTag, p.previousValue, p.newValue, p.englishGloss]
        );
      }

      await client.query(
        "UPDATE clarity_links SET status = 'REVOKED', revoked_at = NOW() WHERE project_id = $1 AND status = 'ACTIVE'",
        [projectId]
      );

      const upd = await client.query<PgProjectRow>(
        `UPDATE projects
         SET brief_data = $2::jsonb, locked_snapshot = $2::jsonb, status = 'locked', version = version + 1, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [projectId, JSON.stringify(nextPayload)]
      );
      const updated = upd.rows[0]!;
      await this.recordPgVersionSnapshot(client, projectId, updated.version, nextPayload, 'Baseline locked');

      const latestChatRes = await client.query<{ id: string }>(
        'SELECT id FROM chats WHERE project_id = $1 ORDER BY updated_at DESC LIMIT 1',
        [projectId]
      );
      const latestChatId = latestChatRes.rows[0]?.id;
      if (latestChatId) {
        const msgId = `msg_${crypto.randomBytes(6).toString('base64url')}`;
        await client.query(
          `INSERT INTO messages (id, chat_id, role, content, source_type, artifact_meta)
           VALUES ($1, $2, 'system', $3, 'instruction', $4::jsonb)`,
          [
            msgId,
            latestChatId,
            `Baseline locked at v${updated.version} — Scope Creep Guard is now active.`,
            JSON.stringify({ version: updated.version, mode: 'system' })
          ]
        );
      }

      return updated;
    });

    return this.assembleProject(lockedRow);
  }

  public async listProjectVersions(
    projectId: string,
    owner: OwnerInput
  ): Promise<BriefVersionSummary[]> {
    await this.ensureSchema();
    const pool = getPool();
    const pRes = await pool.query<PgProjectRow>('SELECT * FROM projects WHERE id = $1', [projectId]);
    const existing = pRes.rows[0];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!isOwnerMatch({ sessionId: existing.session_id, userId: existing.user_id }, owner)) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }
    const vRes = await pool.query<{
      id: string;
      version: number;
      brief_data: AuditPayload;
      summary: string;
      created_at: Date | string;
    }>('SELECT id, version, brief_data, summary, created_at FROM brief_versions WHERE project_id = $1 ORDER BY version DESC', [
      projectId
    ]);
    if (vRes.rows.length === 0) {
      const parsed = auditPayloadSchema.parse(existing.brief_data);
      await this.recordPgVersionSnapshot(pool, projectId, existing.version, parsed, 'Initial snapshot');
      return [
        {
          id: `ver_v${existing.version}`,
          projectId,
          version: existing.version,
          summary: 'Initial snapshot',
          readinessScore: parsed.readinessBreakdown?.finalScore ?? 0,
          createdAt: toIsoString(existing.updated_at)
        }
      ];
    }
    return vRes.rows.map((r) => {
      const parsed = auditPayloadSchema.parse(r.brief_data);
      return {
        id: r.id,
        projectId,
        version: r.version,
        summary: r.summary,
        readinessScore: parsed.readinessBreakdown?.finalScore ?? 0,
        createdAt: toIsoString(r.created_at)
      };
    });
  }

  public async getProjectVersionSnapshot(
    projectId: string,
    version: number,
    owner: OwnerInput
  ): Promise<BriefVersionSnapshot> {
    await this.ensureSchema();
    const pool = getPool();
    const pRes = await pool.query<{ session_id: string; user_id: string | null }>(
      'SELECT session_id, user_id FROM projects WHERE id = $1',
      [projectId]
    );
    const existing = pRes.rows[0];
    if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!isOwnerMatch({ sessionId: existing.session_id, userId: existing.user_id }, owner)) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }
    const vRes = await pool.query<{
      id: string;
      version: number;
      brief_data: AuditPayload;
      summary: string;
      created_at: Date | string;
    }>('SELECT id, version, brief_data, summary, created_at FROM brief_versions WHERE project_id = $1 AND version = $2', [
      projectId,
      version
    ]);
    const row = vRes.rows[0];
    if (!row) {
      throw new AppError(404, 'VERSION_NOT_FOUND', `Version v${version} not found for project '${projectId}'.`);
    }
    const parsed = auditPayloadSchema.parse(row.brief_data);
    return {
      id: row.id,
      projectId,
      version: row.version,
      summary: row.summary,
      readinessScore: parsed.readinessBreakdown?.finalScore ?? 0,
      createdAt: toIsoString(row.created_at),
      briefData: parsed
    };
  }

  public async rollbackProjectVersion(
    projectId: string,
    version: number,
    owner: OwnerInput
  ): Promise<WorkspaceProject> {
    await this.ensureSchema();
    const updatedRow = await withTransaction(async (client) => {
      const pRes = await client.query<PgProjectRow>('SELECT * FROM projects WHERE id = $1 FOR UPDATE', [
        projectId
      ]);
      const existing = pRes.rows[0];
      if (!existing) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      if (!isOwnerMatch({ sessionId: existing.session_id, userId: existing.user_id }, owner)) {
        throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
      }
      if (existing.status === 'locked') {
        throw new AppError(
          409,
          'BASELINE_LOCKED',
          'Cannot rollback a locked baseline. Create a Change Order instead.'
        );
      }
      const vRes = await client.query<{ brief_data: AuditPayload }>(
        'SELECT brief_data FROM brief_versions WHERE project_id = $1 AND version = $2',
        [projectId, version]
      );
      const snap = vRes.rows[0];
      if (!snap) {
        throw new AppError(404, 'VERSION_NOT_FOUND', `Version v${version} not found for project '${projectId}'.`);
      }
      const restored = auditPayloadSchema.parse(snap.brief_data);
      await client.query(
        `INSERT INTO provenance_logs (project_id, item_id, source_tag, previous_value, new_value, english_gloss)
         VALUES ($1, 'brief_rollback', 'Manual Edit', $2, $3, NULL)`,
        [projectId, `v${existing.version}`, `Rolled back to snapshot v${version}`]
      );
      const upd = await client.query<PgProjectRow>(
        `UPDATE projects SET brief_data = $2::jsonb, version = version + 1, updated_at = NOW() WHERE id = $1 RETURNING *`,
        [projectId, JSON.stringify(restored)]
      );
      const updated = upd.rows[0]!;
      await this.recordPgVersionSnapshot(client, projectId, updated.version, restored, `Rolled back to v${version}`);
      return updated;
    });

    projectSseHub.emitProjectUpdated({
      event: 'version_rolled_back',
      projectId,
      version: updatedRow.version,
      updatedAt: toIsoString(updatedRow.updated_at)
    });

    return this.assembleProject(updatedRow);
  }

  public async publishProjectClarityLink(
    projectId: string,
    sessionId: OwnerInput,
    ttlDays: number,
    scopedPayload: ScopedClarityPayload,
    options?: { revokePreviousActive?: boolean; label?: string }
  ): Promise<ActiveClarityLinkSummary> {
    await this.ensureSchema();
    return withTransaction(async (client) => {
      const pRes = await client.query<{ session_id: string; user_id: string | null }>(
        'SELECT session_id, user_id FROM projects WHERE id = $1 FOR UPDATE',
        [projectId]
      );
      const row = pRes.rows[0];
      if (!row) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      if (!(await this.isPgOwnerOrCollaborator(client, projectId, row.session_id, row.user_id, sessionId))) {
        throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
      }

      if (options?.revokePreviousActive) {
        await client.query(
          "UPDATE clarity_links SET status = 'REVOKED', revoked_at = NOW() WHERE project_id = $1 AND COALESCE(link_type, 'clarity') = 'clarity' AND status = 'ACTIVE'",
          [projectId]
        );
      }

      const token = crypto.randomBytes(32).toString('base64url');
      const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
      await client.query(
        `INSERT INTO clarity_links (token, project_id, link_type, status, scoped_questions, label, expires_at)
         VALUES ($1, $2, 'clarity', 'ACTIVE', $3::jsonb, $4, $5)`,
        [token, projectId, JSON.stringify(scopedPayload), options?.label ?? null, expiresAt.toISOString()]
      );

      return {
        token,
        url: buildClarityUrl(token),
        status: 'ACTIVE',
        clarityStatus: 'published',
        reviewedByFreelancer: Boolean(scopedPayload.reviewedByFreelancer),
        expiresAt: expiresAt.toISOString(),
        submittedAt: null,
        questionCount: scopedPayload.questions.length
      };
    });
  }

  private toPgHistoryItem(
    row: {
      token: string;
      status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED';
      scoped_questions: ScopedClarityPayload;
      client_answers: StoredClientAnswersEnvelope | NormalizedClarityAnswer[] | null;
      label: string | null;
      created_at: Date | string;
      expires_at: Date | string;
      submitted_at: Date | string | null;
      revoked_at: Date | string | null;
    },
    roundNumber: number
  ): ClarityLinkHistoryItem {
    const expiresAt = toIsoString(row.expires_at);
    const effectiveStatus: ClarityLinkHistoryItem['status'] =
      row.status === 'ACTIVE' && Date.now() >= new Date(expiresAt).getTime()
        ? 'EXPIRED'
        : row.status;
    const envAns = row.client_answers ? unwrapClientAnswersEnvelope(row.client_answers) : null;
    const qs = row.scoped_questions?.questions ?? [];
    return {
      id: row.token,
      token: row.token,
      roundNumber,
      label: row.label ?? null,
      status: effectiveStatus,
      url: buildClarityUrl(row.token),
      questionCount: qs.length,
      questionLabels: qs.slice(0, 4).map((q) => q.question),
      createdAt: toIsoString(row.created_at),
      expiresAt,
      submittedAt: row.submitted_at ? toIsoString(row.submitted_at) : null,
      revokedAt: row.revoked_at ? toIsoString(row.revoked_at) : null,
      signerName: envAns?.signerName ?? null,
      signerRole: envAns?.signerRole ?? null
    };
  }

  public async listClarityLinksByProject(
    projectId: string,
    owner: OwnerInput
  ): Promise<ClarityLinkHistoryItem[]> {
    await this.ensureSchema();
    const pool = getPool();
    const pRes = await pool.query<{ session_id: string; user_id: string | null }>(
      'SELECT session_id, user_id FROM projects WHERE id = $1',
      [projectId]
    );
    const proj = pRes.rows[0];
    if (!proj) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
    if (!(await this.isPgOwnerOrCollaborator(pool, projectId, proj.session_id, proj.user_id, owner))) {
      throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
    }

    const res = await pool.query<{
      token: string;
      status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED';
      scoped_questions: ScopedClarityPayload;
      client_answers: StoredClientAnswersEnvelope | NormalizedClarityAnswer[] | null;
      label: string | null;
      created_at: Date | string;
      expires_at: Date | string;
      submitted_at: Date | string | null;
      revoked_at: Date | string | null;
    }>(
      `SELECT token, status, scoped_questions, client_answers, label, created_at, expires_at, submitted_at, revoked_at
       FROM clarity_links
       WHERE project_id = $1 AND COALESCE(link_type, 'clarity') = 'clarity'
       ORDER BY created_at ASC`,
      [projectId]
    );

    return res.rows.map((r, idx) => this.toPgHistoryItem(r, idx + 1)).reverse();
  }

  public async revokeClarityLink(
    projectId: string,
    linkId: string,
    owner: OwnerInput
  ): Promise<ClarityLinkHistoryItem> {
    await this.ensureSchema();
    return withTransaction(async (client) => {
      const pRes = await client.query<{ session_id: string; user_id: string | null }>(
        'SELECT session_id, user_id FROM projects WHERE id = $1',
        [projectId]
      );
      const proj = pRes.rows[0];
      if (!proj) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      if (!(await this.isPgOwnerOrCollaborator(client, projectId, proj.session_id, proj.user_id, owner))) {
        throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
      }

      const lRes = await client.query<{
        token: string;
        status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED';
      }>(
        "SELECT token, status FROM clarity_links WHERE token = $1 AND project_id = $2 FOR UPDATE",
        [linkId, projectId]
      );
      const target = lRes.rows[0];
      if (!target) throw new AppError(404, 'CLARITY_LINK_NOT_FOUND', 'Clarity Link was not found.');
      if (target.status === 'SUBMITTED') {
        throw new AppError(
          409,
          'LINK_ALREADY_SUBMITTED',
          'Cannot revoke a Clarity Link that has already been submitted.'
        );
      }

      if (target.status === 'ACTIVE') {
        await client.query(
          "UPDATE clarity_links SET status = 'REVOKED', revoked_at = NOW() WHERE token = $1",
          [linkId]
        );
      }

      const allRes = await client.query<{
        token: string;
        status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED';
        scoped_questions: ScopedClarityPayload;
        client_answers: StoredClientAnswersEnvelope | NormalizedClarityAnswer[] | null;
        label: string | null;
        created_at: Date | string;
        expires_at: Date | string;
        submitted_at: Date | string | null;
        revoked_at: Date | string | null;
      }>(
        `SELECT token, status, scoped_questions, client_answers, label, created_at, expires_at, submitted_at, revoked_at
         FROM clarity_links
         WHERE project_id = $1 AND COALESCE(link_type, 'clarity') = 'clarity'
         ORDER BY created_at ASC`,
        [projectId]
      );
      const idx = allRes.rows.findIndex((r) => r.token === linkId);
      return this.toPgHistoryItem(allRes.rows[idx]!, Math.max(1, idx + 1));
    });
  }

  public async publishProjectChangeOrderLink(
    projectId: string,
    owner: OwnerInput,
    ttlDays: number,
    payload: ChangeOrderLinkPayload
  ): Promise<ActiveClarityLinkSummary> {
    return withTransaction(async (client) => {
      const pRes = await client.query<{ session_id: string; user_id: string | null }>(
        'SELECT session_id, user_id FROM projects WHERE id = $1 FOR UPDATE',
        [projectId]
      );
      const row = pRes.rows[0];
      if (!row) throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      if (!isOwnerMatch({ sessionId: row.session_id, userId: row.user_id }, owner)) {
        throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this project.');
      }

      const token = crypto.randomBytes(32).toString('base64url');
      const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
      const emptyScoped: ScopedClarityPayload = {
        questions: [],
        translations: { en: [], ta: [], hi: [] },
        reviewedByFreelancer: true
      };
      await client.query(
        `INSERT INTO clarity_links (token, project_id, link_type, change_order_payload, status, scoped_questions, expires_at)
         VALUES ($1, $2, 'change_order', $3::jsonb, 'ACTIVE', $4::jsonb, $5)`,
        [token, projectId, JSON.stringify(payload), JSON.stringify(emptyScoped), expiresAt.toISOString()]
      );

      return {
        token,
        url: buildClarityUrl(token),
        status: 'ACTIVE',
        clarityStatus: 'published',
        reviewedByFreelancer: true,
        expiresAt: expiresAt.toISOString(),
        submittedAt: null,
        questionCount: 0
      };
    });
  }

  public async hasClarityToken(token: string): Promise<boolean> {
    const pool = getPool();
    const res = await pool.query<{ token: string }>(
      'SELECT token FROM clarity_links WHERE token = $1 AND project_id IS NOT NULL',
      [token]
    );
    return Boolean(res.rows[0]);
  }

  public async getClarityLink(token: string): Promise<ClarityGetResult> {
    const pool = getPool();
    const res = await pool.query<{
      token: string;
      project_id: string;
      link_type: 'clarity' | 'change_order' | null;
      change_order_payload: ChangeOrderLinkPayload | null;
      status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED';
      scoped_questions: ScopedClarityPayload;
      client_answers: StoredClientAnswersEnvelope | NormalizedClarityAnswer[] | null;
      expires_at: Date | string;
      submitted_at: Date | string | null;
      title: string;
      output_language: ClarityLanguage;
    }>(
      `SELECT cl.*, p.title, p.output_language
       FROM clarity_links cl JOIN projects p ON p.id = cl.project_id
       WHERE cl.token = $1 AND cl.project_id IS NOT NULL`,
      [token]
    );
    const link = res.rows[0];
    if (!link) throw new AppError(404, 'CLARITY_LINK_NOT_FOUND', 'Clarity Link was not found.');
    if (link.status === 'REVOKED') {
      throw new AppError(410, 'CLARITY_LINK_REVOKED', 'This Clarity Link has been revoked.');
    }
    if (
      link.status === 'EXPIRED' ||
      (link.status === 'ACTIVE' && Date.now() >= new Date(link.expires_at).getTime())
    ) {
      await pool.query("UPDATE clarity_links SET status = 'EXPIRED' WHERE token = $1", [token]);
      throw new AppError(410, 'CLARITY_LINK_EXPIRED', 'This Clarity Link expired.');
    }

    const linkType = link.link_type ?? 'clarity';
    const changeOrderPayload = link.change_order_payload ?? null;
    const { questions, translations, reviewedByFreelancer } = {
      ...link.scoped_questions,
      reviewedByFreelancer: Boolean(link.scoped_questions.reviewedByFreelancer)
    };
    if (link.status === 'SUBMITTED') {
      const submittedAt = link.submitted_at ? toIsoString(link.submitted_at) : new Date().toISOString();
      const envAns = unwrapClientAnswersEnvelope(link.client_answers);
      return {
        token: link.token,
        briefId: link.project_id,
        linkType,
        status: 'SUBMITTED',
        briefTitle: link.title,
        outputLanguage: link.output_language,
        reviewedByFreelancer,
        expiresAt: toIsoString(link.expires_at),
        submittedAt,
        signerName: envAns.signerName ?? null,
        signerRole: envAns.signerRole ?? null,
        acknowledgedAt: envAns.acknowledgedAt ?? null,
        questions,
        translations,
        receipt: makeReceiptEntries(questions, envAns.answers, submittedAt),
        changeOrderPayload
      };
    }

    return {
      token: link.token,
      briefId: link.project_id,
      linkType,
      status: 'ACTIVE',
      briefTitle: link.title,
      outputLanguage: link.output_language,
      reviewedByFreelancer,
      expiresAt: toIsoString(link.expires_at),
      submittedAt: null,
      signerName: null,
      signerRole: null,
      acknowledgedAt: null,
      questions,
      translations: translations as ClarityTranslationsMap,
      receipt: null,
      changeOrderPayload
    };
  }

  public async submitClarityAnswers(
    token: string,
    answers: NormalizedClarityAnswer[],
    meta?: ClaritySubmitMeta
  ): Promise<ClaritySubmitResult> {
    const result = await withTransaction(async (client) => {
      const claimRes = await client.query<{
        token: string;
        project_id: string;
        link_type: 'clarity' | 'change_order' | null;
        change_order_payload: ChangeOrderLinkPayload | null;
        status: string;
        scoped_questions: ScopedClarityPayload;
      }>(
        `UPDATE clarity_links
         SET status = 'SUBMITTED', submitted_at = NOW()
         WHERE token = $1 AND status = 'ACTIVE' AND revoked_at IS NULL AND expires_at > NOW()
         RETURNING *`,
        [token]
      );
      let link = claimRes.rows[0];
      if (!link) {
        const inspect = await client.query<{
          status: string;
          revoked_at: Date | string | null;
          expires_at: Date | string;
          project_id: string | null;
        }>('SELECT status, revoked_at, expires_at, project_id FROM clarity_links WHERE token = $1', [
          token
        ]);
        const row = inspect.rows[0];
        if (!row || !row.project_id) {
          throw new AppError(404, 'CLARITY_LINK_NOT_FOUND', 'Clarity Link was not found.');
        }
        if (row.status === 'REVOKED' || row.revoked_at) {
          throw new AppError(410, 'CLARITY_LINK_REVOKED', 'This Clarity Link has been revoked.');
        }
        if (row.status === 'SUBMITTED') {
          throw new AppError(409, 'LINK_ALREADY_SUBMITTED', 'Already submitted.');
        }
        await client.query(
          "UPDATE clarity_links SET status = 'EXPIRED' WHERE token = $1 AND status = 'ACTIVE'",
          [token]
        );
        throw new AppError(410, 'CLARITY_EXPIRED', 'This Clarity Link has expired.');
      }

      const pRes = await client.query<PgProjectRow>('SELECT * FROM projects WHERE id = $1 FOR UPDATE', [
        link.project_id
      ]);
      const project = pRes.rows[0];
      if (!project) throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found.');

      const linkType = link.link_type ?? 'clarity';
      const submittedAt = new Date().toISOString();

      if (linkType === 'change_order' && link.change_order_payload) {
        const decision = meta?.decision ?? 'approved';
        const parsedBrief = auditPayloadSchema.parse(project.brief_data);
        const existingCos = parsedBrief.changeOrders ?? [];
        const coNumRes = await client.query<{ next_co: number }>(
          'SELECT COALESCE(MAX(co_number), 0) + 1 AS next_co FROM change_orders WHERE project_id = $1',
          [project.id]
        );
        const coNumber = Math.max(Number(coNumRes.rows[0]?.next_co ?? 1), existingCos.length + 1);
        const coId = `CO-${coNumber}`;
        const coRecord = {
          id: coId,
          code: coId,
          title: link.change_order_payload.title,
          scopeItems: [...link.change_order_payload.scopeItems],
          costDelta: link.change_order_payload.costDelta,
          timelineDelta: link.change_order_payload.timelineDelta,
          decision,
          signerName: meta?.signerName ?? 'Client',
          signerRole: meta?.signerRole ?? 'Client',
          signedAt: submittedAt,
          scopeCheckId: link.change_order_payload.scopeCheckId ?? null
        };
        await client.query(
          `INSERT INTO change_orders (id, project_id, co_number, code, title, scope_items, cost_delta, timeline_delta, decision, signer_name, signer_role, signed_at, scope_check_id)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12, $13)`,
          [
            `co_${crypto.randomBytes(6).toString('base64url')}`,
            project.id,
            coNumber,
            coId,
            coRecord.title,
            JSON.stringify(coRecord.scopeItems),
            coRecord.costDelta,
            coRecord.timelineDelta,
            coRecord.decision,
            coRecord.signerName,
            coRecord.signerRole,
            submittedAt,
            coRecord.scopeCheckId
          ]
        );
        const nextBrief: AuditPayload = {
          ...parsedBrief,
          changeOrders: [...existingCos, coRecord]
        };
        const parsedLocked = project.locked_snapshot
          ? auditPayloadSchema.parse(project.locked_snapshot)
          : null;
        const nextLocked: AuditPayload | null = parsedLocked
          ? { ...parsedLocked, changeOrders: [...(parsedLocked.changeOrders ?? []), coRecord] }
          : null;

        await client.query(
          `INSERT INTO provenance_logs (project_id, item_id, source_tag, previous_value, new_value, english_gloss)
           VALUES ($1, $2, 'Change Order', NULL, $3, NULL)`,
          [
            project.id,
            coId,
            `${coId} (${decision}): ${coRecord.title} [${coRecord.costDelta} / ${coRecord.timelineDelta}]`
          ]
        );

        const updProj = await client.query<PgProjectRow>(
          `UPDATE projects SET brief_data = $2::jsonb, locked_snapshot = $3::jsonb, version = version + 1, updated_at = NOW() WHERE id = $1 RETURNING version`,
          [project.id, JSON.stringify(nextBrief), nextLocked ? JSON.stringify(nextLocked) : null]
        );
        const nextVer = updProj.rows[0]!.version;
        await this.recordPgVersionSnapshot(
          client,
          project.id,
          nextVer,
          nextBrief,
          `Change Order ${coId} (${decision})`
        );

        const envelope: StoredClientAnswersEnvelope = {
          answers: [],
          signerName: meta?.signerName ?? null,
          signerRole: meta?.signerRole ?? null,
          acknowledgedAt: meta?.acknowledgedAt ?? submittedAt
        };
        await client.query(
          `UPDATE clarity_links SET status = 'SUBMITTED', client_answers = $2::jsonb, submitted_at = $3 WHERE token = $1`,
          [token, JSON.stringify(envelope), submittedAt]
        );

        const chatRes = await client.query<{ id: string }>(
          'SELECT id FROM chats WHERE project_id = $1 ORDER BY updated_at DESC LIMIT 1',
          [project.id]
        );
        if (chatRes.rows[0]) {
          const signerLabel = meta?.signerName
            ? `${meta.signerName}${meta.signerRole ? ` (${meta.signerRole})` : ''}`
            : 'Client';
          await client.query(
            `INSERT INTO messages (id, chat_id, role, content, source_type, artifact_meta)
             VALUES ($1, $2, 'system', $3, 'clarity_sync', $4::jsonb)`,
            [
              `msg_${crypto.randomBytes(6).toString('base64url')}`,
              chatRes.rows[0].id,
              `${signerLabel} ${decision === 'approved' ? 'approved' : 'deferred'} Change Order ${coId} ("${coRecord.title}") — Brief updated to v${nextVer}.`,
              JSON.stringify({
                version: nextVer,
                mode: 'clarity_sync',
                changeOrderId: coId,
                decision,
                signerName: meta?.signerName ?? null,
                signerRole: meta?.signerRole ?? null
              })
            ]
          );
        }

        return {
          status: 'SUBMITTED' as const,
          briefId: project.id,
          linkType: 'change_order' as const,
          submittedAt,
          updatedItemCount: coRecord.scopeItems.length,
          signerName: meta?.signerName ?? null,
          signerRole: meta?.signerRole ?? null,
          acknowledgedAt: meta?.acknowledgedAt ?? submittedAt,
          receipt: [],
          changeOrder: coRecord,
          nextVersion: nextVer,
          eventKind: 'change_order_submitted' as const
        };
      }

      const { questions } = link.scoped_questions;
      const byQId = new Map(questions.map((q) => [q.id, q]));
      const byItemId = new Map(questions.map((q) => [q.itemId, q]));
      const matched: Array<NormalizedClarityAnswer & { resolvedItemId: string }> = [];
      for (const ans of answers) {
        const q = ans.questionId
          ? byQId.get(ans.questionId)
          : ans.itemId
            ? byItemId.get(ans.itemId)
            : undefined;
        if (q) matched.push({ ...ans, questionId: q.id, itemId: q.itemId, resolvedItemId: q.itemId });
      }
      if (matched.length === 0) {
        throw new AppError(400, 'INVALID_CLARITY_ANSWERS', 'No matching questions found.');
      }

      const pendingProv: Array<Omit<ProvenanceEntry, 'id' | 'createdAt'>> = [];
      const { nextPayload, updatedItemCount } = applyClaritySubmissionToBriefData(
        auditPayloadSchema.parse(project.brief_data),
        questions,
        matched,
        submittedAt,
        (entry) => pendingProv.push(entry)
      );

      for (const p of pendingProv) {
        await client.query(
          `INSERT INTO provenance_logs (project_id, item_id, source_tag, previous_value, new_value, english_gloss)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [project.id, p.itemId, p.sourceTag, p.previousValue, p.newValue, p.englishGloss]
        );
      }

      const updProj = await client.query<PgProjectRow>(
        `UPDATE projects SET brief_data = $2::jsonb, version = version + 1, updated_at = NOW() WHERE id = $1 RETURNING version`,
        [project.id, JSON.stringify(nextPayload)]
      );
      const nextVer = updProj.rows[0]!.version;
      await this.recordPgVersionSnapshot(client, project.id, nextVer, nextPayload, 'Clarity Link submitted');

      const envelope: StoredClientAnswersEnvelope = {
        answers: matched,
        signerName: meta?.signerName ?? null,
        signerRole: meta?.signerRole ?? null,
        acknowledgedAt: meta?.acknowledgedAt ?? submittedAt
      };
      await client.query(
        `UPDATE clarity_links SET status = 'SUBMITTED', client_answers = $2::jsonb, submitted_at = $3 WHERE token = $1`,
        [token, JSON.stringify(envelope), submittedAt]
      );

      const chatRes = await client.query<{ id: string }>(
        'SELECT id FROM chats WHERE project_id = $1 ORDER BY updated_at DESC LIMIT 1',
        [project.id]
      );
      if (chatRes.rows[0]) {
        const signerLabel = meta?.signerName
          ? `${meta.signerName}${meta.signerRole ? ` (${meta.signerRole})` : ''}`
          : 'Client';
        await client.query(
          `INSERT INTO messages (id, chat_id, role, content, source_type, artifact_meta)
           VALUES ($1, $2, 'system', $3, 'clarity_sync', $4::jsonb)`,
          [
            `msg_${crypto.randomBytes(6).toString('base64url')}`,
            chatRes.rows[0].id,
            `${signerLabel} confirmed ${updatedItemCount} item${updatedItemCount === 1 ? '' : 's'} via Clarity Link — Live Brief updated to v${nextVer}.`,
            JSON.stringify({
              version: nextVer,
              mode: 'clarity_sync',
              changedIds: matched.map((m) => m.resolvedItemId),
              signerName: meta?.signerName ?? null,
              signerRole: meta?.signerRole ?? null
            })
          ]
        );
      }

      return {
        status: 'SUBMITTED' as const,
        briefId: project.id,
        linkType: 'clarity' as const,
        submittedAt,
        updatedItemCount,
        signerName: meta?.signerName ?? null,
        signerRole: meta?.signerRole ?? null,
        acknowledgedAt: meta?.acknowledgedAt ?? submittedAt,
        receipt: makeReceiptEntries(questions, matched, submittedAt),
        nextVersion: nextVer,
        eventKind: 'clarity_submitted' as const
      };
    });

    projectSseHub.emitProjectUpdated({
      event: result.eventKind,
      projectId: result.briefId,
      version: result.nextVersion,
      updatedAt: result.submittedAt
    });

    const { nextVersion: _nv, eventKind: _ek, ...publicResult } = result;
    return publicResult;
  }

  public async updateFormattedDocument(
    projectId: string,
    buildFn: (project: WorkspaceProject) => Promise<FormattedDocument>
  ): Promise<void> {
    const pool = getPool();
    const pRes = await pool.query<PgProjectRow>('SELECT * FROM projects WHERE id = $1', [projectId]);
    const row = pRes.rows[0];
    if (!row) return;
    const briefData = auditPayloadSchema.parse(row.brief_data);
    const workspaceProject: WorkspaceProject = {
      id: row.id,
      title: row.title,
      status: row.status,
      version: row.version,
      outputLanguage: row.output_language,
      rawMessage: row.raw_message,
      briefData,
      lockedSnapshot: row.locked_snapshot ? auditPayloadSchema.parse(row.locked_snapshot) : null,
      chats: [],
      provenanceLogs: [],
      activeClarityLink: null,
      clarityReceipt: [],
      createdAt: toIsoString(row.created_at),
      updatedAt: toIsoString(row.updated_at)
    };
    const formatted = await buildFn(workspaceProject);
    const nextBriefData = {
      ...briefData,
      formattedDocument: formatted
    };
    await pool.query('UPDATE projects SET brief_data = $2::jsonb WHERE id = $1', [
      projectId,
      JSON.stringify(nextBriefData)
    ]);
  }

  public async getSyncCursor(projectId: string): Promise<ProjectSyncCursor | null> {
    await this.ensureSchema();
    const pool = getPool();
    const res = await pool.query<{
      version: number;
      status: 'draft' | 'locked';
      updated_at: Date | string;
      latest_message_id: string | null;
      collaborator_count: number;
      active_clarity_count: number;
    }>(
      `SELECT
         p.version,
         p.status,
         p.updated_at,
         (SELECT m.id FROM messages m JOIN chats c ON c.id = m.chat_id WHERE c.project_id = p.id ORDER BY m.created_at DESC LIMIT 1) AS latest_message_id,
         (SELECT COUNT(*)::int FROM project_collaborators pc WHERE pc.project_id = p.id) + CASE WHEN p.user_id IS NOT NULL THEN 1 ELSE 0 END AS collaborator_count,
         (SELECT COUNT(*)::int FROM clarity_links cl WHERE cl.project_id = p.id AND cl.status = 'ACTIVE' AND cl.revoked_at IS NULL AND cl.expires_at > NOW()) AS active_clarity_count
       FROM projects p
       WHERE p.id = $1`,
      [projectId]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      version: row.version,
      status: row.status,
      updatedAt: toIsoString(row.updated_at),
      latestMessageId: row.latest_message_id ?? null,
      collaboratorCount: Number(row.collaborator_count ?? 0),
      activeClarityCount: Number(row.active_clarity_count ?? 0)
    };
  }
}

export const defaultProjectRepository: ProjectRepository =
  process.env.DATABASE_URL || process.env.PGDATABASE
    ? new PostgresProjectRepository()
    : new FileProjectRepository();

export { selectOpenQuestionsForBrief };
