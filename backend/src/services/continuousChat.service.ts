import crypto from 'node:crypto';
import { z } from 'zod';
import { env } from '../config/env.js';
import {
  auditCategorySchema,
  auditPayloadSchema,
  type AuditPayload,
  type BriefDetail,
  type ClarityLanguage,
  type ExplicitExclusion,
  type ProvenanceEntry,
  type ScopeCheckResult,
  type ScopeReplyTone,
  type SourceTag,
  type VerifiedAuditItem
} from '../schemas/audit.schema.js';
import {
  type MessageSourceType,
  type WorkspaceChat,
  type WorkspaceMessage,
  type WorkspaceProject
} from '../schemas/project.schema.js';
import {
  buildFlatJsonSchema,
  defaultAdaptionClient,
  type StreamingTextRunner
} from './adaptionClient.js';
import { runStreamingAuditPipeline } from './auditStream.service.js';
import { evaluateScopeDiff } from './scopeGuard.service.js';
import { evaluateRubricAndLint } from './readinessAndLinter.js';
import { verifyQuoteMatch } from './substringVerifier.js';

export const draftPatchOutputSchema = z.object({
  classification: z.enum([
    'client_followup',
    'freelancer_edit',
    'exclusion_note',
    'reminder'
  ]),
  add_items: z
    .array(
      z.object({
        category: auditCategorySchema,
        label: z.string().min(1),
        value: z.string().min(1),
        verbatim_quote: z.string().nullable().optional().default(null)
      })
    )
    .optional()
    .default([]),
  update_items: z
    .array(
      z.object({
        item_id: z.string().min(1),
        new_value: z.string().min(1),
        verbatim_quote: z.string().nullable().optional().default(null)
      })
    )
    .optional()
    .default([]),
  remove_item_ids: z.array(z.string().min(1)).optional().default([]),
  resolve_item_ids: z.array(z.string()).optional().default([]),
  add_exclusions: z.array(z.string().min(1)).optional().default([]),
  resolve_collision_ids: z.array(z.string()).optional().default([]),
  set_approver: z.string().nullable().optional().default(null),
  chat_reply_summary: z.string().min(1)
});

export type DraftPatchOutput = z.infer<typeof draftPatchOutputSchema>;

