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

export type ChatIntent = 'chat_qa' | 'brief_update' | 'scope_guard';

const GREETING_ACK_REGEX =
  /^(?:(?:hi+|hello+|hey+|helo+)(?:\s+there)?|yo|sup|hiya|good\s+(?:morning|afternoon|evening)|thanks?(?:\s+you)?|thx|ok(?:ay)?|got\s+it|cool|great|awesome|sounds\s+good|sure|nice|bye|goodbye)[!.?,\s]*$/i;

const WHATSAPP_EMAIL_PASTE_REGEX =
  /\[\d{1,2}:\d{2}(?:\s*(?:AM|PM))?\]|\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}|\b\d{1,2}:\d{2}\s*(?:AM|PM)\s*[-–]\s*[^:\n]+:|^(?:from|to|subject|sent|dear|hi\s+[a-z]+,|client\s*:|customer\s*:)/im;

const QA_QUESTION_START_REGEX =
  /^(?:what(?:'s|\s+is|\s+are|\s+did|\s+was|\s+should)?|why(?:'s|\s+is|\s+are)?|how(?:\s+should|\s+do|\s+can|\s+much|\s+many)?|who|when|which|where|is\s+there|are\s+there|do\s+we|did\s+we|can\s+you|could\s+you|would\s+you|please\s+(?:summarize|explain|list|tell|show|help)|summarize|explain|list\s+the|tell\s+me|show\s+me|help\s+me)\b/i;

const BRIEF_EDIT_COMMAND_REGEX =
  /^(?:please\s+)?(?:exclude|remove|delete|drop|add|set|shift|move|change|update|rename)\b/i;

const INTENT_CLASSIFIER_SCHEMA = z.object({
  intent: z.enum(['chat_qa', 'brief_update', 'scope_guard'])
});

export async function classifyMessageIntent(input: {
  content: string;
  project: WorkspaceProject;
  sourceType: MessageSourceType;
  applyChangeOrder?: boolean;
  runner: StreamingTextRunner;
  useLlm?: boolean;
}): Promise<ChatIntent> {
  const { content, project, sourceType, applyChangeOrder, runner, useLlm } = input;
  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);

  if (applyChangeOrder) {
    return isLocked ? 'scope_guard' : 'brief_update';
  }
  if (sourceType === 'ocr' || sourceType === 'dictate') {
    return isLocked ? 'scope_guard' : 'brief_update';
  }

  const trimmed = content.trim();
  if (GREETING_ACK_REGEX.test(trimmed)) {
    return 'chat_qa';
  }

  if (WHATSAPP_EMAIL_PASTE_REGEX.test(trimmed)) {
    return isLocked ? 'scope_guard' : 'brief_update';
  }

  if (BRIEF_EDIT_COMMAND_REGEX.test(trimmed) && !trimmed.endsWith('?')) {
    return isLocked ? 'scope_guard' : 'brief_update';
  }

  const looksLikeQuestion =
    QA_QUESTION_START_REGEX.test(trimmed) ||
    (trimmed.endsWith('?') && trimmed.length < 180 && !/\b(?:can you also|please add|we also need)\b/i.test(trimmed));

  if (looksLikeQuestion) {
    return 'chat_qa';
  }

  if ((useLlm ?? Boolean(env.ADAPTION_API_KEY)) && trimmed.length < 240) {
    try {
      const raw = await runner.generateText({
        model: env.ADAPTION_MODEL,
        temperature: 0,
        reasoningEffort: 'none',
        systemInstruction: `Classify the user's message in a scoping workspace (project status: ${
          isLocked ? 'locked' : 'draft'
        }).
Return JSON ONLY: {"intent":"chat_qa"|"brief_update"|"scope_guard"}.
- "chat_qa": greetings, small talk, or questions/advice about the brief (e.g. "what's missing?", "summarize risks", "what did we exclude?", "how should I reply?").
- "brief_update": pasted client requirements/emails/WhatsApp messages or instructions to edit the draft brief.
- "scope_guard": ONLY when project status is locked AND the message is a pasted client request/change ask.`,
        input: trimmed,
        textFormat: { type: 'json_object' }
      });
      const cleaned = raw
        .trim()
        .replace(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i, '$1')
        .trim();
      const parsed = INTENT_CLASSIFIER_SCHEMA.safeParse(JSON.parse(cleaned));
      if (parsed.success) {
        if (parsed.data.intent === 'scope_guard' && !isLocked) return 'brief_update';
        if (parsed.data.intent === 'brief_update' && isLocked) return 'scope_guard';
        return parsed.data.intent;
      }
    } catch {
      // Fall through to deterministic heuristic
    }
  }

  if (trimmed.length < 18 && !/\d/.test(trimmed)) {
    return 'chat_qa';
  }
  return isLocked ? 'scope_guard' : 'brief_update';
}

