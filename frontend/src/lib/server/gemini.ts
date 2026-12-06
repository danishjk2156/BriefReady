import { z } from 'zod';
import { calculateReadinessScore } from '../readiness';
import { generateId } from './store';
import { enforceZeroFabrication, verifySubstringQuote } from './substringVerifier';
import type {
  AuditItem,
  BriefDetail,
  ChecklistItem,
  ClientQuestion,
  ItemCategory,
  ScopeCheckResponse,
  ScopeDiffItem,
  UnsettledDecision,
} from '../../types/brief';

const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const DEFAULT_TIMEOUT_MS = Number.parseInt(process.env.GEMINI_TIMEOUT_MS || '15000', 10) || 15000;

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10);
}

const geminiAuditOutputSchema = z.object({
  title: z.string().min(2).max(160),
  detectedLanguage: z.string().min(2).max(12),
  items: z
    .array(
      z.object({
        category: z.enum([
          'DELIVERABLE',
          'FEATURE',
          'DESIGN',
          'CONSTRAINT',
          'DATE',
          'RESPONSIBILITY',
          'RISK',
        ]),
        label: z.string().min(2).max(160),
        value: z.string().min(1).max(600),
        tier: z.enum(['CONFIRMED', 'UNCLEAR', 'MISSING']),
        verbatimQuote: z.string().nullable().optional(),
        translatedGloss: z.string().nullable().optional(),
        vagueTerm: z.string().nullable().optional(),
        dependsOnLabels: z.array(z.string()).optional(),
      })
    )
    .min(1),
  vagueTerms: z
    .array(
      z.object({
        term: z.string(),
        quote: z.string(),
        risk: z.string(),
      })
    )
    .default([]),
  unsettledDecisions: z
    .array(
      z.object({
        topic: z.string(),
        whyItMatters: z.string(),
        relatedItemLabel: z.string().optional(),
      })
    )
    .default([]),
  checklist: z
    .array(
      z.object({
        text: z.string(),
        isConfirmed: z.boolean(),
      })
    )
    .default([]),
  questions: z
    .array(
      z.object({
        relatedItemLabel: z.string(),
        priority: z.enum(['HIGH', 'MEDIUM', 'LOW']),
        question: z.string(),
        whyItMatters: z.string(),
        quotedContext: z.string().nullable().optional(),
        inputType: z.enum(['date_picker', 'option_pills', 'binary_toggle', 'text']),
        options: z.array(z.string()).optional(),
      })
    )
    .default([]),
});

const geminiFollowUpOutputSchema = z.object({
  questions: z
    .array(
      z.object({
        priority: z.enum(['HIGH', 'MEDIUM', 'LOW']),
        question: z.string().min(6),
        whyItMatters: z.string().min(6),
        inputType: z.enum(['date_picker', 'option_pills', 'binary_toggle', 'text']),
        options: z.array(z.string()).optional(),
      })
    )
    .max(2),
});

const geminiScopeCheckOutputSchema = z.object({
  diffs: z
    .array(
      z.object({
        requestedText: z.string(),
        verdict: z.enum(['IN_SCOPE', 'GREY_AREA', 'OUT_OF_SCOPE']),
        newMessageQuote: z.string(),
        baselineQuote: z.string().nullable().optional(),
        rationale: z.string(),
        suggestedImpact: z.string(),
      })
    )
    .min(1),
  changeOrderReply: z.string().min(10),
});

