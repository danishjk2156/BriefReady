import { z } from 'zod';
import {
  CLARITY_LANGUAGES,
  clarityLanguageSchema,
  type ClarityLanguage
} from './audit.schema.js';

export const translatedQuestionVariantSchema = z.object({
  id: z.string().min(1),
  itemId: z.string().min(1),
  question: z.string().min(1),
  options: z.array(z.string().min(1)).nullable().optional().default(null)
});

export const clarityTranslationsMapSchema = z.object({
  en: z.array(translatedQuestionVariantSchema),
  ta: z.array(translatedQuestionVariantSchema),
  hi: z.array(translatedQuestionVariantSchema)
});

export const clarityAnswerByQuestionSchema = z.object({
  questionId: z.string().min(1),
  answer: z.string().trim().min(1, 'Answer cannot be empty.').max(2000),
  isCustom: z.boolean().optional().default(false),
  language: clarityLanguageSchema.optional()
});

export const clarityAnswerByItemSchema = z.object({
  itemId: z.string().min(1),
  value: z.string().trim().min(1, 'Answer cannot be empty.').max(2000),
  isCustom: z.boolean().optional().default(true),
  language: clarityLanguageSchema.optional()
});

export const clarityAnswerInputSchema = z.union([
  clarityAnswerByQuestionSchema,
  clarityAnswerByItemSchema
]);

export const claritySubmitSchema = z.object({
  answers: z
    .array(clarityAnswerInputSchema)
    .min(1, 'At least one question answer must be submitted.')
});

export type TranslatedQuestionVariant = z.infer<typeof translatedQuestionVariantSchema>;
export type ClarityTranslationsMap = z.infer<typeof clarityTranslationsMapSchema>;
export type ClarityAnswerInput = z.infer<typeof clarityAnswerInputSchema>;
export type ClaritySubmitRequest = z.infer<typeof claritySubmitSchema>;

export interface NormalizedClarityAnswer {
  questionId?: string;
  itemId?: string;
  answer: string;
  isCustom: boolean;
  language?: ClarityLanguage;
  englishGloss?: string | null;
}

export function normalizeClarityAnswers(
  answers: ClarityAnswerInput[]
): NormalizedClarityAnswer[] {
  return answers.map((a) => {
    if ('questionId' in a) {
      return {
        questionId: a.questionId,
        answer: a.answer,
        isCustom: a.isCustom ?? false,
        language: a.language
      };
    }
    return {
      itemId: a.itemId,
      answer: a.value,
      isCustom: a.isCustom ?? true,
      language: a.language
    };
  });
}

export { CLARITY_LANGUAGES };