function buildDeterministicQaReply(content: string, project: WorkspaceProject): string {
  const trimmed = content.trim();
  const { briefData } = project;
  const confirmed = briefData.items.filter((i) => i.tier === 'CONFIRMED');
  const openItems = briefData.items.filter((i) => i.tier !== 'CONFIRMED');
  const openCollisions = (briefData.collisions ?? []).filter((c) => c.status === 'open');
  const exclusions = briefData.explicitExclusions ?? [];
  const score = briefData.readinessBreakdown?.finalScore ?? 0;

  if (GREETING_ACK_REGEX.test(trimmed)) {
    if (briefData.items.length === 0) {
      return `Hi! I'm ready to help with "${project.title}" (v${project.version}). Paste a client email or WhatsApp thread, dictate a note, or upload a file to build your verified scope brief.`;
    }
    return `Hi! "${project.title}" is currently at v${project.version} (${project.status === 'locked' ? 'Locked' : 'Draft'}, ${score}% readiness with ${confirmed.length} confirmed and ${openItems.length} open items). Ask me anything about the brief or paste a new client message.`;
  }

  if (/\b(exclud|out of scope)\b/i.test(trimmed)) {
    if (exclusions.length === 0) {
      return `No explicit exclusions are recorded on "${project.title}" yet. You can add them anytime (for example: "Exclude automated shipping tax").`;
    }
    return `Explicit exclusions on "${project.title}":\n${exclusions.map((e) => `- ${e.text} [${e.origin}]`).join('\n')}`;
  }

  if (/\b(miss(?:ing)?|unclear|open|left|remain(?:ing)?|need(?:ed)?|gaps?|questions?)\b/i.test(trimmed)) {
    if (briefData.items.length === 0) {
      return `"${project.title}" doesn't have any extracted requirements yet. Paste a client request first and I'll identify what's confirmed vs missing.`;
    }
    if (openItems.length === 0 && openCollisions.length === 0) {
      return `All ${confirmed.length} extracted scope items on "${project.title}" are confirmed, with zero open collisions.`;
    }
    const parts: string[] = [];
    if (openItems.length > 0) {
      parts.push(
        `Still To Be Confirmed (${openItems.length}):\n${openItems
          .map((i) => `- ${i.label} (${i.tier})`)
          .join('\n')}`
      );
    }
    if (openCollisions.length > 0) {
      parts.push(
        `Open Collisions (${openCollisions.length}):\n${openCollisions
          .map((c) => `- [${c.severity}] ${c.title}`)
          .join('\n')}`
      );
    }
    return parts.join('\n\n');
  }

  if (/\b(readiness|score|percent|%)\b/i.test(trimmed)) {
    const bd = briefData.readinessBreakdown;
    if (!bd) return `Readiness on "${project.title}" is ${score}%.`;
    return `Readiness is ${bd.finalScore}%: ${bd.confirmedCount} confirmed, ${bd.unclearCount} unclear, ${bd.missingCount} missing (base ${bd.basePercent}%${bd.openCriticalCount > 0 ? `, -${15 * bd.openCriticalCount}% critical collision penalty` : ''}${bd.openWarningCount > 0 ? `, -${5 * bd.openWarningCount}% warning penalty` : ''}).`;
  }

  if (briefData.items.length === 0) {
    return `"${project.title}" is currently empty. Paste a client message, dictate, or attach a document whenever you're ready to extract scope.`;
  }

  return `"${project.title}" (v${project.version}, ${score}% ready) has ${confirmed.length} confirmed item${confirmed.length === 1 ? '' : 's'} (${confirmed.slice(0, 4).map((i) => i.label).join(', ') || 'none'}) and ${openItems.length} open item${openItems.length === 1 ? '' : 's'} still To be confirmed.`;
}

