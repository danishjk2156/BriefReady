import { parseBuffer } from 'music-metadata';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  sarvamResponseSchema,
  type SarvamLocale,
  type SpeechTranscribeResult
} from '../schemas/speech.schema.js';

const SARVAM_STT_URL = 'https://api.sarvam.ai/speech-to-text';
const ALLOWED_AUDIO_MIME_PREFIXES = ['audio/', 'video/webm'];

export interface TranscribeAudioInput {
  buffer: Buffer;
  mimeType: string;
  originalName?: string;
  languageCode?: SarvamLocale;
}

export interface SpeechProvider {
  transcribe(input: TranscribeAudioInput): Promise<SpeechTranscribeResult>;
}

export async function inspectAudioDurationSeconds(
  buffer: Buffer,
  mimeType: string
): Promise<number | null> {
  try {
    const metadata = await parseBuffer(new Uint8Array(buffer), mimeType, {
      duration: true
    });
    return typeof metadata.format.duration === 'number' ? metadata.format.duration : null;
  } catch {
    return null;
  }
}

export class SarvamSpeechClient implements SpeechProvider {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly durationInspector: (
    buf: Buffer,
    mime: string
  ) => Promise<number | null>;

  constructor(options?: {
    apiKey?: string;
    model?: string;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
    durationInspector?: (buf: Buffer, mime: string) => Promise<number | null>;
  }) {
    this.apiKey = options?.apiKey ?? env.SARVAM_API_KEY;
    this.model = options?.model ?? env.SARVAM_STT_MODEL;
    this.timeoutMs = options?.timeoutMs ?? 30000;
    this.fetchImpl = options?.fetchImpl ?? fetch;
    this.durationInspector = options?.durationInspector ?? inspectAudioDurationSeconds;
  }

  public async transcribe(input: TranscribeAudioInput): Promise<SpeechTranscribeResult> {
    const isAllowedMime = ALLOWED_AUDIO_MIME_PREFIXES.some((prefix) =>
      input.mimeType.toLowerCase().startsWith(prefix)
    );
    if (!isAllowedMime) {
      throw new AppError(
        400,
        'UNSUPPORTED_AUDIO_FORMAT',
        `Unsupported audio MIME type '${input.mimeType}'.`
      );
    }

    if (input.buffer.length === 0) {
      throw new AppError(400, 'EMPTY_AUDIO_FILE', 'Uploaded audio file is empty.');
    }

    const maxBytes = env.MAX_UPLOAD_FILE_MB * 1024 * 1024;
    if (input.buffer.length > maxBytes) {
      throw new AppError(
        400,
        'FILE_TOO_LARGE',
        `Audio file exceeds the ${env.MAX_UPLOAD_FILE_MB}MB limit.`
      );
    }

    const duration = await this.durationInspector(input.buffer, input.mimeType);
    if (duration !== null && duration > env.MAX_AUDIO_DURATION_SEC) {
      throw new AppError(
        400,
        'AUDIO_DURATION_EXCEEDED',
        `Audio duration (${Math.ceil(duration)}s) exceeds the ${env.MAX_AUDIO_DURATION_SEC}s limit.`
      );
    }

    if (!this.apiKey) {
      throw new AppError(
        502,
        'SARVAM_API_KEY_MISSING',
        'SARVAM_API_KEY is not configured on the server.'
      );
    }

    const form = new FormData();
    const audioBlob = new Blob([new Uint8Array(input.buffer)], { type: input.mimeType });
    form.append('file', audioBlob, input.originalName ?? 'recording.webm');
    form.append('model', this.model);
    form.append('mode', 'transcribe');
    if (input.languageCode) {
      form.append('language_code', input.languageCode);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(SARVAM_STT_URL, {
        method: 'POST',
        headers: {
          'api-subscription-key': this.apiKey
        },
        body: form,
        signal: controller.signal
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new AppError(
          502,
          'SARVAM_UPSTREAM_ERROR',
          `Sarvam AI responded with HTTP ${response.status}.`,
          errText.slice(0, 500) || null
        );
      }

      const rawJson: unknown = await response.json();
      const parsed = sarvamResponseSchema.parse(rawJson);

      return {
        transcript: parsed.transcript,
        detectedLanguage: parsed.language_code ?? input.languageCode ?? 'en-IN'
      };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      if (
        error &&
        typeof error === 'object' &&
        'name' in error &&
        (error as { name: unknown }).name === 'AbortError'
      ) {
        throw new AppError(
          504,
          'SARVAM_TIMEOUT',
          `Sarvam AI speech-to-text timed out after ${this.timeoutMs}ms.`
        );
      }
      throw new AppError(
        502,
        'SARVAM_UPSTREAM_ERROR',
        'Failed to transcribe audio with Sarvam AI.',
        error instanceof Error ? error.message : null
      );
    } finally {
      clearTimeout(timer);
    }
  }
}

export const defaultSarvamSpeechClient = new SarvamSpeechClient();