function buildFallbackPatchFromMessage(
  project: WorkspaceProject,
  messageText: string
): DraftPatchOutput {
  const trimmed = messageText.trim();
  const exclusions: string[] = [];
  const exclusionMatch = /(?:exclude|out of scope|not included|won't include)[:\s-]+([^.\n;]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = exclusionMatch.exec(trimmed)) !== null) {
    if (m[1]?.trim()) exclusions.push(m[1].trim());
  }

  let approver: string | null = null;
  const approverMatch = /(?:approver(?:\s+is)?|approved by|sign[\s-]*off by)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/i.exec(
    trimmed
  );
  if (approverMatch?.[1]) {
    approver = approverMatch[1].trim();
  }

  const updateItems: DraftPatchOutput['update_items'] = [];
  const removeItemIds: string[] = [];
  const resolveCollisionIds: string[] = [];
  const unresolved = project.briefData.items.filter((i) => i.tier !== 'CONFIRMED');
  const clauses = trimmed
    .split(/[.\n;]+/)
    .map((c) => c.trim())
    .filter((c) => c.length >= 4);

  const dateMatch = /\b(20\d{2}-\d{2}-\d{2})\b|\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}(?:,?\s+20\d{2})?)\b/i.exec(
    trimmed
  );
  if (dateMatch?.[0]) {
    const deadlineItem = project.briefData.items.find((i) => i.category === 'DATE');
    if (deadlineItem) {
      updateItems.push({
        item_id: deadlineItem.id,
        new_value: dateMatch[0],
        verbatim_quote: dateMatch[0]
      });
    }
  }

  for (const item of unresolved) {
    if (updateItems.some((u) => u.item_id === item.id)) continue;
    const labelTokens = `${item.label} ${item.category}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3);
    for (const clause of clauses) {
      const lower = clause.toLowerCase();
      const hit =
        labelTokens.some((w) => lower.includes(w)) ||
        (/budget/i.test(item.label) && /[$₹€£]\s*\d+/.test(clause)) ||
        (/revision/i.test(item.label) && /\b\d+\s*(round|revision)/i.test(lower));
      if (hit) {
        updateItems.push({
          item_id: item.id,
          new_value: clause,
          verbatim_quote: clause
        });
        break;
      }
    }
  }

  for (const clause of clauses) {
    const removeMatch = /(?:remove|delete|drop|take\s+out)\s+(?:the\s+)?(.+)/i.exec(clause);
    if (!removeMatch?.[1]) continue;
    const requested = removeMatch[1].toLowerCase();
    const candidate = project.briefData.items
      .map((item) => ({
        item,
        overlap: `${item.label} ${item.value}`
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((word) => word.length > 3 && requested.includes(word)).length
      }))
      .sort((a, b) => b.overlap - a.overlap)[0];
    if (candidate && candidate.overlap > 0 && !removeItemIds.includes(candidate.item.id)) {
      removeItemIds.push(candidate.item.id);
    }
  }

  const changesCount =
    updateItems.length + removeItemIds.length + exclusions.length + (approver ? 1 : 0);
  const summaryParts: string[] = [];
  if (updateItems.length > 0) {
    summaryParts.push(`updated ${updateItems.length} scope item${updateItems.length > 1 ? 's' : ''}`);
  }
  if (removeItemIds.length > 0) {
    summaryParts.push(`removed ${removeItemIds.length} scope item${removeItemIds.length > 1 ? 's' : ''}`);
  }
  if (exclusions.length > 0) {
    summaryParts.push(`added ${exclusions.length} explicit exclusion${exclusions.length > 1 ? 's' : ''}`);
  }
  if (approver) {
    summaryParts.push(`set ${approver} as baseline approver`);
  }

  return {
    classification: exclusions.length > 0 ? 'exclusion_note' : updateItems.length > 0 ? 'client_followup' : 'reminder',
    add_items: [],
    update_items: updateItems,
    remove_item_ids: removeItemIds,
    resolve_item_ids: [],
    add_exclusions: exclusions,
    resolve_collision_ids: resolveCollisionIds,
    set_approver: approver,
    chat_reply_summary:
      changesCount > 0
        ? `Applied your update to the Live Brief: ${summaryParts.join(', ')}.`
        : 'Recorded note in chat history. No existing scope fields were overwritten.'
  };
}

export interface ContinuousChatResult {
  mode: 'initial_audit' | 'draft_patch' | 'locked_scope_guard';
  assistantContent: string;
  classification:
    | 'initial_request'
    | 'client_followup'
    | 'freelancer_edit'
    | 'exclusion_note'
    | 'reminder'
    | 'scope_creep';
  changedIds: string[];
  nextTitle?: string;
  nextRawMessage?: string;
  nextOutputLanguage?: ClarityLanguage;
  nextBriefData: AuditPayload;
  incrementVersion: boolean;
  newProvenance: Array<Omit<ProvenanceEntry, 'id' | 'createdAt'>>;
  scopeCheck?: ScopeCheckResult;
  appliedChangeOrder?: boolean;
}

export async function processWorkspaceChatMessage(input: {
  project: WorkspaceProject;
  chat: WorkspaceChat;
  recentMessages: WorkspaceMessage[];
  content: string;
  sourceType: MessageSourceType;
  outputLanguage?: ClarityLanguage;
  tone?: ScopeReplyTone;
  applyChangeOrder?: boolean;
  llmRunner?: StreamingTextRunner;
}): Promise<ContinuousChatResult> {
  const { project, recentMessages, content, sourceType } = input;
  const runner = input.llmRunner ?? defaultAdaptionClient;
  const outLang = input.outputLanguage ?? project.outputLanguage;
  const nfcContent = content.normalize('NFC').trim();
  const now = new Date().toISOString();

  // MODE C: Baseline is Locked -> Scope Creep Guard inline in chat
  if (project.status === 'locked' || project.briefData.isLocked) {
    const baselinePayload = project.lockedSnapshot ?? project.briefData;
    const baselineBrief: BriefDetail = {
      id: project.id,
      title: project.title,
      rawMessage: project.rawMessage,
      detectedLanguage: 'en',
      outputLanguage: project.outputLanguage,
      isLocked: true,
      lockedAt: baselinePayload.lockedAt ?? project.updatedAt,
      items: baselinePayload.items,
      vagueTerms: baselinePayload.vagueTerms,
      unsettledDecisions: baselinePayload.unsettledDecisions,
      checklist: baselinePayload.checklist,
      questions: baselinePayload.questions,
      rubricCoverage: baselinePayload.rubricCoverage,
      collisions: baselinePayload.collisions,
      explicitExclusions: baselinePayload.explicitExclusions,
      acceptanceCriteria: baselinePayload.acceptanceCriteria,
      readinessBreakdown: baselinePayload.readinessBreakdown,
      clarityDraft: baselinePayload.clarityDraft ?? null,
      activeClarityLink: project.activeClarityLink,
      scopeChecks: baselinePayload.scopeChecks ?? []
    };

    const scopeResult = evaluateScopeDiff(baselineBrief, nfcContent, input.tone ?? 'collaborative');

    if (input.applyChangeOrder && scopeResult.diffs.length > 0) {
      const additions = scopeResult.diffs.filter((d) => d.verdict !== 'IN_SCOPE');
      const changedIds: string[] = [];
      const newProv: Array<Omit<ProvenanceEntry, 'id' | 'createdAt'>> = [];
      const addedItems: VerifiedAuditItem[] = additions.map((diff) => {
        const id = `itm_co_${crypto.randomBytes(3).toString('hex')}`;
        changedIds.push(id);
        newProv.push({
          itemId: id,
          sourceTag: 'Change Order',
          previousValue: null,
          newValue: diff.requestedText,
          englishGloss: null
        });
        return {
          id,
          category: 'FEATURE',
          label: `Change Order: ${diff.requestedText.slice(0, 48)}`,
          value: diff.requestedText,
          tier: 'CONFIRMED',
          confirmationState: 'CLIENT_CONFIRMED',
          verbatimQuote: diff.newMessageQuote,
          translatedGloss: null,
          vagueTerm: null,
          verifiedOffset: null,
          matchStatus: 'exact',
          provenance: { source: 'Change Order', timestamp: now }
        };
      });

      const nextItems = [...project.briefData.items, ...addedItems];
      const linted = evaluateRubricAndLint({
        items: nextItems,
        acceptanceCriteria: project.briefData.acceptanceCriteria ?? [],
        existingCollisions: project.briefData.collisions ?? [],
        projectType: project.briefData.projectType ?? 'GENERAL'
      });

      const nextBriefData = auditPayloadSchema.parse({
        ...project.briefData,
        items: nextItems,
        checklist: [
          ...project.briefData.checklist,
          ...addedItems.map((it) => ({
            id: `chk_${it.id}`,
            text: `${it.label}: ${it.value}`,
            isConfirmed: true,
            completed: false
          }))
        ],
        collisions: linted.collisions,
        rubricCoverage: linted.rubricCoverage,
        readinessBreakdown: linted.readinessBreakdown,
        scopeChecks: [scopeResult, ...(project.briefData.scopeChecks ?? [])].slice(0, 20)
      });

      return {
        mode: 'locked_scope_guard',
        assistantContent: `Applied Change Order (${addedItems.length} item${addedItems.length === 1 ? '' : 's'} added to "${project.title}" v${project.version + 1}).`,
        classification: 'scope_creep',
        changedIds,
        nextRawMessage: project.rawMessage ? `${project.rawMessage}\n\n[Change Order]\n${nfcContent}` : nfcContent,
        nextBriefData,
        incrementVersion: addedItems.length > 0,
        newProvenance: newProv,
        scopeCheck: scopeResult,
        appliedChangeOrder: true
      };
    }

    const nextChecks = [scopeResult, ...(project.briefData.scopeChecks ?? [])].slice(0, 20);
    const nextBriefData = auditPayloadSchema.parse({
      ...project.briefData,
      scopeChecks: nextChecks
    });

    const assistantContent =
      scopeResult.diffs.length === 0
        ? 'Conversational update noted — no new deliverables or scope changes were flagged against your locked baseline.'
        : `Scope Creep Guard checked ${scopeResult.diffs.length} clause${scopeResult.diffs.length > 1 ? 's' : ''}: ${scopeResult.summary.outOfScopeCount} Out-of-Scope, ${scopeResult.summary.greyAreaCount} Grey Area, ${scopeResult.summary.inScopeCount} In-Scope.`;

    return {
      mode: 'locked_scope_guard',
      assistantContent,
      classification: 'scope_creep',
      changedIds: [],
      nextBriefData,
      incrementVersion: false,
      newProvenance: [],
      scopeCheck: scopeResult,
      appliedChangeOrder: false
    };
  }

  // MODE A: Initial Audit (brief currently empty)
  if (project.briefData.items.length === 0) {
    if (nfcContent.length < 10) {
      return {
        mode: 'initial_audit',
        assistantContent:
          'Paste at least a sentence or upload a client brief/screenshot so I can extract verified requirements into your Live Brief.',
        classification: 'reminder',
        changedIds: [],
        nextBriefData: project.briefData,
        incrementVersion: false,
        newProvenance: []
      };
    }

    const audit = await runStreamingAuditPipeline(
      {
        rawMessage: nfcContent,
        sourceLanguage: 'auto',
        outputLanguage: outLang,
        inputMethod: sourceType === 'dictate' ? 'voice' : sourceType === 'ocr' ? 'attachment' : 'paste'
      },
      () => undefined,
      runner
    );

    const nextBriefData = auditPayloadSchema.parse({
      projectType: audit.projectType,
      items: audit.verified.items,
      vagueTerms: audit.verified.vagueTerms,
      unsettledDecisions: audit.unsettledDecisions,
      checklist: audit.checklist,
      questions: audit.verified.questions,
      rubricCoverage: audit.rubricCoverage,
      collisions: audit.collisions,
      explicitExclusions: audit.explicitExclusions,
      acceptanceCriteria: [],
      readinessBreakdown: audit.readinessBreakdown,
      clarityDraft: null,
      isLocked: false,
      lockedAt: null,
      scopeChecks: []
    });

    const newProv: Array<Omit<ProvenanceEntry, 'id' | 'createdAt'>> = audit.verified.items.map((item) => ({
      itemId: item.id,
      sourceTag: 'Original Request' as const,
      previousValue: null,
      newValue: item.value,
      englishGloss: item.translatedGloss ?? null
    }));

    const confirmedN = audit.verified.items.filter((i) => i.tier === 'CONFIRMED').length;
    const openN = audit.verified.items.filter((i) => i.tier !== 'CONFIRMED').length;
    const critN = audit.collisions.filter((c) => c.status === 'open' && c.severity === 'CRITICAL').length;
    const nextTitle =
      project.title === 'Untitled Scope Brief' || project.title === 'New Project'
        ? audit.title
        : project.title;

    return {
      mode: 'initial_audit',
      assistantContent: `Audited "${nextTitle}" (v1): ${confirmedN} Confirmed, ${openN} Unclear/Missing${
        critN > 0 ? `, and ${critN} Critical Collision${critN > 1 ? 's' : ''} flagged` : ''
      }. Readiness is ${audit.readinessBreakdown.finalScore}%. Open the Live Brief panel to inspect verbatim quotes or publish a Clarity Link.`,
      classification: 'initial_request',
      changedIds: audit.verified.items.map((i) => i.id),
      nextTitle,
      nextRawMessage: nfcContent,
      nextOutputLanguage: outLang,
      nextBriefData,
      incrementVersion: false,
      newProvenance: newProv
    };
  }

  // MODE B: Continuous Draft Patch (brief exists and status === 'draft')
  let patch: DraftPatchOutput | null = null;
  if (env.ADAPTION_API_KEY) {
    try {
      const jsonSchema = buildFlatJsonSchema(draftPatchOutputSchema);
      const compactBrief = {
        title: project.title,
        items: project.briefData.items.map((i) => ({
          id: i.id,
          category: i.category,
          label: i.label,
          value: i.value,
          tier: i.tier
        })),
        openCollisions: (project.briefData.collisions ?? [])
          .filter((c) => c.status === 'open')
          .map((c) => ({ id: c.id, title: c.title, clauseAId: c.clauseAId, clauseBId: c.clauseBId })),
        explicitExclusions: (project.briefData.explicitExclusions ?? []).map((e) => e.text)
      };
      const recentHistory = recentMessages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content.slice(0, 400)
      }));

      const raw = await runner.generateText({
        model: env.ADAPTION_MODEL,
        temperature: 0.1,
        reasoningEffort: 'none',
        systemInstruction: `You are BriefReady's Zero-Fabrication Continuous Patch Engine.
Classify the new user message into "client_followup", "freelancer_edit", "exclusion_note", or "reminder", and output a JSON patch updating ONLY explicit facts stated in the message.
RULES:
1. Never delete existing confirmed history silently. When the user explicitly asks to remove or delete an item, put its ID in remove_item_ids; otherwise update existing item IDs or add new items.
2. For client_followup facts, copy an exact contiguous substring from newMessage into verbatim_quote.
3. For exclusion requests (e.g., "Exclude X"), add short crisp items to add_exclusions.
4. For approver assignments (e.g., "Maya is the approver"), set set_approver.
5. Do NOT fabricate facts missing from the message.
6. Output valid JSON strictly conforming to this schema: ${JSON.stringify(jsonSchema)}`,
        input: JSON.stringify({
          currentBrief: compactBrief,
          recentChatTurns: recentHistory,
          newMessage: nfcContent
        }),
        textFormat: { type: 'json_object' }
      });

      const cleaned = raw
        .trim()
        .replace(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i, '$1')
        .trim();
      patch = draftPatchOutputSchema.parse(JSON.parse(cleaned));
    } catch {
      patch = null;
    }
  }

  if (!patch) {
    patch = buildFallbackPatchFromMessage(project, nfcContent);
  }

  // Models can sometimes write a convincing summary while omitting the structured
  // removal operation. Never let an explicit delete request become a no-op.
  if (
    patch.remove_item_ids.length === 0 &&
    /\b(remove|delete|drop|take\s+out)\b/i.test(nfcContent)
  ) {
    const fallbackRemoval = buildFallbackPatchFromMessage(project, nfcContent);
    if (fallbackRemoval.remove_item_ids.length > 0) {
      patch = {
        ...patch,
        remove_item_ids: fallbackRemoval.remove_item_ids,
        chat_reply_summary: fallbackRemoval.chat_reply_summary
      };
    }
  }

  const combinedRawMessage = project.rawMessage
    ? `${project.rawMessage}\n\n---\n${nfcContent}`
    : nfcContent;
  const provSourceTag: SourceTag =
    patch.classification === 'client_followup' ? 'Chat Reply Sync' : 'Manual Edit';

  const newProv: Array<Omit<ProvenanceEntry, 'id' | 'createdAt'>> = [];
  const changedIds = new Set<string>();

  const updateMap = new Map(patch.update_items.map((u) => [u.item_id, u]));
  const resolveSet = new Set(patch.resolve_item_ids);
  const removeSet = new Set(patch.remove_item_ids);

  for (const item of project.briefData.items) {
    if (!removeSet.has(item.id)) continue;
    changedIds.add(item.id);
    newProv.push({
      itemId: item.id,
      sourceTag: provSourceTag,
      previousValue: item.value,
      newValue: `Removed: ${item.value}`,
      englishGloss: null
    });
  }

  let nextItems: VerifiedAuditItem[] = project.briefData.items.map((item) => {
    if (removeSet.has(item.id)) return null;
    const upd = updateMap.get(item.id);
    if (upd) {
      const candidateQuote = upd.verbatim_quote ?? upd.new_value;
      const match = verifyQuoteMatch(nfcContent, candidateQuote);
      changedIds.add(item.id);
      newProv.push({
        itemId: item.id,
        sourceTag: provSourceTag,
        previousValue: item.value,
        newValue: upd.new_value.trim(),
        englishGloss: null
      });
      return {
        ...item,
        tier: 'CONFIRMED',
        confirmationState:
          patch!.classification === 'freelancer_edit' ? 'FREELANCER_ASSUMPTION' : 'CLIENT_CONFIRMED',
        value: upd.new_value.trim(),
        verbatimQuote:
          match.offset && match.matchStatus
            ? match.matchStatus === 'paraphrased'
              ? candidateQuote
              : nfcContent.slice(match.offset.start, match.offset.end)
            : item.verbatimQuote,
        matchStatus: match.matchStatus ?? item.matchStatus ?? 'exact',
        provenance: { source: provSourceTag, timestamp: now }
      };
    }
    if (resolveSet.has(item.id) && item.tier !== 'CONFIRMED') {
      changedIds.add(item.id);
      newProv.push({
        itemId: item.id,
        sourceTag: provSourceTag,
        previousValue: item.value,
        newValue: item.value === 'To be confirmed' ? item.label : item.value,
        englishGloss: null
      });
      return {
        ...item,
        tier: 'CONFIRMED',
        confirmationState: 'CLIENT_CONFIRMED',
        value: item.value === 'To be confirmed' ? item.label : item.value,
        provenance: { source: provSourceTag, timestamp: now }
      };
    }
    return item;
  }).filter((item): item is VerifiedAuditItem => Boolean(item));

  for (const add of patch.add_items) {
    const id = `itm_${crypto.randomBytes(3).toString('hex')}`;
    const candidateQuote = add.verbatim_quote ?? add.value;
    const match = verifyQuoteMatch(nfcContent, candidateQuote);
    changedIds.add(id);
    newProv.push({
      itemId: id,
      sourceTag: provSourceTag,
      previousValue: null,
      newValue: add.value.trim(),
      englishGloss: null
    });
    nextItems.push({
      id,
      category: add.category,
      label: add.label.trim(),
      value: add.value.trim(),
      tier: 'CONFIRMED',
      confirmationState:
        patch.classification === 'freelancer_edit' ? 'FREELANCER_ASSUMPTION' : 'CLIENT_CONFIRMED',
      verbatimQuote: match.offset ? nfcContent.slice(match.offset.start, match.offset.end) : add.verbatim_quote,
      translatedGloss: null,
      vagueTerm: null,
      verifiedOffset: null,
      matchStatus: match.matchStatus ?? 'exact',
      provenance: { source: provSourceTag, timestamp: now }
    });
  }

  const existingExclTexts = new Set(
    (project.briefData.explicitExclusions ?? []).map((e) => e.text.toLowerCase())
  );
  const addedExclusions: ExplicitExclusion[] = [];
  for (const rawExcl of patch.add_exclusions) {
    const cleaned = rawExcl.trim();
    if (!cleaned || existingExclTexts.has(cleaned.toLowerCase())) continue;
    existingExclTexts.add(cleaned.toLowerCase());
    const excId = `exc_${crypto.randomBytes(3).toString('hex')}`;
    changedIds.add(excId);
    addedExclusions.push({
      id: excId,
      text: cleaned,
      origin: 'Manual Edit',
      locked: false
    });
    newProv.push({
      itemId: excId,
      sourceTag: 'Manual Edit',
      previousValue: null,
      newValue: `Excluded: ${cleaned}`,
      englishGloss: null
    });
  }

  let nextAcceptance = (project.briefData.acceptanceCriteria ?? []).filter(
    (criterion) => !removeSet.has(criterion.deliverableId)
  );
  if (patch.set_approver) {
    const approverName = patch.set_approver.trim();
    const deliverables = nextItems.filter((i) => i.category === 'DELIVERABLE');
    for (const del of deliverables) {
      changedIds.add(del.id);
      const existingIdx = nextAcceptance.findIndex((a) => a.deliverableId === del.id);
      if (existingIdx >= 0) {
        nextAcceptance[existingIdx] = { ...nextAcceptance[existingIdx]!, approver: approverName };
      } else {
        nextAcceptance.push({
          deliverableId: del.id,
          observableProperty: `${del.label}: ${del.value}`,
          threshold: 'Zero broken flows & signed off cleanly',
          approver: approverName,
          reference: 'Approved scope chat'
        });
      }
    }
    if (deliverables.length > 0) {
      newProv.push({
        itemId: deliverables[0]!.id,
        sourceTag: 'Manual Edit',
        previousValue: null,
        newValue: `Approver assigned: ${approverName}`,
        englishGloss: null
      });
    }
  }

  const resolvedItemIds = new Set([...changedIds, ...patch.remove_item_ids]);
  const resolvedCollisionIds = new Set(patch.resolve_collision_ids);
  const updatedCollisions = (project.briefData.collisions ?? []).map((col) =>
    resolvedCollisionIds.has(col.id) || resolvedItemIds.has(col.clauseAId)
      ? { ...col, status: 'resolved' as const, resolution: 'Resolved via chat update' }
      : col
  );

  const linted = evaluateRubricAndLint({
    items: nextItems,
    acceptanceCriteria: nextAcceptance,
    existingCollisions: updatedCollisions,
    projectType: project.briefData.projectType ?? 'GENERAL'
  });

  const updatedQuestions = project.briefData.questions.filter(
    (q) => !resolvedItemIds.has(q.itemId)
  );
  const updatedChecklist = [
    ...project.briefData.checklist.filter((chk) => {
      const removed = [...removeSet].some((id) => {
        const removedItem = project.briefData.items.find((item) => item.id === id);
        return removedItem ? chk.text.toLowerCase().includes(removedItem.label.toLowerCase()) : false;
      });
      return !removed;
    }).map((chk) => {
      const matchedItem = nextItems.find(
        (i) => i.tier === 'CONFIRMED' && chk.text.toLowerCase().includes(i.label.toLowerCase())
      );
      if (matchedItem && !chk.isConfirmed) {
        return { ...chk, isConfirmed: true, text: `${matchedItem.label}: ${matchedItem.value}` };
      }
      return chk;
    }),
    ...patch.add_items.map((a) => ({
      id: `chk_${crypto.randomBytes(3).toString('hex')}`,
      text: `${a.label}: ${a.value}`,
      isConfirmed: true,
      completed: false
    }))
  ];

  const changedArr = [...changedIds];
  const hasMutations = changedArr.length > 0;

  const nextBriefData = auditPayloadSchema.parse({
    ...project.briefData,
    items: nextItems,
    checklist: updatedChecklist,
    questions: updatedQuestions,
    explicitExclusions: [...(project.briefData.explicitExclusions ?? []), ...addedExclusions],
    acceptanceCriteria: nextAcceptance,
    collisions: linted.collisions,
    rubricCoverage: linted.rubricCoverage,
    readinessBreakdown: linted.readinessBreakdown
  });

  return {
    mode: 'draft_patch',
    assistantContent: patch.chat_reply_summary,
    classification: patch.classification,
    changedIds: changedArr,
    nextRawMessage: combinedRawMessage,
    nextBriefData,
    incrementVersion: hasMutations,
    newProvenance: newProv
  };
}