async function callGeminiJson(prompt: string): Promise<unknown | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    DEFAULT_MODEL
  )}:generateContent`;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
      });

      clearTimeout(timer);
      if (!response.ok) continue;

      const payload = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) continue;

      return JSON.parse(text);
    } catch {
      clearTimeout(timer);
    }
  }

  return null;
}

export async function analyzeWithGemini(
  rawMessage: string,
  sourceLanguage: string,
  outputLanguage: string
): Promise<BriefDetail | null> {
  if (!isGeminiConfigured()) return null;

  const prompt = [
    'You are BriefReady, a Zero-Fabrication Scoping Firewall.',
    'Analyse the client message strictly without fabricating requirements or defaults.',
    'Rules:',
    '1. Extract requirements across these categories: DELIVERABLE, FEATURE, DESIGN, CONSTRAINT, DATE, RESPONSIBILITY, RISK.',
    '2. Every CONFIRMED or UNCLEAR item MUST include verbatimQuote copied EXACTLY as it appears in the client message in its ORIGINAL language.',
    '3. Every MISSING item MUST have value="To be confirmed" and verbatimQuote=null.',
    '4. Flag subjective words ("modern", "clean", "simple", "ASAP", "fast", "scalable") in vagueTerms and as UNCLEAR items.',
    '5. Include dependsOnLabels referencing other item labels when a clear dependency exists (e.g. Target Launch Date depends on Deliverables/Assets).',
    '6. Generate concise prioritized clarification questions ONLY for UNCLEAR or MISSING items, each with a clear whyItMatters explanation.',
    `Source language hint: ${sourceLanguage}. Output language for labels/questions: ${outputLanguage}.`,
    'Return ONLY valid JSON matching: { title, detectedLanguage, items: [{ category, label, value, tier, verbatimQuote, translatedGloss, vagueTerm, dependsOnLabels }], vagueTerms: [{ term, quote, risk }], unsettledDecisions: [{ topic, whyItMatters, relatedItemLabel }], checklist: [{ text, isConfirmed }], questions: [{ relatedItemLabel, priority, question, whyItMatters, quotedContext, inputType, options }] }.',
    '',
    'CLIENT MESSAGE:',
    rawMessage,
  ].join('\n');

  const rawJson = await callGeminiJson(prompt);
  if (!rawJson) return null;

  const parsed = geminiAuditOutputSchema.safeParse(rawJson);
  if (!parsed.success) return null;

  const now = new Date().toISOString();
  const data = parsed.data;
  const resolvedOutputLanguage =
    outputLanguage === 'same' ? data.detectedLanguage : outputLanguage;

  const draftItems: AuditItem[] = data.items.map((item) => ({
    id: generateId('itm'),
    category: item.category as ItemCategory,
    label: item.label.trim(),
    value: item.tier === 'MISSING' ? 'To be confirmed' : item.value.trim(),
    tier: item.tier,
    confirmationState:
      item.tier === 'CONFIRMED' ? 'CLIENT_CONFIRMED' : 'UNDECIDED',
    verbatimQuote: item.verbatimQuote ?? null,
    translatedGloss: item.translatedGloss ?? null,
    verifiedOffset: null,
    vagueTerm: item.vagueTerm ?? null,
    provenance: {
      source: 'Original Request',
      timestamp: now,
    },
  }));

  const labelToId = new Map<string, string>();
  draftItems.forEach((item) => labelToId.set(item.label.toLowerCase(), item.id));

  data.items.forEach((rawItem, idx) => {
    if (!rawItem.dependsOnLabels?.length) return;
    const deps = rawItem.dependsOnLabels
      .map((lbl) => labelToId.get(lbl.trim().toLowerCase()))
      .filter((id): id is string => Boolean(id) && id !== draftItems[idx].id);
    if (deps.length > 0) {
      draftItems[idx].dependsOn = Array.from(new Set(deps));
    }
  });

  // Deterministic Zero-Fabrication Verification
  const items = enforceZeroFabrication(rawMessage, draftItems);

  const vagueTerms = data.vagueTerms
    .map((vt) => {
      const verified = verifySubstringQuote(rawMessage, vt.quote) ?? verifySubstringQuote(rawMessage, vt.term);
      if (!verified) return null;
      return { term: vt.term, quote: verified.quote, risk: vt.risk };
    })
    .filter((v): v is { term: string; quote: string; risk: string } => v !== null);

  const unsettledDecisions: UnsettledDecision[] = data.unsettledDecisions.map((dec) => ({
    id: generateId('dec'),
    topic: dec.topic,
    whyItMatters: dec.whyItMatters,
    relatedItemId: dec.relatedItemLabel
      ? labelToId.get(dec.relatedItemLabel.trim().toLowerCase())
      : undefined,
  }));

  const checklist: ChecklistItem[] =
    data.checklist.length > 0
      ? data.checklist.map((c) => ({
          id: generateId('chk'),
          text: c.text,
          isConfirmed: c.isConfirmed,
          completed: false,
        }))
      : items.slice(0, 8).map((item) => ({
          id: generateId('chk'),
          text:
            item.tier === 'MISSING'
              ? `${item.label}: To be confirmed`
              : `${item.label} — ${item.value}`,
          isConfirmed: item.tier === 'CONFIRMED',
          completed: false,
        }));

  const questions: ClientQuestion[] = data.questions.flatMap((q): ClientQuestion[] => {
    const itemId = labelToId.get(q.relatedItemLabel.trim().toLowerCase());
    if (!itemId) return [];
    const item = items.find((i) => i.id === itemId);
    if (!item || item.tier === 'CONFIRMED') return [];
    return [
      {
        id: generateId('qst'),
        itemId,
        priority: q.priority,
        question: q.question.trim(),
        whyItMatters: q.whyItMatters.trim(),
        quotedContext: item.verbatimQuote ?? null,
        inputType: q.inputType,
        options: q.options?.length ? q.options : undefined,
      },
    ];
  });

  const rank = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  questions.sort((a, b) => rank[a.priority] - rank[b.priority]);

  const confirmedCount = items.filter((i) => i.tier === 'CONFIRMED').length;
  const unclearCount = items.filter((i) => i.tier === 'UNCLEAR').length;
  const missingCount = items.filter((i) => i.tier === 'MISSING').length;

  return {
    id: generateId('brf'),
    title: data.title.trim(),
    rawMessage,
    detectedLanguage: data.detectedLanguage,
    outputLanguage: resolvedOutputLanguage,
    analysisEngine: 'gemini',
    readinessScore: calculateReadinessScore(confirmedCount, unclearCount, missingCount),
    isLocked: false,
    lockedAt: null,
    items,
    vagueTerms,
    unsettledDecisions,
    checklist,
    questions,
    activeClarityLink: null,
    clarityReceipt: [],
    events: [
      {
        id: generateId('evt'),
        at: now,
        source: 'Original Request',
        kind: 'AUDIT',
        title: `${items.length} requirements extracted & quote-verified (Gemini)`,
        note: `${confirmedCount} confirmed, ${unclearCount} unclear, ${missingCount} missing.`,
      },
    ],
    scopeChecks: [],
  };
}

export async function generateFollowUpWithGemini(
  brief: BriefDetail,
  item: AuditItem,
  answer: string
): Promise<ClientQuestion[] | null> {
  if (!isGeminiConfigured()) return null;

  const existingQuestions = brief.questions.map((q) => q.question).join('\n- ');
  const prompt = [
    'You are BriefReady, a Zero-Fabrication Scoping Firewall.',
    'The user just answered a clarification question on a project brief.',
    'Decide whether 1 concise, genuinely useful follow-up question is needed to remove remaining ambiguity for THIS specific requirement. If the answer is already concrete and actionable, return an empty questions array.',
    'Never duplicate existing open questions.',
    `Project title: ${brief.title}`,
    `Requirement (${item.category}): ${item.label}`,
    `Answer given: "${answer}"`,
    `Existing open questions:\n- ${existingQuestions || 'None'}`,
    'Return ONLY JSON: { "questions": [{ "priority": "HIGH"|"MEDIUM"|"LOW", "question": "...", "whyItMatters": "...", "inputType": "option_pills"|"date_picker"|"binary_toggle"|"text", "options": ["..."] }] }',
  ].join('\n');

  const rawJson = await callGeminiJson(prompt);
  if (!rawJson) return null;

  const parsed = geminiFollowUpOutputSchema.safeParse(rawJson);
  if (!parsed.success) return null;

  return parsed.data.questions.map((q) => ({
    id: generateId('qst'),
    itemId: item.id,
    priority: q.priority,
    question: q.question.trim(),
    whyItMatters: q.whyItMatters.trim(),
    quotedContext: item.verbatimQuote ?? null,
    inputType: q.inputType,
    options: q.options?.length ? q.options : undefined,
    isFollowUp: true,
  }));
}

export async function evaluateScopeCreepWithGemini(
  brief: BriefDetail,
  newMessage: string
): Promise<ScopeCheckResponse | null> {
  if (!isGeminiConfigured()) return null;

  const baselineSummary = brief.items
    .map(
      (i) =>
        `- [${i.tier}/${i.category}] ${i.label}: ${i.value}${
          i.verbatimQuote ? ` (Quote: "${i.verbatimQuote}")` : ''
        }`
    )
    .join('\n');

  const prompt = [
    'You are BriefReady ScopeGuard. Compare the new mid-project client message against the locked baseline.',
    'For each distinct request in the new message, classify it as IN_SCOPE, GREY_AREA, or OUT_OF_SCOPE.',
    'CRITICAL RULE: A separate product or platform (such as a native iOS/Android mobile app requested against an approved website-only baseline) MUST be classified as OUT_OF_SCOPE and described as a distinct separate project/product — NEVER as an addition to the website merely because it relates to the same business. Always preserve the approved baseline untouched.',
    'Every newMessageQuote MUST be an exact verbatim quote from the new message.',
    'Every baselineQuote MUST be an exact verbatim quote from the baseline (or the primary website deliverable quote when showing the boundary, or null if unmatched).',
    'Write a polite, firm draft changeOrderReply that protects approved scope, timeline, and budget.',
    'Return ONLY JSON: { "diffs": [{ "requestedText", "verdict", "newMessageQuote", "baselineQuote", "rationale", "suggestedImpact" }], "changeOrderReply" }.',
    '',
    `PROJECT: ${brief.title}`,
    'BASELINE:',
    baselineSummary,
    '',
    'NEW CLIENT MESSAGE:',
    newMessage,
  ].join('\n');

  const rawJson = await callGeminiJson(prompt);
  if (!rawJson) return null;

  const parsed = geminiScopeCheckOutputSchema.safeParse(rawJson);
  if (!parsed.success) return null;

  const checkedAt = new Date().toISOString();
  const diffs: ScopeDiffItem[] = parsed.data.diffs.map((d) => {
    const verifiedNew = verifySubstringQuote(newMessage, d.newMessageQuote);
    return {
      id: generateId('dif'),
      requestedText: d.requestedText,
      verdict: d.verdict,
      newMessageQuote: verifiedNew?.quote ?? d.newMessageQuote,
      baselineQuote: d.baselineQuote ?? null,
      rationale: d.rationale,
      suggestedImpact: d.suggestedImpact,
    };
  });

  return {
    briefId: brief.id,
    checkedAt,
    summary: {
      inScopeCount: diffs.filter((d) => d.verdict === 'IN_SCOPE').length,
      greyAreaCount: diffs.filter((d) => d.verdict === 'GREY_AREA').length,
      outOfScopeCount: diffs.filter((d) => d.verdict === 'OUT_OF_SCOPE').length,
    },
    diffs,
    changeOrderReply: parsed.data.changeOrderReply,
  };
}
