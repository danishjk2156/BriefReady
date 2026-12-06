import { z } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import type { ClarifyingQuestion } from '../schemas/audit.schema.js';
import {
  clarityTranslationsMapSchema,
  type ClarityTranslationsMap,
  type NormalizedClarityAnswer
} from '../schemas/clarity.schema.js';
import {
  defaultAdaptionClient,
  type StreamingTextRunner
} from './adaptionClient.js';

function stripJsonCodeFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
  return fenced?.[1] ? fenced[1].trim() : trimmed;
}

const TAMIL_OR_HINDI_SCRIPT_REGEX = /[\u0B80-\u0BFF\u0900-\u097F]/;

export const DELEGATION_LABELS = {
  en: "Leave to freelancer's discretion",
  ta: 'ஃப்ரீலான்ஸரின் விருப்பத்திற்கு விடவும்',
  hi: 'फ्रीलांसर के विवेक पर छोड़ें'
} as const;

export function containsTamilOrHindiScript(text: string): boolean {
  return TAMIL_OR_HINDI_SCRIPT_REGEX.test(text);
}

const TRANSLATE_QUESTIONS_INSTRUCTION = `You are a precise technical translator for BriefReady Clarity Links.
Translate every clarifying question and its option pills into ALL 3 languages:
- "en": English
- "ta": Tamil (தமிழ்)
- "hi": Hindi (हिन्दी)

RULES:
1. Preserve every question's exact "id" and "itemId".
2. Translate "question" naturally and clearly for a non-technical client.
3. If "options" is an array of strings, translate each option in the exact same array order. If "options" is null or omitted, return null.
4. Do NOT add new questions or invent extra options.

OUTPUT FORMAT (return valid JSON ONLY):
{
  "en": [{ "id": "q_1", "itemId": "itm_2", "question": "string", "options": ["string"] | null }],
  "ta": [{ "id": "q_1", "itemId": "itm_2", "question": "string", "options": ["string"] | null }],
  "hi": [{ "id": "q_1", "itemId": "itm_2", "question": "string", "options": ["string"] | null }]
}`;

export async function translateQuestionsToThreeLanguages(
  questions: ClarifyingQuestion[],
  llmRunner: StreamingTextRunner = defaultAdaptionClient
): Promise<ClarityTranslationsMap> {
  const compactQuestions = questions.map((q) => ({
    id: q.id,
    itemId: q.itemId,
    question: q.question,
    options: q.options ?? null
  }));

  const rawText = await llmRunner.generateText({
    model: env.ADAPTION_MODEL,
    temperature: 0.1,
    reasoningEffort: 'none',
    systemInstruction: TRANSLATE_QUESTIONS_INSTRUCTION,
    input: JSON.stringify({ questions: compactQuestions }),
    textFormat: { type: 'json_object' }
  });

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripJsonCodeFences(rawText));
  } catch (err) {
    throw new AppError(
      502,
      'CLARITY_TRANSLATION_ERROR',
      'Failed to parse Clarity Link translations JSON from model.',
      err instanceof Error ? err.message : null
    );
  }

  const parsed = clarityTranslationsMapSchema.parse(parsedJson);
  const byIdEn = new Map(parsed.en.map((v) => [v.id, v]));
  const byIdTa = new Map(parsed.ta.map((v) => [v.id, v]));
  const byIdHi = new Map(parsed.hi.map((v) => [v.id, v]));

  const reconcileOptions = (
    sourceOpts: string[] | null | undefined,
    translatedOpts: string[] | null | undefined
  ): string[] | null => {
    if (!sourceOpts || sourceOpts.length === 0) {
      return translatedOpts && translatedOpts.length > 0 ? translatedOpts : null;
    }
    const base = translatedOpts ?? [];
    return sourceOpts.map((opt, idx) => base[idx]?.trim() || opt);
  };

  return {
    en: questions.map((q) => {
      const tr = byIdEn.get(q.id);
      return {
        id: q.id,
        itemId: q.itemId,
        question: q.question || tr?.question || '',
        options: q.options && q.options.length > 0 ? [...q.options] : null
      };
    }),
    ta: questions.map((q) => {
      const tr = byIdTa.get(q.id);
      return {
        id: q.id,
        itemId: q.itemId,
        question: tr?.question || q.question,
        options: reconcileOptions(q.options, tr?.options)
      };
    }),
    hi: questions.map((q) => {
      const tr = byIdHi.get(q.id);
      return {
        id: q.id,
        itemId: q.itemId,
        question: tr?.question || q.question,
        options: reconcileOptions(q.options, tr?.options)
      };
    })
  };
}

const GLOSS_SCHEMA = z.object({
  englishGloss: z.string().min(1)
});

export async function translateCustomAnswerToEnglishGloss(
  answerText: string,
  llmRunner: StreamingTextRunner = defaultAdaptionClient
): Promise<string> {
  const rawText = await llmRunner.generateText({
    model: env.ADAPTION_MODEL,
    temperature: 0.1,
    reasoningEffort: 'none',
    systemInstruction:
      'Translate the client answer (Tamil or Hindi) into a concise, literal English gloss without adding any assumptions. Return JSON ONLY: {"englishGloss": "..."}',
    input: answerText,
    textFormat: { type: 'json_object' }
  });

  try {
    const parsed = GLOSS_SCHEMA.parse(JSON.parse(stripJsonCodeFences(rawText)));
    return parsed.englishGloss.trim();
  } catch {
    return answerText;
  }
}

export async function enrichAnswersWithEnglishGloss(
  answers: NormalizedClarityAnswer[],
  questions: ClarifyingQuestion[],
  translations: ClarityTranslationsMap | null,
  llmRunner: StreamingTextRunner = defaultAdaptionClient
): Promise<NormalizedClarityAnswer[]> {
  const questionById = new Map(questions.map((q) => [q.id, q]));
  const questionByItemId = new Map(questions.map((q) => [q.itemId, q]));

  return Promise.all(
    answers.map(async (ans) => {
      if (ans.delegatedToFreelancer) {
        return { ...ans, englishGloss: '[Client Delegated]' };
      }
      const matchedQ = ans.questionId
        ? questionById.get(ans.questionId)
        : ans.itemId
          ? questionByItemId.get(ans.itemId)
          : undefined;

      // If client selected a translated option pill, map directly to its pre-translated English pill
      if (matchedQ && translations) {
        const enVariant = translations.en.find((v) => v.id === matchedQ.id);
        for (const lang of ['ta', 'hi'] as const) {
          const langVariant = translations[lang].find((v) => v.id === matchedQ.id);
          const idx = langVariant?.options?.indexOf(ans.answer) ?? -1;
          if (idx >= 0 && enVariant?.options?.[idx]) {
            return { ...ans, englishGloss: enVariant.options[idx] };
          }
        }
      }

      const needsGloss =
        containsTamilOrHindiScript(ans.answer) ||
        (ans.isCustom && (ans.language === 'ta' || ans.language === 'hi'));

      if (!needsGloss) {
        return { ...ans, englishGloss: null };
      }

      const englishGloss = await translateCustomAnswerToEnglishGloss(ans.answer, llmRunner);
      return { ...ans, englishGloss };
    })
  );
}
