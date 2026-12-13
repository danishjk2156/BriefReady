import crypto from 'node:crypto';
import { z } from 'zod';
import { env } from '../config/env.js';
import {
  auditCategorySchema,
  auditPayloadSchema,
  questionInputTypeSchema,
  questionPrioritySchema,
  referenceIntentSchema,
  sourceTagSchema,
  type AuditPayload,
  type BriefDetail,
  type ClarifyingQuestion,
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
import {
  hasReferenceIntent,
  parseVisionReferenceBlocks
} from './attachment.service.js';
import { evaluateScopeDiff } from './scopeGuard.service.js';
import {
  cascadeResolveOverlappingDimensionItems,
  evaluateRubricAndLint,
  getPrimaryRubricDimensionForItem
} from './readinessAndLinter.js';
import { verifyQuoteMatch } from './substringVerifier.js';
import {
  buildUrlReferenceOptionPills,
  extractReferenceUrls,
  formatInspectedReferenceUrlBlocks,
  inspectReferenceUrls,
  type InspectReferenceUrlsOptions,
  type UrlReferenceSummary
} from './urlReference.service.js';
import {
  hasUnlinkedBrandReference,
  inspectMessageUrlsWithObjective,
  type UrlReaderOptions,
  type UrlReferenceArtifact
} from './urlReader.service.js';

export const draftPatchOutputSchema = z.object({
  classification: z.enum([
    'client_followup',
    'freelancer_edit',
    'exclusion_note',
    'reminder'
  ]),
  reference_intent: referenceIntentSchema.optional().default('none'),
  add_items: z
    .array(
      z.object({
        category: auditCategorySchema,
        label: z.string().min(1),
        value: z.string().min(1),
        tier: z.enum(['CONFIRMED', 'UNCLEAR']).optional().default('CONFIRMED'),
        verbatim_quote: z.string().nullable().optional().default(null),
        provenance_source: sourceTagSchema.optional()
      })
    )
    .optional()
    .default([]),
  update_items: z
    .array(
      z.object({
        item_id: z.string().min(1),
        new_value: z.string().min(1),
        tier: z.enum(['CONFIRMED', 'UNCLEAR']).optional().default('CONFIRMED'),
        verbatim_quote: z.string().nullable().optional().default(null),
        provenance_source: sourceTagSchema.optional()
      })
    )
    .optional()
    .default([]),
  add_questions: z
    .array(
      z.object({
        item_id: z.string().min(1),
        priority: questionPrioritySchema.optional().default('MEDIUM'),
        question: z.string().min(1),
        quoted_context: z.string().nullable().optional().default(null),
        input_type: questionInputTypeSchema.optional().default('option_pills'),
        options: z.array(z.string().min(1)).nullable().optional().default(null)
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

  const addItems: DraftPatchOutput['add_items'] = [];
  const updateItems: DraftPatchOutput['update_items'] = [];
  const removeItemIds: string[] = [];
  const resolveCollisionIds: string[] = [];
  const unresolved = project.briefData.items.filter((i) => i.tier !== 'CONFIRMED');

  const visualStyleMatch =
    /\[Visual Style Summary\]\s*([\s\S]*?)(?=\n\[Attached Screenshot|\n---|$)/i.exec(trimmed) ??
    /\[Visual Observations\]\s*([\s\S]*?)(?=\n\[Attached Screenshot|\n---|$)/i.exec(trimmed);
  if (visualStyleMatch?.[1]?.trim()) {
    const summary = visualStyleMatch[1].trim();
    const taggedValue = `[Screenshot Reference] ${summary}`;
    const openDesignItem = unresolved.find(
      (i) => i.category === 'DESIGN' || getPrimaryRubricDimensionForItem(i) === 'design'
    );
    if (openDesignItem) {
      updateItems.push({
        item_id: openDesignItem.id,
        new_value: taggedValue,
        tier: 'CONFIRMED',
        verbatim_quote: summary
      });
    } else {
      addItems.push({
        category: 'DESIGN',
        label: 'Design style / inspiration',
        value: taggedValue,
        tier: 'CONFIRMED',
        verbatim_quote: summary
      });
    }
  }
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
        tier: 'CONFIRMED',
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
          tier: 'CONFIRMED',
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
    addItems.length + updateItems.length + removeItemIds.length + exclusions.length + (approver ? 1 : 0);
  const summaryParts: string[] = [];
  if (addItems.length > 0) {
    summaryParts.push(`added ${addItems.length} scope item${addItems.length > 1 ? 's' : ''}`);
  }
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
    classification: exclusions.length > 0 ? 'exclusion_note' : updateItems.length > 0 || addItems.length > 0 ? 'client_followup' : 'reminder',
    reference_intent: 'none',
    add_items: addItems,
    update_items: updateItems,
    add_questions: [],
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

const DESIGN_BOUNDARY_NOTE =
  '(Visual direction only; interactive features visible in the reference are excluded unless listed in Deliverables.)';

const VAGUE_REFERENCE_QUESTION = 'What specifically should we take from this reference?';
const VAGUE_REFERENCE_OPTIONS = [
  'Visual style & colors',
  'Page layout & sections',
  'Specific features / actions',
  'Brand tone & copy',
  'General vibe only'
];

function extractClientInstructionText(nfcContent: string): string {
  const markerIdx = nfcContent.indexOf('[Attached Screenshot / Document Content]');
  const base = markerIdx >= 0 ? nfcContent.slice(0, markerIdx) : nfcContent;
  return base
    .replace(
      /(?:^|\n)\s*(?:\d+\.\s*)?\[(?:Extracted Text|Visual Style Summary|Observed UI & Actions|Visual Observations)\]\s*:?[\s\S]*?(?=\n\s*(?:\d+\.\s*)?\[|$)/gi,
      ''
    )
    .trim();
}

function tokenizeSignificant(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !['the', 'and', 'for', 'with', 'from', 'this', 'that', 'like', 'use', 'add'].includes(w));
}

function findMatchingOpenItem(
  openItems: VerifiedAuditItem[],
  candidate: { category: string; label: string; value: string }
): VerifiedAuditItem | undefined {
  if (candidate.category === 'DESIGN') {
    const openDesign = openItems.find(
      (i) => i.category === 'DESIGN' || getPrimaryRubricDimensionForItem(i) === 'design'
    );
    if (openDesign) return openDesign;
  }

  const candText = `${candidate.label} ${candidate.value}`.toLowerCase();
  const isPagesSections = /\b(page|pages|section|sections|layout|structure|navigation|navbar)\b/i.test(candText);
  if (isPagesSections) {
    const openPages = openItems.find(
      (i) =>
        getPrimaryRubricDimensionForItem(i) === 'features_pages' &&
        /\b(page|pages|section|sections|layout|structure|navigation|navbar)\b/i.test(`${i.label} ${i.value}`)
    );
    if (openPages) return openPages;
  }

  const candTokens = tokenizeSignificant(candidate.label);
  if (candTokens.length === 0) return undefined;

  return openItems.find((item) => {
    if (item.category !== candidate.category) return false;
    const itemLabelLower = item.label.toLowerCase();
    if (itemLabelLower === candidate.label.toLowerCase()) return true;
    const itemTokens = new Set(tokenizeSignificant(item.label));
    const overlap = candTokens.filter((t) => itemTokens.has(t)).length;
    return overlap >= Math.max(1, Math.min(candTokens.length, itemTokens.size));
  });
}

function enforceReferenceBoundariesAndDeduplicate(
  project: WorkspaceProject,
  nfcContent: string,
  rawPatch: DraftPatchOutput,
  urlSummaries: UrlReferenceSummary[] = []
): DraftPatchOutput {
  const blocks = parseVisionReferenceBlocks(nfcContent);
  const clientInstruction = extractClientInstructionText(nfcContent);
  const clientInstructionWithoutUrls = clientInstruction.replace(/\bhttps?:\/\/[^\s<>"'`]+/gi, '').trim();
  const clientTokens = new Set(tokenizeSignificant(clientInstructionWithoutUrls));
  const urlObservedText = urlSummaries
    .filter((s) => !s.error)
    .flatMap((s) => [...s.observedFeatures, ...s.observedSections])
    .join(', ');
  const combinedObservedText = [blocks.observedUiAndActions, urlObservedText].filter(Boolean).join(', ');
  const observedTokens = new Set(tokenizeSignificant(combinedObservedText));
  const urlPills = buildUrlReferenceOptionPills(urlSummaries);
  const openItems = project.briefData.items.filter((i) => i.tier !== 'CONFIRMED' && !i.superseded);

  let addItems = [...rawPatch.add_items];
  let updateItems = [...rawPatch.update_items];
  let addQuestions = [...rawPatch.add_questions];

  // 1. Deduplicate add_items against existing open items (update by ID instead of duplicating)
  const dedupedAddItems: DraftPatchOutput['add_items'] = [];
  for (const add of addItems) {
    const matchedOpen = findMatchingOpenItem(openItems, add);
    if (matchedOpen && !updateItems.some((u) => u.item_id === matchedOpen.id)) {
      updateItems.push({
        item_id: matchedOpen.id,
        new_value: add.value,
        tier: add.tier,
        verbatim_quote: add.verbatim_quote,
        provenance_source: add.provenance_source
      });
    } else {
      dedupedAddItems.push(add);
    }
  }
  addItems = dedupedAddItems;

  const isUnrequestedObservedFeature = (item: { category: string; label: string; value: string }): boolean => {
    if (!combinedObservedText || (item.category !== 'FEATURE' && item.category !== 'DELIVERABLE')) return false;
    const itemTokens = tokenizeSignificant(item.label);
    if (itemTokens.length === 0) return false;
    const appearsInObserved = itemTokens.some((t) => observedTokens.has(t));
    const appearsInClient = itemTokens.some((t) => clientTokens.has(t));
    return appearsInObserved && !appearsInClient;
  };

  // 2. Intent-specific Zero-Fabrication guards
  if (rawPatch.reference_intent === 'design_visual') {
    addItems = addItems.filter((a) => !(a.tier === 'CONFIRMED' && isUnrequestedObservedFeature(a)));
    updateItems = updateItems.map((u) => {
      const target = project.briefData.items.find((i) => i.id === u.item_id);
      if (target?.category === 'DESIGN' && u.tier === 'CONFIRMED' && !u.new_value.includes('Visual direction only')) {
        return { ...u, new_value: `${u.new_value.trim()} ${DESIGN_BOUNDARY_NOTE}` };
      }
      return u;
    });
    addItems = addItems.map((a) => {
      if (a.category === 'DESIGN' && a.tier === 'CONFIRMED' && !a.value.includes('Visual direction only')) {
        return { ...a, value: `${a.value.trim()} ${DESIGN_BOUNDARY_NOTE}` };
      }
      return a;
    });
  } else if (rawPatch.reference_intent === 'specific_feature_or_action') {
    addItems = addItems.filter((a) => !(a.tier === 'CONFIRMED' && isUnrequestedObservedFeature(a)));
  } else if (rawPatch.reference_intent === 'vague_reference') {
    const urlObservedSummary = urlSummaries
      .filter((s) => !s.error)
      .map((s) =>
        [
          s.title ? `${s.title} (${s.url})` : s.url,
          s.observedSections.length > 0 ? `Sections: ${s.observedSections.slice(0, 5).join(', ')}` : '',
          s.observedFeatures.length > 0 ? `Features: ${s.observedFeatures.join(', ')}` : ''
        ]
          .filter(Boolean)
          .join(' — ')
      )
      .filter(Boolean)
      .join('; ');
    const observedSummary =
      [
        blocks.visualStyleSummary && !/not applicable/i.test(blocks.visualStyleSummary)
          ? blocks.visualStyleSummary
          : '',
        blocks.observedUiAndActions && !/none visible/i.test(blocks.observedUiAndActions)
          ? `Observed: ${blocks.observedUiAndActions}`
          : '',
        urlObservedSummary
      ]
        .filter(Boolean)
        .join(' ')
        .trim() || 'Not visible in pasted text';

    // Never confirm scope from a vague reference
    addItems = addItems.map((a) => ({
      ...a,
      tier: 'UNCLEAR' as const,
      provenance_source: a.provenance_source ?? 'References Mentioned'
    }));
    updateItems = updateItems.map((u) => ({
      ...u,
      tier: 'UNCLEAR' as const,
      provenance_source: u.provenance_source ?? 'References Mentioned'
    }));

    const hasRefItem =
      addItems.some((a) => a.tier === 'UNCLEAR') || updateItems.some((u) => u.tier === 'UNCLEAR');
    if (!hasRefItem) {
      addItems.push({
        category: 'DESIGN',
        label: 'References Mentioned',
        value: observedSummary,
        tier: 'UNCLEAR',
        verbatim_quote: clientInstruction || null,
        provenance_source: 'References Mentioned'
      });
    }

    if (urlPills.length > 0) {
      addQuestions = [
        {
          item_id: '__pending_unclear_ref__',
          priority: 'HIGH',
          question: 'Is this what you want from this reference? Select the sections or features to include:',
          quoted_context: clientInstruction || null,
          input_type: 'option_pills',
          options: urlPills
        }
      ];
    } else if (addQuestions.length === 0) {
      addQuestions.push({
        item_id: '__pending_unclear_ref__',
        priority: 'HIGH',
        question: VAGUE_REFERENCE_QUESTION,
        quoted_context: clientInstruction || null,
        input_type: 'option_pills',
        options: VAGUE_REFERENCE_OPTIONS
      });
    }
  } else if (rawPatch.reference_intent === 'open_ended_etc') {
    addItems = addItems.filter((a) => !(a.tier === 'CONFIRMED' && isUnrequestedObservedFeature(a)));
    const hasUnclearEtc =
      addItems.some((a) => a.tier === 'UNCLEAR') || updateItems.some((u) => u.tier === 'UNCLEAR');
    if (!hasUnclearEtc) {
      addItems.push({
        category: 'FEATURE',
        label: 'Additional reference features (etc.)',
        value: 'To be confirmed',
        tier: 'UNCLEAR',
        verbatim_quote: clientInstruction || null
      });
    }
    if (urlPills.length > 0) {
      addQuestions = [
        {
          item_id: '__pending_unclear_etc__',
          priority: 'MEDIUM',
          question: 'Is this what you want from this reference? Select any additional sections or features to include:',
          quoted_context: clientInstruction || null,
          input_type: 'option_pills',
          options: urlPills
        }
      ];
    } else if (addQuestions.length === 0) {
      const observedItems = blocks.observedUiAndActions
        ? blocks.observedUiAndActions
            .split(/[,;\n]+/)
            .map((s) => s.trim())
            .filter((s) => s.length > 0 && !/none visible/i.test(s))
            .filter((s) => !tokenizeSignificant(s).some((t) => clientTokens.has(t)))
        : [];
      addQuestions.push({
        item_id: '__pending_unclear_etc__',
        priority: 'MEDIUM',
        question: 'Which additional items from this reference should be included beyond what you already named?',
        quoted_context: clientInstruction || null,
        input_type: 'option_pills',
        options: [...observedItems.slice(0, 5), 'Only the items I already named']
      });
    }
  } else if (urlSummaries.length > 0) {
    // Even if reference_intent is 'none', never auto-confirm scraped URL features not named by client
    addItems = addItems.filter((a) => !(a.tier === 'CONFIRMED' && isUnrequestedObservedFeature(a)));
  }

  return {
    ...rawPatch,
    add_items: addItems,
    update_items: updateItems,
    add_questions: addQuestions
  };
}

export type ChatIntent = 'chat_qa' | 'brief_update' | 'scope_guard';

const GREETING_ACK_REGEX =
  /^(?:(?:hi+|hello+|hey+|helo+)(?:\s+there)?|yo|sup|hiya|good\s+(?:morning|afternoon|evening)|thanks?(?:\s+you)?|thx|ok(?:ay)?|got\s+it|cool|great|awesome|sounds\s+good|sure|nice|bye|goodbye)[!.?,\s]*$/i;

const META_ABOUT_APP_REGEX =
  /^(?:how\s+does\s+(?:this|briefready)\s+work|what\s+(?:can|does)\s+(?:this|briefready|you)\s+do|who\s+are\s+you|help)\b[?!.\s]*$/i;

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
  recentMessages?: WorkspaceMessage[];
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

  if (
    !isLocked &&
    /\b(?:generate|create|make|send|build|prepare|publish)\b.*\bclarity\s*link\b|\bclarity\s*link\b.*\b(?:above|accept|criteria|question|blocker)/i.test(
      trimmed
    )
  ) {
    return 'chat_qa';
  }

  // Empty project: default every non-greeting / non-meta-question message to initial_audit (brief_update)
  // so short/vague client requests ("make a website", "make a beautiful website", "build an app")
  // immediately populate Confirmed Scope + Open Decisions instead of falling into chat_qa.
  if (project.briefData.items.length === 0) {
    if (META_ABOUT_APP_REGEX.test(trimmed)) {
      return 'chat_qa';
    }
    return isLocked ? 'scope_guard' : 'brief_update';
  }

  const SCOPE_ASSUMPTION_OR_ADDITION_RE =
    /\b(assume|assuming|included|part of|also add|already building|right\?|throw in|while you're|can we add|could you also|would also like|use\s+(?:react|next|vue|angular|svelte|node|express|django|flask|rails|laravel|python|php|postgres|mysql|mongo|aws|tailwind|wordpress|shopify|webflow)|tech\s*stack|stack\b|framework\b|host(?:ing)?\s+on\b|add(?:ing)?\s+(?:a|an|the)?\s*(?:sso|audit|blog|checkout|payment|login|auth|dark mode|cms|analytics|mobile app|loyalty))\b/i;
  const READ_ONLY_META_QUESTION_RE =
    /^(?:what|which|summarize|list|show|tell me)\b.*\b(exclud|excluded|missing|unclear|risks?|brief|baseline|status|blocker)\b/i;

  if (
    isLocked &&
    SCOPE_ASSUMPTION_OR_ADDITION_RE.test(trimmed) &&
    !READ_ONLY_META_QUESTION_RE.test(trimmed)
  ) {
    return 'scope_guard';
  }

  if (
    !isLocked &&
    /\b(?:generate|create|make|send|build|prepare|publish)\b.*\bclarity\s*link\b|\bclarity\s*link\b.*\b(?:above|accept|criteria|question|blocker)/i.test(
      trimmed
    )
  ) {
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

  if (
    /^(?:from\s+)?v\d+\s+(?:to|->|-|and)\s+v\d+\b[?.!\s]*$/i.test(trimmed) ||
    /\b(?:show|compare|check|see)\s+(?:the\s+)?(?:diff|changes|versions?)\b/i.test(trimmed)
  ) {
    return 'chat_qa';
  }

  if (looksLikeQuestion) {
    return 'chat_qa';
  }

  if ((useLlm ?? Boolean(env.ADAPTION_API_KEY)) && trimmed.length < 240) {
    try {
      const recentContext = (input.recentMessages ?? [])
        .slice(-2)
        .map((m) => `${m.role}: ${m.content.slice(0, 200)}`)
        .join('\n');
      const raw = await runner.generateText({
        model: env.ADAPTION_MODEL,
        temperature: 0,
        reasoningEffort: 'none',
        systemInstruction: `Classify the user's message in a scoping workspace (project status: ${
          isLocked ? 'locked' : 'draft'
        }).
Return JSON ONLY: {"intent":"chat_qa"|"brief_update"|"scope_guard"}.
- "chat_qa": greetings, small talk, questions/advice about the brief (e.g. "what's missing?", "summarize risks", "what did we exclude?", "how should I reply?"), version diff/history queries ("show diff", "from v1 to v9"), or short follow-ups to the previous assistant reply.
- "brief_update": pasted client requirements/emails/WhatsApp messages or instructions to edit the draft brief.
- "scope_guard": ONLY when project status is locked AND the message is a pasted client request/change ask or new feature/scope addition.`,
        input: recentContext ? `Recent context:\n${recentContext}\n\nNew message: ${trimmed}` : trimmed,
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
  artifactType?: 'clarity_draft_ready';
  questionIds?: string[];
  urlReference?: UrlReferenceArtifact;
}

function mapUrlFindingCategory(cat: UrlReferenceArtifact['findings'][number]['category']): VerifiedAuditItem['category'] {
  if (cat === 'DESIGN') return 'DESIGN';
  if (cat === 'TECHNICAL') return 'TECHNICAL';
  return 'FEATURE';
}

export function applyObjectiveUrlReferenceGate(
  briefData: AuditPayload,
  artifacts: UrlReferenceArtifact[],
  clientMessage: string,
  timestamp: string,
  sourceTag: 'Original Request' | 'Manual Edit'
): AuditPayload {
  const artifact = artifacts[0];
  if (!artifact) return briefData;

  let nextItems = [...briefData.items];
  let nextQuestions = [...briefData.questions];
  let nextExclusions = [...(briefData.explicitExclusions ?? [])];

  if (artifact.stance === 'clarify_first') {
    const findingLabels = new Set(artifact.findings.map((f) => f.label.toLowerCase()));
    nextItems = nextItems.filter((item) => {
      if (item.tier !== 'CONFIRMED') return true;
      const lowerLabel = item.label.toLowerCase();
      if (findingLabels.has(lowerLabel) && !clientMessage.toLowerCase().includes(lowerLabel)) {
        return false;
      }
      return true;
    });

    const refItemId =
      nextItems.find((i) => i.tier !== 'CONFIRMED' && /reference|design style/i.test(i.label))?.id ??
      `itm_url_${crypto.randomBytes(3).toString('hex')}`;

    const existingRefIdx = nextItems.findIndex((i) => i.id === refItemId);
    if (existingRefIdx === -1) {
      nextItems.push({
        id: refItemId,
        category: 'DESIGN',
        label: `Reference website (${artifact.domain})`,
        value: 'To be confirmed',
        tier: 'UNCLEAR',
        confirmationState: 'CLIENT_CONFIRMED',
        verbatimQuote: artifact.url,
        translatedGloss: artifact.visualSummary ?? null,
        vagueTerm: artifact.domain,
        verifiedOffset: null,
        matchStatus: null,
        provenance: { source: sourceTag, timestamp }
      });
    } else if (artifact.visualSummary && !nextItems[existingRefIdx]!.translatedGloss) {
      nextItems[existingRefIdx] = {
        ...nextItems[existingRefIdx]!,
        translatedGloss: artifact.visualSummary
      };
    }

    const pills: string[] = [];
    if (artifact.findings.some((f) => f.category === 'DESIGN') || artifact.visualSummary) {
      pills.push('Visual style & colors only');
    }
    for (const f of artifact.findings) {
      if (f.category !== 'DESIGN' && !pills.includes(f.label)) {
        pills.push(f.label);
      }
    }
    if (pills.length === 0) {
      pills.push('Visual style & colors only', 'Copy & tone');
    }

    const existingUrlQIdx = nextQuestions.findIndex((q) =>
      q.question.toLowerCase().includes(artifact.domain.toLowerCase()) ||
      /is this what you want|reference/i.test(q.question)
    );
    const existingOpts = existingUrlQIdx >= 0 ? (nextQuestions[existingUrlQIdx]?.options ?? []) : [];
    const mergedPills =
      artifact.findings.length > 0
        ? pills
        : Array.from(new Set([...existingOpts, ...pills]));
    const urlQuestion: ClarifyingQuestion = {
      id: existingUrlQIdx >= 0 ? nextQuestions[existingUrlQIdx]!.id : `q_url_${crypto.randomBytes(3).toString('hex')}`,
      itemId: refItemId,
      priority: 'HIGH',
      question: `You referenced ${artifact.domain} — is this what you want?`,
      quotedContext: artifact.url,
      inputType: 'option_pills',
      options: mergedPills.slice(0, 8),
      whyItMatters: 'Prevents copying unrequested features or pages from the reference site.'
    };
    if (existingUrlQIdx >= 0) {
      nextQuestions[existingUrlQIdx] = urlQuestion;
    } else {
      nextQuestions.unshift(urlQuestion);
    }
  } else if (artifact.stance === 'adopt') {
    if (!artifact.found || artifact.findings.length === 0) {
      const missingId = `itm_url_missing_${crypto.randomBytes(3).toString('hex')}`;
      nextItems.push({
        id: missingId,
        category: 'FEATURE',
        label: `Reference detail (${artifact.domain})`,
        value: 'To be confirmed',
        tier: 'UNCLEAR',
        confirmationState: 'CLIENT_CONFIRMED',
        verbatimQuote: clientMessage.slice(0, 140),
        translatedGloss: `Requested detail not found on ${artifact.domain}`,
        vagueTerm: artifact.objective,
        verifiedOffset: null,
        matchStatus: null,
        provenance: { source: sourceTag, timestamp }
      });
    } else {
      for (const finding of artifact.findings) {
        if (finding.category === 'EXCLUSIONS') {
          nextExclusions.push({
            id: `exc_${crypto.randomBytes(3).toString('hex')}`,
            text: `${finding.label}: ${finding.summary}`,
            origin: sourceTag === 'Original Request' ? 'Original Request' : 'Manual Edit',
            locked: false
          });
          continue;
        }
        const mappedCat = mapUrlFindingCategory(finding.category);
        const existingIdx = nextItems.findIndex(
          (i) =>
            i.label.toLowerCase() === finding.label.toLowerCase() ||
            (mappedCat === 'DESIGN' && /design style|design inspiration|reference/i.test(i.label))
        );
        const confirmedItem: VerifiedAuditItem = {
          id: existingIdx >= 0 ? nextItems[existingIdx]!.id : `itm_url_${crypto.randomBytes(3).toString('hex')}`,
          category: mappedCat,
          label: finding.label,
          value: finding.summary,
          tier: 'CONFIRMED',
          confirmationState: 'CLIENT_CONFIRMED',
          verbatimQuote: clientMessage.slice(0, 140),
          translatedGloss: `Source: ${finding.sourceUrl} — ${finding.evidence}`,
          vagueTerm: null,
          verifiedOffset: { start: 0, end: Math.min(clientMessage.length, 140) },
          matchStatus: 'exact',
          provenance: { source: sourceTag, timestamp }
        };
        if (existingIdx >= 0) {
          nextItems[existingIdx] = confirmedItem;
        } else {
          nextItems.push(confirmedItem);
        }
      }
    }
  } else if (artifact.stance === 'avoid') {
    const antiPatterns =
      artifact.findings.length > 0
        ? artifact.findings.map((f) => `${f.label}: ${f.summary}`)
        : [artifact.objective];
    for (const text of antiPatterns) {
      if (!nextExclusions.some((e) => e.text.toLowerCase() === text.toLowerCase())) {
        nextExclusions.push({
          id: `exc_${crypto.randomBytes(3).toString('hex')}`,
          text,
          origin: sourceTag === 'Original Request' ? 'Original Request' : 'Manual Edit',
          locked: false
        });
      }
    }
  }

  const linted = evaluateRubricAndLint({
    items: nextItems,
    acceptanceCriteria: briefData.acceptanceCriteria ?? [],
    existingCollisions: briefData.collisions ?? [],
    projectType: briefData.projectType ?? 'GENERAL'
  });

  return auditPayloadSchema.parse({
    ...briefData,
    items: nextItems,
    questions: nextQuestions,
    explicitExclusions: nextExclusions,
    collisions: linted.collisions,
    rubricCoverage: linted.rubricCoverage,
    readinessBreakdown: linted.readinessBreakdown
  });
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
  urlReferenceOptions?: InspectReferenceUrlsOptions;
  urlReaderOptions?: UrlReaderOptions;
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
    useLlm,
    recentMessages
  });

  if (intent === 'chat_qa') {
    const isClarityDraftRequest =
      project.status !== 'locked' &&
      /\b(?:generate|create|make|send|build|prepare|publish)\b.*\bclarity\s*link\b|\bclarity\s*link\b.*\b(?:above|accept|criteria|question|blocker)/i.test(
        nfcContent
      );

    if (isClarityDraftRequest) {
      const existingQuestions = [...project.briefData.questions];
      const hasUnverifiableDone = (project.briefData.collisions ?? []).some(
        (c) => c.status === 'open' && c.type === 'UNVERIFIABLE_DONE'
      );
      let nextBriefData = project.briefData;
      let added = false;

      if (
        (hasUnverifiableDone || /\bacceptance\s*criteria\b/i.test(nfcContent)) &&
        !existingQuestions.some((q) => q.id.startsWith('q_ac_') || /acceptance criteria/i.test(q.question))
      ) {
        const firstDeliv =
          project.briefData.items.find((i) => i.category === 'DELIVERABLE') ??
          project.briefData.items[0];
        const acQuestion: ClarifyingQuestion = {
          id: 'q_ac_done',
          itemId: firstDeliv?.id ?? 'itm_ac_done',
          priority: 'HIGH',
          question: 'Which concrete pass/fail acceptance criteria and named approver will sign off on delivery?',
          quotedContext: firstDeliv?.verbatimQuote ?? null,
          inputType: 'option_pills',
          options: [
            'Staging demo + mobile check signed off by Client Lead within 3 days',
            'Lighthouse >= 90 & zero console errors verified by Project Owner'
          ],
          whyItMatters: 'Prevents subjective disputes about when the project is complete.'
        };
        existingQuestions.unshift(acQuestion);
        nextBriefData = { ...project.briefData, questions: existingQuestions };
        added = true;
      }

      const questionIds = existingQuestions.map((q) => q.id);
      return {
        mode: 'chat_qa',
        intent: 'chat_qa',
        didUpdateBrief: added,
        assistantContent:
          questionIds.length > 0
            ? `Staged ${questionIds.length} clarifying question${questionIds.length === 1 ? '' : 's'} for your next Clarity Link. Open the Questions tab to review the options and publish.`
            : 'All dimensions are currently confirmed. Add a custom question in the Questions tab if you want client sign-off on a specific item.',
        classification: 'chat_qa',
        changedIds: [],
        nextBriefData,
        incrementVersion: added,
        newProvenance: [],
        artifactType: 'clarity_draft_ready',
        questionIds
      };
    }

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
      formattedDocument: baselinePayload.formattedDocument ?? project.briefData.formattedDocument ?? null,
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
        const cleanTitle = diff.requestedText
          .replace(/^(?:please\s+|just\s+|we\s+want\s+to\s+|can\s+you\s+)?(?:use|add)\s+/i, '')
          .replace(/\s*,\s*/g, ', ')
          .trim()
          .slice(0, 48);
        return {
          id,
          category: 'FEATURE',
          label: `Change Order: ${cleanTitle || diff.requestedText.slice(0, 48)}`,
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
    if (nfcContent.length < 6) {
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

    const hasUrls = extractReferenceUrls(nfcContent).length > 0;
    const shouldInspectRefs =
      hasUrls ||
      hasUnlinkedBrandReference(nfcContent) ||
      Boolean((input.urlReaderOptions?.firecrawlApiKey ?? env.FIRECRAWL_API_KEY ?? '').trim());
    const urlArtifacts = shouldInspectRefs
      ? await inspectMessageUrlsWithObjective(nfcContent, {
          llmRunner: runner,
          useLlm,
          fetchImpl: input.urlReferenceOptions?.fetchImpl,
          dnsLookupImpl: input.urlReferenceOptions?.dnsLookupImpl,
          ...input.urlReaderOptions
        })
      : [];

    const audit = await runStreamingAuditPipeline(
      {
        rawMessage: nfcContent,
        sourceLanguage: 'auto',
        outputLanguage: outLang,
        inputMethod: sourceType === 'dictate' ? 'voice' : sourceType === 'ocr' ? 'attachment' : 'paste'
      },
      () => undefined,
      runner,
      { urlReferenceOptions: input.urlReferenceOptions }
    );

    const baseBriefData = auditPayloadSchema.parse({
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

    const nextBriefData =
      urlArtifacts.length > 0
        ? applyObjectiveUrlReferenceGate(baseBriefData, urlArtifacts, nfcContent, now, 'Original Request')
        : baseBriefData;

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
      newProvenance: newProv,
      ...(urlArtifacts[0] ? { urlReference: urlArtifacts[0] } : {})
    };
  }

  // MODE B: Continuous Draft Patch (brief exists and status === 'draft')
  const hasUrls = extractReferenceUrls(nfcContent).length > 0;
  const shouldInspectRefs =
    hasUrls ||
    hasUnlinkedBrandReference(nfcContent) ||
    Boolean((input.urlReaderOptions?.firecrawlApiKey ?? env.FIRECRAWL_API_KEY ?? '').trim());
  const urlArtifacts = shouldInspectRefs
    ? await inspectMessageUrlsWithObjective(nfcContent, {
        llmRunner: runner,
        useLlm,
        fetchImpl: input.urlReferenceOptions?.fetchImpl,
        dnsLookupImpl: input.urlReferenceOptions?.dnsLookupImpl,
        ...input.urlReaderOptions
      })
    : [];
  const urlSummaries: UrlReferenceSummary[] = hasUrls
    ? await inspectReferenceUrls(nfcContent, input.urlReferenceOptions)
    : [];
  const urlContextBlock = formatInspectedReferenceUrlBlocks(urlSummaries);
  const llmNewMessage = urlContextBlock ? `${nfcContent}\n\n${urlContextBlock}` : nfcContent;

  let patch: DraftPatchOutput | null = null;
  if (useLlm) {
    try {
      const jsonSchema = buildFlatJsonSchema(draftPatchOutputSchema);
      const compactBrief = {
        title: project.title,
        confirmedItems: project.briefData.items
          .filter((i) => i.tier === 'CONFIRMED')
          .map((i) => ({
            id: i.id,
            category: i.category,
            label: i.label,
            value: i.value
          })),
        openItems: project.briefData.items
          .filter((i) => i.tier !== 'CONFIRMED')
          .map((i) => ({
            id: i.id,
            category: i.category,
            label: i.label,
            value: i.value
          })),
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
      const latestUrlRef = [...recentMessages]
        .reverse()
        .find((m) => m.artifactMeta && typeof (m.artifactMeta as Record<string, unknown>).urlReference === 'object')
        ?.artifactMeta?.urlReference as UrlReferenceArtifact | undefined;
      const recentUrlContext =
        !urlContextBlock && latestUrlRef && latestUrlRef.findings.length > 0
          ? `\n\n[Recent URL Scan (${latestUrlRef.domain}): ${latestUrlRef.findings
              .map((f) => `${f.label}: ${f.summary}`)
              .join(' | ')}]`
          : '';
      const llmInputMessage = `${llmNewMessage}${recentUrlContext}`;

      const raw = await runner.generateText({
        model: env.ADAPTION_MODEL,
        temperature: 0.1,
        reasoningEffort: 'none',
        systemInstruction: `You are BriefReady's Zero-Fabrication Continuous Patch Engine.
Classify the new user message into "client_followup", "freelancer_edit", "exclusion_note", or "reminder", and output a JSON patch updating ONLY explicit facts stated in the message.
RULES:
1. ALWAYS check openItems (UNCLEAR/MISSING items) before using add_items. When the message answers, clarifies, or provides a reference for an existing open item (e.g., design style/inspiration, budget, timeline, pages, domain/hosting), update that existing item via update_items using its exact item_id instead of creating a duplicate item in add_items. NEVER put unrelated open items (like Budget, Timeline, or Content ownership) in resolve_item_ids unless newMessage explicitly confirmed them with a concrete value.
2. When the user explicitly reduces, modifies, or drops part of an existing item in confirmedItems (e.g., "drop iOS support completely, Android only now" or "scratch the online store, 1-page menu instead"), update that existing confirmed item via update_items (with its exact item_id and updated new_value) AND add the explicitly dropped scope (e.g., "iOS support", "online store") to add_exclusions. Never delete existing confirmed history silently unless explicitly asked to remove/scratch it (put its ID in remove_item_ids).
3. For client_followup facts, copy an exact contiguous substring from newMessage into verbatim_quote.
3. For exclusion requests (e.g., "Exclude X"), add short crisp items to add_exclusions.
4. For approver assignments (e.g., "Maya is the approver"), set set_approver.
5. Use category "TECHNICAL" ONLY when the message explicitly specifies tech stack, frameworks, CMS, hosting, APIs, databases, integrations, or performance/security constraints. Never invent or mark technical requirements as missing.
6. REFERENCE INTENT CLASSIFICATION ("reference_intent"):
   Whenever newMessage includes an attached screenshot (with [Extracted Text], [Visual Style Summary], [Observed UI & Actions]), URL, or brand comparison (e.g. "like Airbnb", "like Zomato"), classify HOW the client refers to it into "reference_intent":
   - "design_visual" (e.g., "take design inspiration from this", "match this color palette/vibe", or confirming a recent URL scan with "add it to brief" / "use those colors"):
     Update/confirm the open DESIGN or Reference item in openItems (or add "Design style / inspiration" if none exists) with the observed [Visual Style Summary] or [Recent URL Scan] visual details (Color Palette, Typography) + explicit boundary note: "(Visual direction only; interactive features visible in the reference are excluded unless listed in Deliverables.)". Also include its item_id in resolve_item_ids. Never auto-promote features from [Observed UI & Actions] or Homepage Sections and never reply "No new explicit facts were stated" when a visual style summary or recent URL scan is present.
   - "specific_feature_or_action" (e.g., "add the booking action/flow shown here", "use this filter/search interaction"):
     Confirm ONLY the explicitly named feature/action backed by verbatim_quote and the relevant detail from [Observed UI & Actions]. Ignore all other unrelated widgets/features. Add a Clarify question in add_questions ONLY if a critical technical/behavioral detail is missing.
   - "layout_or_structure" (e.g., "use this exact 3-column pricing section", "follow this page structure/navigation"):
     Confirm ONLY that layout/section structure (updating matching open Pages/sections items by item_id), explicitly excluding sample copy or unrelated widgets.
   - "content_or_tone" (e.g., "use this brochure/Instagram for our brand tone and copy", "take the menu items from this photo"):
     Record the stated text/tone reference as CONFIRMED (using verbatim extracted text if asked to copy directly). If unclear whether copy is final or placeholder, add one targeted Clarify question in add_questions.
   - "open_ended_etc" (e.g., "add features like booking, reviews, etc. from this site"):
     Split: add/update ONLY the explicitly named items ("booking", "reviews") with tier: "CONFIRMED"; add an item with tier: "UNCLEAR" for the "etc." / "..." part and emit a Clarify question in add_questions listing the other visible items from [Observed UI & Actions] as options plus "Only the items I already named".
   - "vague_reference" (e.g., "make my site like this", "like Airbnb" with no qualifier):
     Do NOT confirm any scope. Emit an item with tier: "UNCLEAR", label: "References Mentioned", provenance_source: "References Mentioned" (noting what was observed or "Not visible in pasted text"), and emit a single Clarify question in add_questions: "What specifically should we take from this reference?" with options: ["Visual style & colors", "Page layout & sections", "Specific features / actions", "Brand tone & copy", "General vibe only"].
   - "none" if no reference is shared.
7. Never let [Observed UI & Actions] or scraped URL text auto-promote unrequested features into CONFIRMED.
8. Do NOT fabricate facts missing from the message.
9. Output valid JSON strictly conforming to this schema: ${JSON.stringify(jsonSchema)}`,
        input: JSON.stringify({
          currentBrief: compactBrief,
          recentChatTurns: recentHistory,
          newMessage: llmInputMessage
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
  } else if (
    patch.update_items.length === 0 &&
    patch.add_items.length === 0 &&
    /\[Visual Style Summary\]|\[Visual Observations\]/i.test(nfcContent)
  ) {
    const visualFallback = buildFallbackPatchFromMessage(project, nfcContent);
    if (visualFallback.update_items.length > 0 || visualFallback.add_items.length > 0) {
      patch = {
        ...patch,
        classification: visualFallback.classification,
        update_items: visualFallback.update_items,
        add_items: visualFallback.add_items,
        chat_reply_summary: visualFallback.chat_reply_summary
      };
    }
  }

  // Models can sometimes write a convincing summary while omitting the structured
  // removal operation. Never let an explicit delete request become a no-op.
  if (
    patch.remove_item_ids.length === 0 &&
    patch.update_items.length === 0 &&
    patch.add_exclusions.length === 0 &&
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

  patch = enforceReferenceBoundariesAndDeduplicate(project, nfcContent, patch, urlSummaries);

  const combinedRawMessage = project.rawMessage
    ? `${project.rawMessage}\n\n---\n${nfcContent}`
    : nfcContent;
  const provSourceTag: SourceTag =
    patch.classification === 'client_followup' ? 'Chat Reply Sync' : 'Manual Edit';

  const newProv: Array<Omit<ProvenanceEntry, 'id' | 'createdAt'>> = [];
  const changedIds = new Set<string>();
  const confirmedThisTurnIds = new Set<string>();
  const newlyAddedUnclearIds = new Set<string>();
  const newlyAddedItemsMeta: Array<{ id: string; label: string; value: string; tier: 'CONFIRMED' | 'UNCLEAR' }> = [];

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
      const targetTier = upd.tier ?? 'CONFIRMED';
      const itemSourceTag = upd.provenance_source ?? provSourceTag;
      const proposedValue = upd.new_value.trim();
      const candidateQuote = upd.verbatim_quote ?? proposedValue;
      const match = verifyQuoteMatch(nfcContent, candidateQuote);

      // Guard against false promotions of UNCLEAR/MISSING items with empty, placeholder, mirrored-label, or ungrounded values
      const isPlaceholderOrMirror =
        !proposedValue ||
        /^to be confirmed$/i.test(proposedValue) ||
        proposedValue.toLowerCase() === item.label.trim().toLowerCase();
      const isVisualRefUpdate =
        /\[Screenshot Reference\]/i.test(proposedValue) &&
        /\[Visual Style Summary\]|\[Visual Observations\]/i.test(nfcContent);

      if (
        item.tier !== 'CONFIRMED' &&
        targetTier === 'CONFIRMED' &&
        (isPlaceholderOrMirror || (match.matchStatus === null && !isVisualRefUpdate))
      ) {
        return item;
      }

      changedIds.add(item.id);
      if (targetTier === 'CONFIRMED') {
        confirmedThisTurnIds.add(item.id);
      } else {
        newlyAddedUnclearIds.add(item.id);
      }
      newProv.push({
        itemId: item.id,
        sourceTag: itemSourceTag,
        previousValue: item.value,
        newValue: proposedValue,
        englishGloss: null
      });
      return {
        ...item,
        tier: targetTier,
        confirmationState:
          targetTier === 'UNCLEAR'
            ? 'UNDECIDED'
            : patch!.classification === 'freelancer_edit'
              ? 'FREELANCER_ASSUMPTION'
              : 'CLIENT_CONFIRMED',
        value: proposedValue,
        verbatimQuote:
          match.offset && match.matchStatus
            ? match.matchStatus === 'paraphrased'
              ? candidateQuote
              : nfcContent.slice(match.offset.start, match.offset.end)
            : item.verbatimQuote,
        matchStatus: match.matchStatus ?? item.matchStatus ?? 'exact',
        provenance: { source: itemSourceTag, timestamp: now }
      };
    }
    if (resolveSet.has(item.id) && item.tier !== 'CONFIRMED') {
      const proposedValue = item.value.trim();
      const isPlaceholderOrMirror =
        !proposedValue ||
        /^to be confirmed$/i.test(proposedValue) ||
        proposedValue.toLowerCase() === item.label.trim().toLowerCase();
      const labelTokens = tokenizeSignificant(item.label);
      const nfcLower = nfcContent.toLowerCase();
      const hasTopicMention =
        labelTokens.length > 0 && labelTokens.some((tok) => nfcLower.includes(tok));

      // Reject blind resolve_item_ids promotions when item has no real value or topic isn't mentioned in newMessage
      if (isPlaceholderOrMirror || !hasTopicMention) {
        return item;
      }

      changedIds.add(item.id);
      confirmedThisTurnIds.add(item.id);
      newProv.push({
        itemId: item.id,
        sourceTag: provSourceTag,
        previousValue: item.value,
        newValue: proposedValue,
        englishGloss: null
      });
      return {
        ...item,
        tier: 'CONFIRMED',
        confirmationState: 'CLIENT_CONFIRMED',
        value: proposedValue,
        provenance: { source: provSourceTag, timestamp: now }
      };
    }
    return item;
  }).filter((item): item is VerifiedAuditItem => Boolean(item));

  let firstNewUnclearId: string | null = null;
  const SINGLE_SLOT_DIMS = new Set([
    'design',
    'budget',
    'timeline',
    'domain_hosting',
    'revisions',
    'content_ownership'
  ]);

  for (const add of patch.add_items) {
    const targetTier = add.tier ?? 'CONFIRMED';
    const itemSourceTag = add.provenance_source ?? provSourceTag;
    const candidateQuote = add.verbatim_quote ?? add.value;
    const match = verifyQuoteMatch(nfcContent, candidateQuote);
    const candidateItemForDim: VerifiedAuditItem = {
      id: 'tmp',
      category: add.category,
      label: add.label.trim(),
      value: add.value.trim(),
      tier: 'CONFIRMED',
      verbatimQuote: null,
      translatedGloss: null,
      vagueTerm: null,
      confirmationState: 'CLIENT_CONFIRMED',
      verifiedOffset: null,
      matchStatus: null,
      provenance: { source: provSourceTag, timestamp: now }
    };
    const addDim = getPrimaryRubricDimensionForItem(candidateItemForDim);
    const existingOpenIdx = SINGLE_SLOT_DIMS.has(addDim)
      ? nextItems.findIndex(
          (i) => i.tier !== 'CONFIRMED' && getPrimaryRubricDimensionForItem(i) === addDim
        )
      : -1;

    if (existingOpenIdx >= 0) {
      const existing = nextItems[existingOpenIdx]!;
      changedIds.add(existing.id);
      newProv.push({
        itemId: existing.id,
        sourceTag: provSourceTag,
        previousValue: existing.value,
        newValue: add.value.trim(),
        englishGloss: null
      });
      nextItems[existingOpenIdx] = {
        ...existing,
        tier: 'CONFIRMED',
        confirmationState:
          patch.classification === 'freelancer_edit' ? 'FREELANCER_ASSUMPTION' : 'CLIENT_CONFIRMED',
        value: add.value.trim(),
        verbatimQuote: match.offset
          ? nfcContent.slice(match.offset.start, match.offset.end)
          : add.verbatim_quote ?? existing.verbatimQuote,
        matchStatus: match.matchStatus ?? existing.matchStatus ?? 'exact',
        provenance: { source: provSourceTag, timestamp: now }
      };
      continue;
    }

    const id = `itm_${crypto.randomBytes(3).toString('hex')}`;
    changedIds.add(id);
    if (targetTier === 'CONFIRMED') {
      confirmedThisTurnIds.add(id);
    } else {
      newlyAddedUnclearIds.add(id);
      if (!firstNewUnclearId) firstNewUnclearId = id;
    }
    newlyAddedItemsMeta.push({
      id,
      label: add.label.trim(),
      value: add.value.trim(),
      tier: targetTier
    });
    newProv.push({
      itemId: id,
      sourceTag: itemSourceTag,
      previousValue: null,
      newValue: add.value.trim(),
      englishGloss: null
    });
    nextItems.push({
      id,
      category: add.category,
      label: add.label.trim(),
      value: add.value.trim(),
      tier: targetTier,
      confirmationState:
        targetTier === 'UNCLEAR'
          ? 'UNDECIDED'
          : patch.classification === 'freelancer_edit'
            ? 'FREELANCER_ASSUMPTION'
            : 'CLIENT_CONFIRMED',
      verbatimQuote: match.offset ? nfcContent.slice(match.offset.start, match.offset.end) : add.verbatim_quote,
      translatedGloss: null,
      vagueTerm: null,
      verifiedOffset: null,
      matchStatus: match.matchStatus ?? 'exact',
      provenance: { source: itemSourceTag, timestamp: now }
    });
  }

  // Cascade-resolve any overlapping open items in single-slot rubric dimensions (e.g., Design style)
  const newlyConfirmedIds = new Set(
    nextItems
      .filter(
        (i) =>
          changedIds.has(i.id) &&
          i.tier === 'CONFIRMED' &&
          SINGLE_SLOT_DIMS.has(getPrimaryRubricDimensionForItem(i))
      )
      .map((i) => i.id)
  );
  if (newlyConfirmedIds.size > 0) {
    const { items: cascadedItems, supersededIds } = cascadeResolveOverlappingDimensionItems(
      nextItems,
      newlyConfirmedIds,
      new Set(),
      now,
      (supersededItem, sourceItem) => {
        newProv.push({
          itemId: supersededItem.id,
          sourceTag: provSourceTag,
          previousValue: supersededItem.value,
          newValue: `Resolved via ${sourceItem.label}: ${sourceItem.value}`,
          englishGloss: null
        });
      }
    );
    nextItems = cascadedItems;
    for (const supId of supersededIds) {
      changedIds.add(supId);
    }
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

  const cascade = cascadeResolveOverlappingDimensionItems(
    nextItems,
    confirmedThisTurnIds,
    new Set<string>(),
    now,
    (supersededItem, sourceItem) => {
      newProv.push({
        itemId: supersededItem.id,
        sourceTag: 'Superseded via Clarity Link',
        previousValue: supersededItem.value,
        newValue: sourceItem.value,
        englishGloss: null
      });
    },
    newlyAddedUnclearIds
  );
  nextItems = cascade.items;

  let effectiveProjectType = project.briefData.projectType ?? 'GENERAL';
  const ecommercePivotOff =
    effectiveProjectType === 'ECOMMERCE' &&
    /\b(scratch|cancel|drop|no longer|won't sell online)\b[\s\S]*\b(store|ecommerce|e-commerce|shop|checkout)\b/i.test(
      nfcContent
    );
  const pivotRemovedIds = new Set<string>();
  if (ecommercePivotOff) {
    effectiveProjectType = 'PORTFOLIO_BROCHURE';
    const ECOMMERCE_OBSOLETE_IDS = new Set([
      'itm_arch_payment_gateway',
      'itm_arch_catalog_ownership',
      'itm_arch_shipping_tax_rules'
    ]);
    nextItems = nextItems.filter((item) => {
      const isObsolete =
        ECOMMERCE_OBSOLETE_IDS.has(item.id) ||
        (!confirmedThisTurnIds.has(item.id) &&
          /\b(stripe|checkout|shipping|tax|gst|catalog|sku|payment gateway)\b/i.test(
            `${item.label} ${item.value}`
          ));
      if (isObsolete) {
        pivotRemovedIds.add(item.id);
        changedIds.add(item.id);
      }
      return !isObsolete;
    });
  }

  const resolvedItemIds = new Set([
    ...confirmedThisTurnIds,
    ...patch.remove_item_ids,
    ...cascade.supersededIds,
    ...pivotRemovedIds
  ]);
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
    projectType: effectiveProjectType
  });

  const nextItemById = new Map(nextItems.map((i) => [i.id, i]));
  const existingUnclearId = nextItems.find((i) => i.tier !== 'CONFIRMED' && !i.superseded)?.id ?? null;
  const fallbackUnclearId = firstNewUnclearId ?? [...newlyAddedUnclearIds][0] ?? existingUnclearId;

  const addedQuestions: ClarifyingQuestion[] = [];
  for (const aq of patch.add_questions) {
    const resolvedTargetId =
      aq.item_id === '__pending_unclear_ref__' || aq.item_id === '__pending_unclear_etc__' || !nextItemById.has(aq.item_id)
        ? fallbackUnclearId
        : aq.item_id;
    if (!resolvedTargetId) continue;
    const targetItem = nextItemById.get(resolvedTargetId);
    if (!targetItem || targetItem.tier === 'CONFIRMED') continue;
    addedQuestions.push({
      id: `q_${crypto.randomBytes(3).toString('hex')}`,
      itemId: resolvedTargetId,
      priority: aq.priority ?? 'MEDIUM',
      question: aq.question.trim(),
      quotedContext: aq.quoted_context ?? targetItem.verbatimQuote ?? null,
      inputType: aq.input_type ?? 'option_pills',
      options: aq.options ?? null
    });
  }

  const existingQuestionsKept = project.briefData.questions.filter(
    (q) => !resolvedItemIds.has(q.itemId) && !addedQuestions.some((aq) => aq.itemId === q.itemId)
  );
  const updatedQuestions = [...existingQuestionsKept, ...addedQuestions];

  const confirmedDimensions = new Set(
    [...confirmedThisTurnIds, ...cascade.supersededIds]
      .map((id) => nextItemById.get(id))
      .filter((i): i is VerifiedAuditItem => Boolean(i))
      .map((i) => getPrimaryRubricDimensionForItem(i))
  );
  const updatedDecisions = (project.briefData.unsettledDecisions ?? []).filter((d) => {
    if (d.relatedItemId && resolvedItemIds.has(d.relatedItemId)) return false;
    if (confirmedDimensions.has('design') && /\b(design|style|visual|aesthetic|theme|color)\b/i.test(d.topic)) {
      return false;
    }
    return true;
  });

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
    ...newlyAddedItemsMeta.map((a) => ({
      id: `chk_${crypto.randomBytes(3).toString('hex')}`,
      text: a.tier === 'CONFIRMED' ? `${a.label}: ${a.value}` : `${a.label}: To be confirmed`,
      isConfirmed: a.tier === 'CONFIRMED',
      completed: false
    }))
  ];

  const changedArr = [...changedIds];
  const hasMutations = changedArr.length > 0;

  const basePatchBriefData = auditPayloadSchema.parse({
    ...project.briefData,
    projectType: effectiveProjectType,
    items: nextItems,
    checklist: updatedChecklist,
    questions: updatedQuestions,
    unsettledDecisions: updatedDecisions,
    explicitExclusions: [...(project.briefData.explicitExclusions ?? []), ...addedExclusions],
    acceptanceCriteria: nextAcceptance,
    collisions: linted.collisions,
    rubricCoverage: linted.rubricCoverage,
    readinessBreakdown: linted.readinessBreakdown,
    formattedDocument: hasMutations || urlArtifacts.length > 0 ? null : (project.briefData.formattedDocument ?? null)
  });

  const nextBriefData =
    urlArtifacts.length > 0
      ? applyObjectiveUrlReferenceGate(basePatchBriefData, urlArtifacts, nfcContent, now, 'Manual Edit')
      : basePatchBriefData;

  return {
    mode: 'draft_patch',
    intent: 'brief_update',
    didUpdateBrief: hasMutations || urlArtifacts.length > 0,
    assistantContent: patch.chat_reply_summary,
    classification: patch.classification,
    changedIds: changedArr,
    nextRawMessage: combinedRawMessage,
    nextBriefData,
    incrementVersion: hasMutations || urlArtifacts.length > 0,
    newProvenance: newProv,
    ...(urlArtifacts[0] ? { urlReference: urlArtifacts[0] } : {})
  };
}
