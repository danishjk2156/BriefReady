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
import {
  deduplicateUnresolvedRubricItems,
  ensureArchetypeMandatoryRequirements,
  evaluateRubricAndLint,
  getPrimaryRubricDimensionForItem,
  getRubricDimensionForQuestion
} from './readinessAndLinter.js';
import { verifyAuditOutput, type VerifiedAuditResult } from './substringVerifier.js';
import {
  buildUrlReferenceOptionPills,
  extractReferenceUrls,
  formatInspectedReferenceUrlBlocks,
  inspectReferenceUrls,
  type InspectReferenceUrlsOptions,
  type UrlReferenceSummary
} from './urlReference.service.js';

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
1. Extract explicit items across the 8 categories: DELIVERABLE, FEATURE, DESIGN, TECHNICAL, CONSTRAINT, DATE, RESPONSIBILITY, RISK.
   - Use TECHNICAL ONLY when the client explicitly specifies tech stack, frameworks, CMS, hosting, APIs, databases, integrations, or performance/security constraints. Technical requirements are strictly optional: NEVER invent technical specs and NEVER emit MISSING technical items when omitted.
   - When analyzing attached screenshot OCR blocks ([Extracted Text], [Visual Style Summary], [Observed UI & Actions]) or [Inspected Reference URL: ...] blocks, NEVER auto-promote unrequested features from [Observed UI & Actions] or scraped URL content into CONFIRMED. Only the client's explicit instruction can promote an item to CONFIRMED.
2. REFERENCE INTENT CLASSIFICATION ("referenceIntent"):
   Whenever the client shares a screenshot, URL, or brand comparison (e.g., "like Airbnb", "like Zomato"), classify HOW they are referring to it into "referenceIntent" ("design_visual" | "specific_feature_or_action" | "layout_or_structure" | "content_or_tone" | "open_ended_etc" | "vague_reference" | "none") and apply the matching Zero-Fabrication rule:
   - "design_visual" (e.g., "take design inspiration from this", "match this color palette/vibe"):
     * Confirm/update the DESIGN item with the observed [Visual Style Summary] + explicit boundary note: "(Visual direction only; interactive features visible in the reference are excluded unless listed in Deliverables.)"
     * Do NOT emit an open "Design style" question if visual direction is now confirmed.
   - "specific_feature_or_action" (e.g., "add the booking action/flow shown here", "use this filter/search interaction", "I want this checkout step"):
     * Confirm ONLY the explicitly named feature/action, backed by the client's verbatimQuote and relevant detail from [Observed UI & Actions].
     * Ignore all other unrelated widgets/features visible in the reference. Only add a Clarify question if a critical technical/behavioral detail is missing (e.g., "Where should the booking form submit to?").
   - "layout_or_structure" (e.g., "use this exact 3-column pricing section", "follow this page structure/navigation"):
     * Confirm ONLY that layout/section structure (and resolve matching Pages/sections if fully answered), explicitly excluding the reference's sample copy or unrelated widgets.
   - "content_or_tone" (e.g., "use this brochure/Instagram for our brand tone and copy", "take the menu items from this photo"):
     * Record the stated text/tone reference as CONFIRMED (using verbatim extracted text if they asked to copy it directly). If unclear whether copy is final or placeholder, add one targeted Clarify question.
   - "open_ended_etc" (e.g., "add features like booking, reviews, etc. from this site", "give actions like login, dashboard, ..."):
     * Split: mark ONLY the explicitly named items ("booking", "reviews") as CONFIRMED.
     * Flag the open-ended "etc." / "..." part as UNCLEAR and generate a Clarify question listing the other visible items from [Observed UI & Actions] (or URL) as quick-tap "option_pills" plus an "Only the items I already named" option.
   - "vague_reference" (e.g., "make my site like this [screenshot/URL]", "like Airbnb" with no qualifier):
     * Do NOT confirm any scope from the reference. Log the reference as UNCLEAR with label "References Mentioned" (noting what was observed, or "Not visible in pasted text" if no image/content was readable).
     * Generate a single Clarify question: "What specifically should we take from this reference?" with inputType "option_pills" and options: ["Visual style & colors", "Page layout & sections", "Specific features / actions", "Brand tone & copy", "General vibe only"].
3. Classify "projectType" into one of:
   - PORTFOLIO_BROCHURE (portfolio, agency, landing page, brochure site -> check domain/hosting; check lead form routing ONLY if a contact/inquiry form is explicitly mentioned)
   - ECOMMERCE (online store, shop, cart, products -> check payment gateway, catalog ownership & shipping/tax rules)
   - BOOKING_SERVICE (appointments, salon, clinic, restaurant reservations -> check booking provider & cancellation rules)
   - SAAS_WEB_APP (dashboard, portal, web app, accounts -> check auth/user roles, 3rd-party integrations & hosting/deployment)
   - CONTENT_CMS (blog, magazine, docs, editable marketing site -> check CMS platform & content migration)
   - GENERAL (if none of the above clearly applies)
   Extract any stated details for that projectType's mandatory dimensions as items.
