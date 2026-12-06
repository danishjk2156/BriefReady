import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  llmAuditOutputSchema,
  type AuditRequest,
  type ClarityLanguage,
  type ExplicitExclusion,
  type LlmAuditOutput,
  type ProjectType,
  type ReadinessBreakdown,
  type RubricCoverage,
  type ScopeCollision
} from '../schemas/audit.schema.js';
import {
  defaultAdaptionClient,
  type StreamingTextRunner
} from './adaptionClient.js';
import { ensureArchetypeMandatoryRequirements, evaluateRubricAndLint } from './readinessAndLinter.js';
import { verifyAuditOutput, type VerifiedAuditResult } from './substringVerifier.js';

const LANGUAGE_NAMES: Record<ClarityLanguage, string> = {
  en: 'English',
  ta: 'Tamil (தமிழ்)',
  hi: 'Hindi (हिन्दी)'
};

function buildEnglishPivotSystemInstruction(outputLanguage: ClarityLanguage): string {
  const targetLangName = LANGUAGE_NAMES[outputLanguage];
  return `You are BriefReady's Zero-Fabrication Scoping Auditor.
Analyze the client's raw request and produce a structured scoping audit in valid JSON.

ENGLISH-PIVOT & MULTI-LANGUAGE RULES:
1. Keep all JSON keys and enum values strictly in English.
2. Keep every "verbatimQuote" strictly in the EXACT original script and language of rawMessage (do NOT translate or transliterate verbatimQuote, and NEVER use "..." ellipses).
3. Write "title", "label", "value" (when CONFIRMED), "translatedGloss", "vagueTerms[].risk", "unsettledDecisions[].topic", "unsettledDecisions[].whyItMatters", "checklist[].text", and "questions[].question" / "questions[].options" in ${targetLangName} (code: ${outputLanguage}).
4. If rawMessage is in a different language than ${targetLangName}, populate "translatedGloss" with a concise translation of the quote in ${targetLangName} (otherwise null).

STRICT ZERO-FABRICATION RULES:
1. Extract explicit items across the 7 categories: DELIVERABLE, FEATURE, DESIGN, CONSTRAINT, DATE, RESPONSIBILITY, RISK.
2. Classify "projectType" into one of:
   - PORTFOLIO_BROCHURE (portfolio, agency, landing page, brochure site -> check lead form routing & domain/hosting)
   - ECOMMERCE (online store, shop, cart, products -> check payment gateway, catalog ownership & shipping/tax rules)
   - BOOKING_SERVICE (appointments, salon, clinic, restaurant reservations -> check booking provider & cancellation rules)
   - SAAS_WEB_APP (dashboard, portal, web app, accounts -> check auth/user roles, 3rd-party integrations & hosting/deployment)
   - CONTENT_CMS (blog, magazine, docs, editable marketing site -> check CMS platform & content migration)
   - GENERAL (if none of the above clearly applies)
   Extract any stated details for that projectType's mandatory dimensions as items.
3. Label every item with tier:
   - CONFIRMED: Explicitly and unambiguously committed in rawMessage with an exact contiguous verbatimQuote and a concrete non-"To be confirmed" value. A phrase appearing in rawMessage MUST NOT be marked CONFIRMED if it is conditional, optional, hedged, or approximate.
   - UNCLEAR: Mentioned vaguely, subjectively, conditionally, or approximately (e.g., "modern", "simple", "ASAP", "would be great if possible", "if possible", "maybe", "around ₹50,000", "within the next month") with an exact contiguous verbatimQuote and value: "To be confirmed".
   - MISSING: Critical omitted project detail (ALWAYS emit explicit MISSING items for omitted pages/features, deadline/timeline, budget, content/image ownership, payment provider, and revision rounds) with verbatimQuote: null and value: "To be confirmed".
3. Flag subjective/vague terms in "vagueTerms" with exact quote from rawMessage and risk explanation.
4. List omitted project risks in "unsettledDecisions".
5. Flag any contradictory requirements in "collisions" (ONLY when confidence >= 4 out of 5, with "clauseAId", "clauseBId", "optionA", and "optionB").
6. Suggest 0-3 adjacent out-of-scope items to exclude explicitly in "suggestedExclusions" (plain short strings).
7. Build a fact-only "checklist" (isConfirmed: true for confirmed facts; "...: To be confirmed" with isConfirmed: false for unresolved items).
8. Output prioritized clarifying "questions" (HIGH, MEDIUM, LOW) linked via "itemId" to their corresponding UNCLEAR/MISSING items (NEVER link questions about missing details to a CONFIRMED deliverable) with inputType ("date_picker" | "option_pills" | "binary_toggle" | "text").

OUTPUT FORMAT (return valid JSON ONLY):
{
  "title": "string",
  "detectedLanguage": "en | ta | hi | ...",
  "projectType": "PORTFOLIO_BROCHURE | ECOMMERCE | BOOKING_SERVICE | SAAS_WEB_APP | CONTENT_CMS | GENERAL",
  "items": [
    {
      "id": "itm_1",
      "category": "DELIVERABLE | FEATURE | DESIGN | CONSTRAINT | DATE | RESPONSIBILITY | RISK",
      "label": "string",
      "value": "string (must be 'To be confirmed' if tier is UNCLEAR or MISSING)",
      "tier": "CONFIRMED | UNCLEAR | MISSING",
      "verbatimQuote": "exact contiguous substring from rawMessage or null",
      "translatedGloss": "string or null",
      "vagueTerm": "string or null"
    }
  ],
  "vagueTerms": [{ "term": "string", "quote": "exact quote", "risk": "string" }],
  "unsettledDecisions": [{ "id": "dec_1", "topic": "string", "whyItMatters": "string" }],
  "checklist": [{ "id": "chk_1", "text": "string", "isConfirmed": true, "completed": false }],
  "questions": [
    {
      "id": "q_1",
      "itemId": "itm_2",
      "priority": "HIGH | MEDIUM | LOW",
      "question": "string",
      "quotedContext": "exact quote from rawMessage or null",
      "inputType": "date_picker | option_pills | binary_toggle | text",
      "options": ["Option A", "Option B"]
    }
  ]
}`;
}

function stripJsonCodeFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
  return fenced?.[1] ? fenced[1].trim() : trimmed;
}

export interface StreamingAuditPipelineResult {
  title: string;
  detectedLanguage: string;
  projectType: ProjectType;
  verified: VerifiedAuditResult;
  unsettledDecisions: LlmAuditOutput['unsettledDecisions'];
  checklist: LlmAuditOutput['checklist'];
  rubricCoverage: RubricCoverage;
  collisions: ScopeCollision[];
  explicitExclusions: ExplicitExclusion[];
  readinessBreakdown: ReadinessBreakdown;
}

function inferMissingCategory(questionText: string): LlmAuditOutput['items'][number]['category'] {
  const lower = questionText.toLowerCase();
  if (/(when|date|deadline|timeline|launch|complete|schedule)/.test(lower)) return 'DATE';
  if (/(budget|cost|price|fee|rate|revision|round)/.test(lower)) return 'CONSTRAINT';
  if (/(content|photo|copy|domain|hosting|who|provide|ownership|maint)/.test(lower)) {
    return 'RESPONSIBILITY';
  }
  if (/(design|style|color|theme|layout|brand|look)/.test(lower)) return 'DESIGN';
  if (/(risk|seo|support)/.test(lower)) return 'RISK';
  return 'FEATURE';
}

function summarizeQuestionAsLabel(questionText: string): string {
  const cleaned = questionText
    .replace(/\?+$/, '')
    .replace(/^(what is your|what is the|what|when do you need|do you have any|do you already have|do you need any|will you need|which)\s+/i, '')
    .trim();
  const trimmed = cleaned.length > 52 ? `${cleaned.slice(0, 49).trimEnd()}...` : cleaned;
  return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : 'Unspecified requirement';
}

function normalizeItemsAndOrphanQuestions(
  verified: VerifiedAuditResult,
  timestamp: string
): VerifiedAuditResult {
  const items = verified.items.map((item) => {
    if (item.tier === 'CONFIRMED' && item.value.trim().toLowerCase() === 'to be confirmed') {
      return {
        ...item,
        value: item.translatedGloss?.trim() || item.verbatimQuote?.trim() || item.label
      };
    }
    return item;
  });

  const hasAnyUnresolvedItem = items.some((i) => i.tier !== 'CONFIRMED');
  if (hasAnyUnresolvedItem || verified.questions.length === 0) {
    return { ...verified, items };
  }

  // LLM emitted only CONFIRMED item(s) (e.g. a 1-sentence request) yet produced clarifying questions.
  // Materialize each open question as an explicit MISSING item so Readiness, Checklist, and Clarity Link stay aligned.
  let nextIdx = 1;
  const synthesizedItems: VerifiedAuditResult['items'] = [];
  const updatedQuestions = verified.questions.map((q) => {
    const newItemId = `itm_missing_${nextIdx++}`;
    synthesizedItems.push({
      id: newItemId,
      category: inferMissingCategory(q.question),
      label: summarizeQuestionAsLabel(q.question),
      value: 'To be confirmed',
      tier: 'MISSING',
      verbatimQuote: null,
      translatedGloss: null,
      vagueTerm: null,
      verifiedOffset: null,
      matchStatus: 'exact',
      provenance: { source: 'Original Request', timestamp }
    });
    return { ...q, itemId: newItemId };
  });

  return {
    ...verified,
    items: [...items, ...synthesizedItems],
    questions: updatedQuestions
  };
}

