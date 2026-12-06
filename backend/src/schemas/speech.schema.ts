import { z } from 'zod';

export const SARVAM_LOCALES = ['en-IN', 'ta-IN', 'hi-IN'] as const;

export const speechTranscribeBodySchema = z.object({
  languageCode: z.enum(SARVAM_LOCALES).optional()
});

export const sarvamResponseSchema = z.object({
  request_id: z.string().optional(),
  transcript: z.string(),
  language_code: z.string().nullable().optional()
});

export type SarvamLocale = (typeof SARVAM_LOCALES)[number];
export type SpeechTranscribeBody = z.infer<typeof speechTranscribeBodySchema>;

export interface SpeechTranscribeResult {
  transcript: string;
  detectedLanguage: string;
}
