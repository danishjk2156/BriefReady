import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  llmAuditOutputSchema,
  type AuditRequest,
  type ClarityLanguage,
  type LlmAuditOutput
} from '../schemas/audit.schema.js';
import {
  defaultAdaptionClient,
  type StreamingTextRunner
} from './adaptionClient.js';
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
1. Extract explicit items across the 5 categories: DELIVERABLE, FEATURE, CONSTRAINT, DATE, RESPONSIBILITY.
2. Label every item with tier:
   - CONFIRMED: Explicitly and unambiguously stated in rawMessage with an exact contiguous verbatimQuote.
   - UNCLEAR: Mentioned vaguely/subjectively (e.g., "modern", "simple", "ASAP") with an exact contiguous verbatimQuote and value: "To be confirmed".
   - MISSING: Critical omitted project detail (e.g., budget, deadline, content ownership, revision rounds) with verbatimQuote: null and value: "To be confirmed".
3. Flag subjective/vague terms in "vagueTerms" with exact quote from rawMessage and risk explanation.
4. List omitted project risks in "unsettledDecisions".
5. Build a fact-only "checklist" (isConfirmed: true for confirmed facts; "...: To be confirmed" with isConfirmed: false for unresolved items).
6. Output prioritized clarifying "questions" (HIGH, MEDIUM, LOW) linked via "itemId" to UNCLEAR/MISSING items with inputType ("date_picker" | "option_pills" | "binary_toggle" | "text").

OUTPUT FORMAT (return valid JSON ONLY):
{
  "title": "string",
  "detectedLanguage": "en | ta | hi | ...",
  "items": [
    {
      "id": "itm_1",
      "category": "DELIVERABLE | FEATURE | CONSTRAINT | DATE | RESPONSIBILITY",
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
  verified: VerifiedAuditResult;
  unsettledDecisions: LlmAuditOutput['unsettledDecisions'];
  checklist: LlmAuditOutput['checklist'];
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
  const verified = verifyAuditOutput(
    nfcInputMessage,
    parsedAudit,
    new Date().toISOString()
  );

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

  return {
    title: parsedAudit.title,
    detectedLanguage: parsedAudit.detectedLanguage,
    verified,
    unsettledDecisions: parsedAudit.unsettledDecisions,
    checklist
  };
}