export async function runStreamingAuditPipeline(
  input: AuditRequest,
  onChunk: (delta: string) => void,
  runner: StreamingTextRunner = defaultAdaptionClient
): Promise<StreamingAuditPipelineResult> {
  const nfcInputMessage = input.rawMessage.normalize('NFC');
  const systemInstruction = buildEnglishPivotSystemInstruction(input.outputLanguage);

  const userPrompt = [
    `Source language hint: ${input.sourceLanguage}`,
    `Target outputLanguage: ${input.outputLanguage}`,
    `Input method: ${input.inputMethod}`,
    `Client rawMessage:`,
    `"""`,
    nfcInputMessage,
    `"""`
  ].join('\n');

  const rawText = await runner.streamText(
    {
      model: env.ADAPTION_MODEL,
      temperature: 0.1,
      systemInstruction,
      input: userPrompt,
      textFormat: { type: 'json_object' }
    },
    onChunk
  );

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripJsonCodeFences(rawText));
  } catch (err) {
    throw new AppError(
      502,
      'INVALID_LLM_JSON',
      'Model stream completed with invalid JSON output.',
      err instanceof Error ? err.message : null
    );
  }

  const parsedAudit = llmAuditOutputSchema.parse(parsedJson);
  const auditTimestamp = new Date().toISOString();
  const rawVerified = verifyAuditOutput(
    nfcInputMessage,
    parsedAudit,
    auditTimestamp
  );
  const normalized = normalizeItemsAndOrphanQuestions(rawVerified, auditTimestamp);
  const projectType = parsedAudit.projectType ?? 'GENERAL';
  const ensured = ensureArchetypeMandatoryRequirements(
    projectType,
    normalized.items,
    normalized.questions,
    auditTimestamp
  );
  const verified: VerifiedAuditResult = {
    ...normalized,
    items: ensured.items,
    questions: ensured.questions
  };

  const downgradedLabels = new Set(
    verified.items
      .filter((item, idx) => {
        const orig = parsedAudit.items[idx];
        return orig?.tier === 'CONFIRMED' && item.tier !== 'CONFIRMED';
      })
      .flatMap((item) => [item.label.toLowerCase(), item.id.toLowerCase()])
  );

  const checklist = parsedAudit.checklist.map((chk) => {
    const lowerText = chk.text.toLowerCase();
    const matchesDowngraded = [...downgradedLabels].some(
      (lbl) => lbl.length > 0 && lowerText.includes(lbl)
    );
    if (matchesDowngraded) {
      return {
        ...chk,
        isConfirmed: false,
        text: chk.text.includes('To be confirmed')
          ? chk.text
          : `${chk.text}: To be confirmed`
      };
    }
    return chk;
  });

  const itemsById = new Map(verified.items.map((i) => [i.id, i]));
  const llmCollisions: ScopeCollision[] = (parsedAudit.collisions ?? [])
    .filter((c) => c.confidence >= 4 && itemsById.has(c.clauseAId))
    .map((c) => {
      const a = itemsById.get(c.clauseAId);
      const b = c.clauseBId ? itemsById.get(c.clauseBId) : undefined;
      return {
        id: c.id,
        type: c.type,
        severity: c.severity,
        title: c.title,
        description: c.description,
        clauseAId: c.clauseAId,
        clauseBId: c.clauseBId ?? null,
        clauseAQuote: a?.verbatimQuote ?? a?.value ?? null,
        clauseBQuote: b?.verbatimQuote ?? b?.value ?? null,
        confidence: c.confidence,
        status: 'open',
        resolution: null,
        optionA: c.optionA ?? null,
        optionB: c.optionB ?? null
      };
    });

  const linted = evaluateRubricAndLint({
    items: verified.items,
    acceptanceCriteria: [],
    existingCollisions: llmCollisions,
    projectType
  });

  return {
    title: parsedAudit.title,
    detectedLanguage: parsedAudit.detectedLanguage,
    projectType,
    verified,
    unsettledDecisions: parsedAudit.unsettledDecisions,
    checklist,
    rubricCoverage: linted.rubricCoverage,
    collisions: linted.collisions,
    explicitExclusions: [],
    readinessBreakdown: linted.readinessBreakdown
  };
}