async function answerBriefQa(input: {
  content: string;
  project: WorkspaceProject;
  recentMessages: WorkspaceMessage[];
  runner: StreamingTextRunner;
  useLlm?: boolean;
}): Promise<string> {
  const { content, project, recentMessages, runner, useLlm } = input;
  const trimmed = content.trim();
  if (GREETING_ACK_REGEX.test(trimmed)) {
    return buildDeterministicQaReply(trimmed, project);
  }

  if (!(useLlm ?? Boolean(env.ADAPTION_API_KEY))) {
    return buildDeterministicQaReply(trimmed, project);
  }

  try {
    const bd = project.briefData;
    const context = {
      title: project.title,
      status: project.status,
      version: project.version,
      projectType: bd.projectType ?? 'GENERAL',
      readiness: bd.readinessBreakdown ?? null,
      confirmedItems: bd.items
        .filter((i) => i.tier === 'CONFIRMED')
        .map((i) => ({ label: i.label, value: i.value, quote: i.verbatimQuote })),
      openItems: bd.items
        .filter((i) => i.tier !== 'CONFIRMED')
        .map((i) => ({ label: i.label, tier: i.tier, value: i.value })),
      openCollisions: (bd.collisions ?? [])
        .filter((c) => c.status === 'open')
        .map((c) => ({ severity: c.severity, title: c.title, description: c.description })),
      explicitExclusions: (bd.explicitExclusions ?? []).map((e) => e.text),
      recentTurns: recentMessages.slice(-8).map((m) => ({ role: m.role, content: m.content.slice(0, 400) }))
    };

    const reply = await runner.generateText({
      model: env.ADAPTION_MODEL,
      temperature: 0.2,
      reasoningEffort: 'none',
      systemInstruction: `You are BriefReady's concise scoping assistant.
Answer the user's question conversationally using ONLY the provided project brief data.
STRICT ZERO-FABRICATION RULE: Never invent deliverables, budgets, dates, or assumptions not present in the brief context. Clearly state what is still "To be confirmed" when relevant. Keep your reply concise and practical.`,
      input: JSON.stringify({ question: trimmed, projectContext: context })
    });
    const cleaned = reply.trim();
    return cleaned || buildDeterministicQaReply(trimmed, project);
  } catch {
    return buildDeterministicQaReply(trimmed, project);
  }
}

export interface ContinuousChatResult {
  mode: 'initial_audit' | 'draft_patch' | 'locked_scope_guard' | 'chat_qa';
  intent: ChatIntent;
  didUpdateBrief: boolean;
  assistantContent: string;
  classification:
    | 'initial_request'
    | 'client_followup'
    | 'freelancer_edit'
    | 'exclusion_note'
    | 'reminder'
    | 'scope_creep'
    | 'chat_qa';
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
  const useLlm = Boolean(env.ADAPTION_API_KEY || input.llmRunner);
  const outLang = input.outputLanguage ?? project.outputLanguage;
  const nfcContent = content.normalize('NFC').trim();
  const now = new Date().toISOString();

  // Intent Router: chat_qa vs brief_update vs scope_guard
  const intent = await classifyMessageIntent({
    content: nfcContent,
    project,
    sourceType,
    applyChangeOrder: input.applyChangeOrder,
    runner,
    useLlm
  });

  if (intent === 'chat_qa') {
    const assistantContent = await answerBriefQa({
      content: nfcContent,
      project,
      recentMessages,
      runner,
      useLlm
    });
    return {
      mode: 'chat_qa',
      intent: 'chat_qa',
      didUpdateBrief: false,
      assistantContent,
      classification: 'chat_qa',
      changedIds: [],
      nextBriefData: project.briefData,
      incrementVersion: false,
      newProvenance: []
    };
  }

  // MODE C: Baseline is Locked -> Scope Creep Guard inline in chat
  if (intent === 'scope_guard' || project.status === 'locked' || project.briefData.isLocked) {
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
        intent: 'scope_guard',
        didUpdateBrief: addedItems.length > 0,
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
      intent: 'scope_guard',
      didUpdateBrief: false,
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
        intent: 'chat_qa',
        didUpdateBrief: false,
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
      intent: 'brief_update',
      didUpdateBrief: true,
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
  if (useLlm) {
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
5. Use category "TECHNICAL" ONLY when the message explicitly specifies tech stack, frameworks, CMS, hosting, APIs, databases, integrations, or performance/security constraints. Never invent or mark technical requirements as missing.
6. If newMessage contains "[Visual Observations]" from an attached screenshot, only promote explicitly stated requirements to CONFIRMED; keep unverified visual/design observations as reference details.
7. Do NOT fabricate facts missing from the message.
8. Output valid JSON strictly conforming to this schema: ${JSON.stringify(jsonSchema)}`,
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
    intent: 'brief_update',
    didUpdateBrief: hasMutations,
    assistantContent: patch.chat_reply_summary,
    classification: patch.classification,
    changedIds: changedArr,
    nextRawMessage: combinedRawMessage,
    nextBriefData,
    incrementVersion: hasMutations,
    newProvenance: newProv
  };
}
