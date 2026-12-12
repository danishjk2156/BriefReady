import crypto from 'node:crypto';
import { z } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  formattedDocumentSchema,
  type BriefDetail,
  type ClarifyingQuestion,
  type FormattedBriefItem,
  type FormattedDocument,
  type VerifiedAuditItem
} from '../schemas/audit.schema.js';
import type { ClarityReceiptEntry, WorkspaceProject } from '../schemas/project.schema.js';
import type {
  ClarityFlaggedField,
  NormalizedClarityAnswer
} from '../schemas/clarity.schema.js';
import {
  defaultAdaptionClient,
  type StreamingTextRunner
} from './adaptionClient.js';
import {
  defaultProjectRepository,
  type ClarityGetResult,
  type ClaritySubmitMeta,
  type ClaritySubmitResult,
  type ProjectRepository
} from './project.repository.js';
import {
  enrichAnswersWithEnglishGloss
} from './clarityTranslation.service.js';
import {
  cascadeResolveOverlappingDimensionItems,
  selectOpenQuestionsForBrief
} from './readinessAndLinter.js';
export { cascadeResolveOverlappingDimensionItems };
import { verifyQuoteMatch } from './substringVerifier.js';

const VAGUE_ANSWER_REGEX =
  /^(?:tbd|asap|later|soon|not sure|unsure|maybe|unknown|idk|n\/a|na|pending|we'?ll see|to be decided|to be confirmed|anything|whatever)$/i;

export function prepareClarityQuestionList(
  items: VerifiedAuditItem[],
  questions: ClarifyingQuestion[],
  collisions: BriefDetail['collisions'] = []
): ClarifyingQuestion[] {
  const baseQuestions = selectOpenQuestionsForBrief(items, questions);
  const openCollisions = (collisions ?? []).filter(
    (c) => c.status === 'open' && c.type !== 'UNVERIFIABLE_DONE'
  );
  const collisionQuestions: ClarifyingQuestion[] = openCollisions
    .filter((c) => !baseQuestions.some((q) => q.collisionId === c.id))
    .map((col) => ({
      id: `q_col_${col.id.slice(0, 12)}`,
      itemId: col.clauseAId,
      priority: 'HIGH',
      question: `Resolve trade-off: ${col.title}`,
      quotedContext: col.clauseAQuote ?? col.clauseBQuote ?? null,
      inputType: 'option_pills',
      options: [
        col.optionA ?? 'Option A: Prioritize original timeline & trim scope',
        col.optionB ?? 'Option B: Keep full scope & adjust launch date'
      ],
      whyItMatters: col.description,
      optionA: col.optionA ?? 'Option A: Prioritize original timeline & trim scope',
      optionB: col.optionB ?? 'Option B: Keep full scope & adjust launch date',
      collisionId: col.id
    }));

  const mergedQuestions = [...collisionQuestions, ...baseQuestions];
  if (mergedQuestions.length === 0) {
    throw new AppError(
      400,
      'NO_OPEN_QUESTIONS',
      'All scope items are already confirmed; no Clarity Link questions remain.'
    );
  }
  return mergedQuestions;
}

export async function fetchClarityLink(
  token: string,
  repo: ProjectRepository = defaultProjectRepository
): Promise<ClarityGetResult> {
  return repo.getClarityLink(token);
}

const CUSTOM_CHECK_SCHEMA = z.object({
  flagged: z.array(
    z.object({
      questionId: z.string().min(1),
      reason: z.string().min(1)
    })
  )
});

async function verifyCustomClarityAnswers(
  answers: NormalizedClarityAnswer[],
  questions: ClarifyingQuestion[],
  baselineItems: VerifiedAuditItem[],
  llmRunner: StreamingTextRunner,
  useLlmCheck: boolean = false
): Promise<ClarityFlaggedField[]> {
  const questionById = new Map(questions.map((q) => [q.id, q]));
  const questionByItem = new Map(questions.map((q) => [q.itemId, q]));
  const flagged: ClarityFlaggedField[] = [];
  const candidatesForLlm: Array<{
    questionId: string;
    itemId: string;
    question: string;
    answer: string;
  }> = [];

  for (const ans of answers) {
    if (ans.delegatedToFreelancer) continue;

    const q = ans.questionId
      ? questionById.get(ans.questionId)
      : ans.itemId
        ? questionByItem.get(ans.itemId)
        : undefined;
    if (!q) continue;

    const trimmed = ans.answer.trim();
    const isCustomOrText = ans.isCustom || q.inputType === 'text';
    if (!isCustomOrText) continue;

    if (VAGUE_ANSWER_REGEX.test(trimmed)) {
      flagged.push({
        questionId: q.id,
        itemId: q.itemId,
        reason: `"${trimmed}" is still ambiguous — please enter a concrete date, number, or clear choice.`
      });
      continue;
    }

    if (trimmed.length < 3 && !/^\d+$/.test(trimmed)) {
      flagged.push({
        questionId: q.id,
        itemId: q.itemId,
        reason: 'Please provide a specific answer (at least 3 characters or a clear count).'
      });
      continue;
    }

    candidatesForLlm.push({
      questionId: q.id,
      itemId: q.itemId,
      question: q.question,
      answer: trimmed
    });
  }

  if (flagged.length > 0 || candidatesForLlm.length === 0 || !useLlmCheck) {
    return flagged;
  }

  // Optional LLM contradiction/vagueness re-check when API key is configured
  if (env.ADAPTION_API_KEY) {
    try {
      const confirmedContext = baselineItems
        .filter((i) => i.tier === 'CONFIRMED')
        .map((i) => `${i.label}: ${i.value}`);
      const raw = await llmRunner.generateText({
        model: env.ADAPTION_MODEL,
        temperature: 0.1,
        reasoningEffort: 'none',
        systemInstruction:
          'Check each custom client answer against confirmed project clauses. Flag ONLY if the answer is still vague/non-committal ("soon", "later", "TBD") or directly contradicts a confirmed clause. Return JSON ONLY: {"flagged":[{"questionId":"...","reason":"..."}]}. Return {"flagged":[]} when valid.',
        input: JSON.stringify({
          confirmedContext,
          customAnswers: candidatesForLlm
        }),
        textFormat: { type: 'json_object' }
      });
      const cleaned = raw
        .trim()
        .replace(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i, '$1')
        .trim();
      const parsed = CUSTOM_CHECK_SCHEMA.safeParse(JSON.parse(cleaned));
      if (parsed.success) {
        for (const f of parsed.data.flagged) {
          const match = candidatesForLlm.find((c) => c.questionId === f.questionId);
          if (match) {
            flagged.push({
              questionId: match.questionId,
              itemId: match.itemId,
              reason: f.reason
            });
          }
        }
      }
    } catch {
      // Fall back silently to deterministic vagueness check when LLM is offline/mocked
    }
  }

  return flagged;
}

function buildDeterministicFormattedDocument(input: {
  project: WorkspaceProject;
  receipt: ClarityReceiptEntry[];
  signerName: string | null;
  signerRole: string | null;
  submittedAt: string;
}): FormattedDocument {
  const { project, receipt, signerName, signerRole, submittedAt } = input;
  const brief = project.briefData;
  const confirmed = brief.items.filter((i) => i.tier === 'CONFIRMED');
  const open = brief.items.filter((i) => i.tier !== 'CONFIRMED');

  const toFormattedItem = (item: VerifiedAuditItem): FormattedBriefItem => ({
    label: item.label,
    detail:
      item.value.trim().toLowerCase() === 'to be confirmed'
        ? item.translatedGloss || item.verbatimQuote || 'To be confirmed'
        : item.value,
    isClientDelegated: item.confirmationState === 'CLIENT_DELEGATED',
    quote: item.verbatimQuote ?? null
  });

  const technicalRequirements = confirmed
    .filter((i) => i.category === 'TECHNICAL')
    .map(toFormattedItem);

  const deliverablesAndTimeline = confirmed
    .filter((i) => i.category === 'DELIVERABLE' || i.category === 'DATE')
    .map(toFormattedItem);

  const otherConfirmed = confirmed.filter(
    (i) => i.category !== 'TECHNICAL' && i.category !== 'DELIVERABLE' && i.category !== 'DATE'
  );

  const featuresAndDesign = otherConfirmed.filter(
    (i) => i.category === 'FEATURE' || i.category === 'DESIGN'
  );
  const constraintsAndResp = otherConfirmed.filter(
    (i) => i.category !== 'FEATURE' && i.category !== 'DESIGN'
  );

  const confirmedScopeGroups = [
    ...(featuresAndDesign.length > 0
      ? [{ groupTitle: 'Features & Design Direction', items: featuresAndDesign.map(toFormattedItem) }]
      : []),
    ...(constraintsAndResp.length > 0
      ? [
          {
            groupTitle: 'Constraints, Ownership & Guardrails',
            items: constraintsAndResp.map(toFormattedItem)
          }
        ]
      : [])
  ];

  const objectiveSnippet = project.rawMessage?.trim()
    ? project.rawMessage.trim().split(/(?<=[.!?])\s+/).slice(0, 2).join(' ')
    : `${project.title} scope baseline with ${confirmed.length} confirmed requirement${confirmed.length === 1 ? '' : 's'}.`;

  return {
    executiveSummary: objectiveSnippet,
    confirmedScopeGroups,
    technicalRequirements,
    deliverablesAndTimeline,
    explicitExclusions: (brief.explicitExclusions ?? []).map((e) => e.text),
    remainingOpenDecisions: open.map(toFormattedItem),
    clientSignOff:
      signerName || receipt.length > 0
        ? {
            signerName,
            signerRole,
            submittedAt,
            summaryNote: `${receipt.length} clarification${receipt.length === 1 ? '' : 's'} confirmed via Clarity Link.`
          }
        : null,
    synthesizedAt: new Date().toISOString()
  };
}

export async function synthesizeFormattedBriefDocument(input: {
  project: WorkspaceProject;
  receipt: ClarityReceiptEntry[];
  signerName: string | null;
  signerRole: string | null;
  submittedAt: string;
  llmRunner?: StreamingTextRunner;
}): Promise<FormattedDocument> {
  const fallback = buildDeterministicFormattedDocument(input);
  const runner = input.llmRunner ?? defaultAdaptionClient;
  if (!env.ADAPTION_API_KEY) {
    return fallback;
  }

  try {
    const brief = input.project.briefData;
    const raw = await runner.generateText({
      model: env.ADAPTION_MODEL,
      temperature: 0.1,
      reasoningEffort: 'none',
      systemInstruction: `You are BriefReady's Zero-Fabrication Document Formatter.
Reformat and organize the confirmed brief_data and submitted Clarity Link answers into a clean, readable JSON document.
STRICT ZERO-FABRICATION CONSTRAINTS:
1. ONLY reformat, group logically, and polish phrasing from the provided items, exclusions, and Clarity Link receipt.
2. NEVER invent features, numbers, dates, prices, tech stack details, or assumptions not present in the input.
3. Preserve "isClientDelegated": true whenever an item has confirmationState === "CLIENT_DELEGATED".
4. If there are NO items with category === "TECHNICAL", set "technicalRequirements" to [].
5. Return valid JSON ONLY matching:
{
  "executiveSummary": "string",
  "confirmedScopeGroups": [{ "groupTitle": "string", "items": [{ "label": "string", "detail": "string", "isClientDelegated": false, "quote": "string|null" }] }],
  "technicalRequirements": [{ "label": "string", "detail": "string", "isClientDelegated": false, "quote": "string|null" }],
  "deliverablesAndTimeline": [{ "label": "string", "detail": "string", "isClientDelegated": false, "quote": "string|null" }],
  "explicitExclusions": ["string"],
  "remainingOpenDecisions": [{ "label": "string", "detail": "string", "isClientDelegated": false, "quote": "string|null" }],
  "clientSignOff": { "signerName": "string|null", "signerRole": "string|null", "submittedAt": "string|null", "summaryNote": "string|null" }
}`,
      input: JSON.stringify({
        title: input.project.title,
        rawObjective: input.project.rawMessage.slice(0, 1200),
        items: brief.items.map((i) => ({
          category: i.category,
          label: i.label,
          value: i.value,
          tier: i.tier,
          confirmationState: i.confirmationState ?? 'UNDECIDED',
          verbatimQuote: i.verbatimQuote
        })),
        explicitExclusions: (brief.explicitExclusions ?? []).map((e) => e.text),
        clarityReceipt: input.receipt.map((r) => ({
          question: r.question,
          answer: r.englishGloss ?? r.answer
        })),
        signerName: input.signerName,
        signerRole: input.signerRole,
        submittedAt: input.submittedAt
      }),
      textFormat: { type: 'json_object' }
    });

    const cleaned = raw
      .trim()
      .replace(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i, '$1')
      .trim();
    const parsed = formattedDocumentSchema.safeParse({
      ...JSON.parse(cleaned),
      synthesizedAt: new Date().toISOString()
    });
    if (parsed.success) {
      // Enforce zero-fabrication guard on technicalRequirements when none exist in briefData
      const hasTechItems = brief.items.some((i) => i.category === 'TECHNICAL');
      return {
        ...parsed.data,
        technicalRequirements: hasTechItems ? parsed.data.technicalRequirements : []
      };
    }
  } catch {
    // Fall back deterministically if LLM is offline/mocked or returns malformed JSON
  }

  return fallback;
}

export async function submitClarityLinkAnswers(
  token: string,
  answers: NormalizedClarityAnswer[],
  repo: ProjectRepository = defaultProjectRepository,
  llmRunner: StreamingTextRunner = defaultAdaptionClient,
  meta?: ClaritySubmitMeta
): Promise<ClaritySubmitResult> {
  const current = await repo.getClarityLink(token);
  if (current.status === 'SUBMITTED') {
    throw new AppError(
      409,
      'LINK_ALREADY_SUBMITTED',
      'This Clarity Link has already been submitted and closed as a read-only receipt.'
    );
  }

  if (current.linkType === 'change_order') {
    return repo.submitClarityAnswers(token, answers, meta);
  }

  const flaggedFields = await verifyCustomClarityAnswers(
    answers,
    current.questions,
    [],
    llmRunner,
    Boolean(meta?.verifyCustomWithLlm)
  );
  if (flaggedFields.length > 0) {
    return {
      status: 'needs_clarification',
      briefId: current.briefId ?? '',
      flaggedFields
    };
  }

  const enriched = await enrichAnswersWithEnglishGloss(
    answers,
    current.questions,
    current.translations,
    llmRunner
  );

  const result = await repo.submitClarityAnswers(token, enriched, meta);

  if (result.status === 'SUBMITTED' && repo.updateFormattedDocument) {
    await repo.updateFormattedDocument(result.briefId, (proj) =>
      synthesizeFormattedBriefDocument({
        project: proj,
        receipt: result.receipt ?? [],
        signerName: result.signerName ?? null,
        signerRole: result.signerRole ?? null,
        submittedAt: result.submittedAt ?? new Date().toISOString(),
        llmRunner
      })
    );
  }

  return result;
}

const REPLY_SYNC_LLM_SCHEMA = z.object({
  updates: z.array(
    z.object({
      itemId: z.string().min(1),
      newValue: z.string().min(1),
      clientQuote: z.string().min(1)
    })
  ),
  resolvedCollisionIds: z.array(z.string()).optional().default([])
});

export interface ReplySyncProposal {
  proposedItemUpdates: Array<{
    itemId: string;
    label: string;
    previousValue: string;
    newValue: string;
    verbatimQuote: string;
    matchStatus: 'exact' | 'normalized' | 'paraphrased';
  }>;
  resolvedQuestionIds: string[];
  resolvedCollisionIds: string[];
  summary: string;
}

export async function syncClientReplyToProposal(
  brief: BriefDetail,
  replyText: string,
  llmRunner: StreamingTextRunner = defaultAdaptionClient
): Promise<ReplySyncProposal> {
  const nfcReply = replyText.normalize('NFC');
  const unresolved = brief.items.filter((i) => i.tier !== 'CONFIRMED');
  const openCollisions = (brief.collisions ?? []).filter((c) => c.status === 'open');

  let updates: Array<{ itemId: string; newValue: string; clientQuote: string }> = [];
  let resolvedCollisionIds: string[] = [];

  if (env.ADAPTION_API_KEY && unresolved.length > 0) {
    try {
      const raw = await llmRunner.generateText({
        model: env.ADAPTION_MODEL,
        temperature: 0.1,
        reasoningEffort: 'none',
        systemInstruction:
          'Map explicit answers in clientReply ONLY to unresolved items listed. Copy an exact contiguous substring into "clientQuote". Do not fabricate answers. Return JSON ONLY: {"updates":[{"itemId":"...","newValue":"...","clientQuote":"..."}],"resolvedCollisionIds":[]}.',
        input: JSON.stringify({
          unresolvedItems: unresolved.map((i) => ({ id: i.id, label: i.label, category: i.category })),
          openCollisions: openCollisions.map((c) => ({ id: c.id, title: c.title })),
          clientReply: nfcReply
        }),
        textFormat: { type: 'json_object' }
      });
      const cleaned = raw
        .trim()
        .replace(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i, '$1')
        .trim();
      const parsed = REPLY_SYNC_LLM_SCHEMA.safeParse(JSON.parse(cleaned));
      if (parsed.success) {
        updates = parsed.data.updates;
        resolvedCollisionIds = parsed.data.resolvedCollisionIds;
      }
    } catch {
      // Deterministic clause fallback below
    }
  }

  if (updates.length === 0) {
    const clauses = nfcReply
      .split(/[.\n;]+/)
      .map((c) => c.trim())
      .filter((c) => c.length >= 4);
    for (const item of unresolved) {
      const labelWords = `${item.label} ${item.category}`
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 3);
      for (const clause of clauses) {
        const lower = clause.toLowerCase();
        const hit =
          labelWords.some((w) => lower.includes(w)) ||
          (item.category === 'DATE' && /\b20\d{2}-\d{2}-\d{2}\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i.test(lower)) ||
          (/budget/i.test(item.label) && /[$₹€£]\s*\d+/.test(clause)) ||
          (/revision/i.test(item.label) && /\b\d+\s*(round|revision)/i.test(lower));
        if (hit) {
          updates.push({
            itemId: item.id,
            newValue: clause,
            clientQuote: clause
          });
          break;
        }
      }
    }
  }

  const itemById = new Map(brief.items.map((i) => [i.id, i]));
  const proposedItemUpdates: ReplySyncProposal['proposedItemUpdates'] = [];
  for (const u of updates) {
    const item = itemById.get(u.itemId);
    if (!item) continue;
    const match = verifyQuoteMatch(nfcReply, u.clientQuote);
    if (!match.offset || !match.matchStatus) continue;
    proposedItemUpdates.push({
      itemId: item.id,
      label: item.label,
      previousValue: item.value,
      newValue: u.newValue.trim(),
      verbatimQuote:
        match.matchStatus === 'paraphrased'
          ? u.clientQuote
          : nfcReply.slice(match.offset.start, match.offset.end),
      matchStatus: match.matchStatus
    });
  }

  const updatedIds = new Set(proposedItemUpdates.map((p) => p.itemId));
  const resolvedQuestionIds = brief.questions
    .filter((q) => updatedIds.has(q.itemId))
    .map((q) => q.id);

  return {
    proposedItemUpdates,
    resolvedQuestionIds,
    resolvedCollisionIds,
    summary:
      proposedItemUpdates.length > 0
        ? `Matched ${proposedItemUpdates.length} verified client clarification${proposedItemUpdates.length > 1 ? 's' : ''} ready to apply.`
        : 'No clear resolutions detected yet. Ensure the reply states concrete values (dates, budgets, counts, or owners).'
  };
}

export function createDraftId(): string {
  return `drf_${crypto.randomBytes(4).toString('hex')}`;
}
