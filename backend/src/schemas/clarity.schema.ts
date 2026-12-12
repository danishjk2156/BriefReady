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

export const DELEGATED_ENGLISH_VALUE = "Delegated to freelancer's professional discretion";

export const clarityAnswerByQuestionSchema = z
  .object({
    questionId: z.string().min(1),
    answer: z.string().trim().max(2000).optional().default(''),
    isCustom: z.boolean().optional().default(false),
    delegatedToFreelancer: z.boolean().optional().default(false),
    language: clarityLanguageSchema.optional()
  })
  .superRefine((val, ctx) => {
    if (!val.delegatedToFreelancer && val.answer.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Answer cannot be empty.',
        path: ['answer']
      });
    }
  });

export const clarityAnswerByItemSchema = z
  .object({
    itemId: z.string().min(1),
    value: z.string().trim().max(2000).optional().default(''),
    isCustom: z.boolean().optional().default(true),
    delegatedToFreelancer: z.boolean().optional().default(false),
    language: clarityLanguageSchema.optional()
  })
  .superRefine((val, ctx) => {
    if (!val.delegatedToFreelancer && val.value.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Answer cannot be empty.',
        path: ['value']
      });
    }
  });

export const clarityAnswerInputSchema = z.union([
  clarityAnswerByQuestionSchema,
  clarityAnswerByItemSchema
]);

export const claritySubmitSchema = z.object({
  answers: z.array(clarityAnswerInputSchema).optional().default([]),
  decision: z.enum(['approved', 'deferred']).optional(),
  signerName: z.string().trim().max(120).optional(),
  signerRole: z.string().trim().max(120).optional(),
  acknowledged: z.boolean().optional(),
  requireSignOff: z.boolean().optional()
});

export interface ClarityFlaggedField {
  questionId: string;
  itemId: string;
  reason: string;
}

export type TranslatedQuestionVariant = z.infer<typeof translatedQuestionVariantSchema>;
export type ClarityTranslationsMap = z.infer<typeof clarityTranslationsMapSchema>;
export type ClarityAnswerInput = z.infer<typeof clarityAnswerInputSchema>;
export type ClaritySubmitRequest = z.infer<typeof claritySubmitSchema>;

export interface NormalizedClarityAnswer {
  questionId?: string;
  itemId?: string;
  answer: string;
  isCustom: boolean;
  delegatedToFreelancer?: boolean;
  language?: ClarityLanguage;
  englishGloss?: string | null;
}

export function normalizeClarityAnswers(
  answers: ClarityAnswerInput[]
): NormalizedClarityAnswer[] {
  return answers.map((a) => {
    const delegated = Boolean(a.delegatedToFreelancer);
    if ('questionId' in a) {
      return {
        questionId: a.questionId,
        answer: delegated ? DELEGATED_ENGLISH_VALUE : a.answer,
        isCustom: a.isCustom ?? false,
        delegatedToFreelancer: delegated,
        language: a.language
      };
    }
    return {
      itemId: a.itemId,
      answer: delegated ? DELEGATED_ENGLISH_VALUE : a.value,
      isCustom: a.isCustom ?? true,
      delegatedToFreelancer: delegated,
      language: a.language
    };
  });
}

export { CLARITY_LANGUAGES };