3. Label every item with tier:
   - CONFIRMED: Explicitly and unambiguously committed in rawMessage with an exact contiguous verbatimQuote and a concrete non-"To be confirmed" value. A phrase appearing in rawMessage MUST NOT be marked CONFIRMED if it is conditional, optional, hedged, or approximate, OR if multiple speakers/clauses contradict each other on that requirement. When a core deliverable type (e.g., "website", "online store", "mobile app") is explicitly stated (e.g., "need a website for my business"), keep that core DELIVERABLE item CONFIRMED and put only the unstated specifics (pages/features, design, budget, timeline) as UNCLEAR or MISSING.
   - UNCLEAR: Mentioned vaguely, subjectively, conditionally, or approximately (e.g., "modern", "simple", "ASAP", "would be great if possible", "if possible", "maybe", "around ₹50,000", "within the next month") with an exact contiguous verbatimQuote and value: "To be confirmed".
   - MISSING: Critical omitted project detail (emit explicit MISSING items for omitted pages/features, deadline/timeline, budget, content/image ownership, payment provider, and revision rounds ONLY when no UNCLEAR item already covers that same dimension) with verbatimQuote: null and value: "To be confirmed".
   - MULTI-STAKEHOLDER / SCOPE CONTRADICTIONS: When multiple speakers, forwarded emails, or clauses propose mutually exclusive scopes, timelines, or deliverables (e.g., one speaker wants a full B2B portal while another wants a 1-page waitlist instead, or conflicting day-one login vs. waitlist-only), do NOT mark conflicting options as CONFIRMED. Mark all conflicting items as UNCLEAR and emit a CRITICAL collision with type "SCOPE_CONTRADICTION" in collisions.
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
  "referenceIntent": "design_visual | specific_feature_or_action | layout_or_structure | content_or_tone | open_ended_etc | vague_reference | none",
  "items": [
    {
      "id": "itm_1",
      "category": "DELIVERABLE | FEATURE | DESIGN | TECHNICAL | CONSTRAINT | DATE | RESPONSIBILITY | RISK",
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

const EXPLICIT_CORE_DELIVERABLE_RE =
  /\b(website|web\s*site|site|web\s*app|mobile\s*app|app|e-?commerce|online\s*store|store|shop|landing\s*page|portfolio|blog|portal|dashboard|cms|booking\s*system|platform)\b/i;

const CORE_DELIVERABLE_HEDGE_RE =
  /\b(would be great if possible|if possible|nice to have|maybe|might want|perhaps|optional|tbd|not sure)\b/i;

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

    // Protect clearly stated core deliverables (e.g. "need a website for my business") from being
    // marked UNCLEAR when the deliverable type is explicitly stated and unhedged.
    if (
      item.category === 'DELIVERABLE' &&
      item.tier === 'UNCLEAR' &&
      item.verbatimQuote &&
      item.verifiedOffset !== null &&
      EXPLICIT_CORE_DELIVERABLE_RE.test(item.verbatimQuote) &&
      !CORE_DELIVERABLE_HEDGE_RE.test(item.verbatimQuote)
    ) {
      return {
        ...item,
        tier: 'CONFIRMED' as const,
        vagueTerm: null,
        value: item.translatedGloss?.trim() || item.verbatimQuote.trim() || item.label
      };
    }

    return item;
  });

  if (verified.questions.length === 0) {
    return { ...verified, items };
  }

  const itemById = new Map(items.map((i) => [i.id, i]));
  const unresolvedByDim = new Map<string, VerifiedAuditResult['items'][number]>();
  for (const item of items) {
    if (item.tier !== 'CONFIRMED') {
      const dim = getPrimaryRubricDimensionForItem(item);
      if (!unresolvedByDim.has(dim)) {
        unresolvedByDim.set(dim, item);
      }
    }
  }

  // Materialize or re-link any orphan question (missing itemId or pointing to a CONFIRMED item),
  // reusing an existing UNCLEAR/MISSING item in the same rubric dimension when one already exists.
  let nextIdx = 1;
  const synthesizedItems: VerifiedAuditResult['items'] = [];
  const updatedQuestions = verified.questions.map((q) => {
    const targetItem = itemById.get(q.itemId);
    if (targetItem && targetItem.tier !== 'CONFIRMED') {
      return q;
    }

    const qDim = getRubricDimensionForQuestion(q);
    const existingForDim = unresolvedByDim.get(qDim);
    if (existingForDim) {
      return { ...q, itemId: existingForDim.id };
    }

    const newItemId = `itm_missing_${nextIdx++}`;
    const newItem: VerifiedAuditResult['items'][number] = {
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
    };
    synthesizedItems.push(newItem);
    unresolvedByDim.set(qDim, newItem);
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
  runner: StreamingTextRunner = defaultAdaptionClient,
  options?: { urlReferenceOptions?: InspectReferenceUrlsOptions }
): Promise<StreamingAuditPipelineResult> {
  const nfcInputMessage = input.rawMessage.normalize('NFC');
  const systemInstruction = buildEnglishPivotSystemInstruction(input.outputLanguage);

  const hasUrls = extractReferenceUrls(nfcInputMessage).length > 0;
  const urlSummaries: UrlReferenceSummary[] = hasUrls
    ? await inspectReferenceUrls(nfcInputMessage, options?.urlReferenceOptions)
    : [];
  const urlContextBlock = formatInspectedReferenceUrlBlocks(urlSummaries);

  const userPromptParts = [
    `Source language hint: ${input.sourceLanguage}`,
    `Target outputLanguage: ${input.outputLanguage}`,
    `Input method: ${input.inputMethod}`,
    `Client rawMessage:`,
    `"""`,
    nfcInputMessage,
    `"""`
  ];
  if (urlContextBlock) {
    userPromptParts.push('', urlContextBlock);
  }
  const userPrompt = userPromptParts.join('\n');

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
  const deduped = deduplicateUnresolvedRubricItems(
    ensured.items,
    ensured.questions,
    parsedAudit.unsettledDecisions
  );

  let finalItems = deduped.items;
  let finalQuestions = deduped.questions;

  if (urlSummaries.length > 0) {
    const urlPills = buildUrlReferenceOptionPills(urlSummaries);
    const scrapedTokens = new Set(
      urlSummaries
        .flatMap((s) => [...s.observedFeatures, ...s.observedSections])
        .flatMap((text) => text.toLowerCase().split(/[^a-z0-9]+/))
        .filter((w) => w.length > 2)
    );
    const rawWithoutUrls = nfcInputMessage.replace(/\bhttps?:\/\/[^\s<>"'`]+/gi, '').toLowerCase();
    const clientTokens = new Set(rawWithoutUrls.split(/[^a-z0-9]+/).filter((w) => w.length > 2));

    // Zero-Fabrication: never allow scraped URL features/sections to be auto-confirmed
    finalItems = finalItems.map((item) => {
      if (item.tier !== 'CONFIRMED') return item;
      const quoteIsOnlyUrlOrVague =
        !item.verbatimQuote ||
        /^https?:\/\/\S+$/i.test(item.verbatimQuote.trim()) ||
        (parsedAudit.referenceIntent === 'vague_reference' &&
          /\b(like\s+https?:\/\/|make\s+(?:it|my\s+site)\s+like)\b/i.test(item.verbatimQuote));
      const labelTokens = item.label.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
      const fromScrapedOnly =
        labelTokens.length > 0 &&
        labelTokens.some((t) => scrapedTokens.has(t)) &&
        !labelTokens.some((t) => clientTokens.has(t));

      if (quoteIsOnlyUrlOrVague || fromScrapedOnly) {
        return {
          ...item,
          value: 'To be confirmed',
          tier: 'UNCLEAR' as const,
          confirmationState: 'UNDECIDED' as const
        };
      }
      return item;
    });

    if (
      urlPills.length > 0 &&
      (parsedAudit.referenceIntent === 'vague_reference' || parsedAudit.referenceIntent === 'open_ended_etc')
    ) {
      const refQuestionIdx = finalQuestions.findIndex(
        (q) =>
          /what specifically should we take|which additional items|is this what you want/i.test(q.question) ||
          finalItems.some(
            (it) =>
              it.id === q.itemId &&
              it.tier !== 'CONFIRMED' &&
              /reference|etc|design/i.test(it.label)
          )
      );

      if (refQuestionIdx >= 0) {
        finalQuestions = finalQuestions.map((q, idx) =>
          idx === refQuestionIdx
            ? {
                ...q,
                question: 'Is this what you want from this reference? Select the sections or features to include:',
                inputType: 'option_pills' as const,
                options: urlPills
              }
            : q
        );
      } else {
        let targetItem = finalItems.find(
          (i) => i.tier !== 'CONFIRMED' && /reference|design/i.test(i.label)
        );
        if (!targetItem) {
          targetItem = {
            id: 'itm_url_ref',
            category: 'DESIGN',
            label: 'References Mentioned',
            value: 'To be confirmed',
            tier: 'UNCLEAR',
            confirmationState: 'UNDECIDED',
            verbatimQuote: urlSummaries[0]?.url ?? null,
            translatedGloss: null,
            vagueTerm: null,
            verifiedOffset: null,
            matchStatus: 'exact',
            provenance: { source: 'Original Request', timestamp: auditTimestamp }
          };
          finalItems = [...finalItems, targetItem];
        }
        finalQuestions = [
          ...finalQuestions,
          {
            id: 'q_url_ref',
            itemId: targetItem.id,
            priority: 'HIGH',
            question: 'Is this what you want from this reference? Select the sections or features to include:',
            quotedContext: urlSummaries[0]?.url ?? null,
            inputType: 'option_pills',
            options: urlPills
          }
        ];
      }
    }
  }

  const verified: VerifiedAuditResult = {
    ...normalized,
    items: finalItems,
    questions: finalQuestions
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
    unsettledDecisions: deduped.unsettledDecisions,
    checklist,
    rubricCoverage: linted.rubricCoverage,
    collisions: linted.collisions,
    explicitExclusions: [],
    readinessBreakdown: linted.readinessBreakdown
  };
}
