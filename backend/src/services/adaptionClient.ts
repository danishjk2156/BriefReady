import { z } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export type AdaptionInputContentPart =
  | { type: 'input_text'; text: string }
  | { type: 'input_image'; image_url: string };

export interface AdaptionInputMessage {
  role: 'user' | 'assistant' | 'system';
  content: AdaptionInputContentPart[];
}

export type AdaptionInput = string | AdaptionInputMessage[];

export interface AdaptionTextRequest {
  input: AdaptionInput;
  systemInstruction: string;
  model?: string;
  temperature?: number;
  reasoningEffort?: 'none' | 'low' | 'medium' | 'high';
  textFormat?: { type: 'json_object' } | { type: 'text' };
  maxOutputTokens?: number;
  timeoutMs?: number;
}

export interface VisionOcrResult {
  extractedText: string;
  visualStyleSummary?: string;
}

export interface VisionOcrRunner {
  extractTextFromImage(input: {
    buffer: Buffer;
    mimeType: string;
    includeVisualStyle?: boolean;
  }): Promise<string | VisionOcrResult>;
}

export interface StreamingTextRunner {
  streamText(
    request: AdaptionTextRequest,
    onChunk: (delta: string) => void
  ): Promise<string>;
  generateText(request: AdaptionTextRequest): Promise<string>;
}

interface RawResponsesApiOutput {
  output_text?: unknown;
  output?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: unknown;
    }>;
  }>;
}

const RETRYABLE_HTTP_STATUSES = new Set([429, 500, 502, 503, 504]);

class UpstreamHttpError extends Error {
  public readonly status: number;
  public readonly bodySnippet: string;
  public readonly model: string;

  constructor(status: number, bodySnippet: string, model: string) {
    super(`Adaption API responded with HTTP ${status} (model=${model}): ${bodySnippet}`);
    this.name = 'UpstreamHttpError';
    this.status = status;
    this.bodySnippet = bodySnippet;
    this.model = model;
  }
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = 'name' in err ? String((err as { name: unknown }).name) : '';
  const message = 'message' in err ? String((err as { message: unknown }).message) : '';
  return name === 'AbortError' || message.toLowerCase().includes('abort');
}

export function extractOutputText(payload: RawResponsesApiOutput): string | null {
  if (typeof payload.output_text === 'string' && payload.output_text.trim().length > 0) {
    return payload.output_text;
  }

  if (Array.isArray(payload.output)) {
    const chunks: string[] = [];
    for (const item of payload.output) {
      if (item.type === 'reasoning' || !Array.isArray(item.content)) continue;
      for (const part of item.content) {
        if (
          part.type !== 'reasoning_text' &&
          typeof part.text === 'string' &&
          part.text.trim().length > 0
        ) {
          chunks.push(part.text);
        }
      }
    }
    if (chunks.length > 0) {
      return chunks.join('\n');
    }
  }

  return null;
}

export function buildFlatJsonSchema(schema: z.ZodTypeAny): Record<string, unknown> {
  return z.toJSONSchema(schema, { unrepresentable: 'any' }) as Record<string, unknown>;
}

export class AdaptionResponsesClient implements VisionOcrRunner, StreamingTextRunner {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly defaultModel: string;
  private readonly visionModel: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options?: {
    apiKey?: string;
    baseUrl?: string;
    defaultModel?: string;
    visionModel?: string;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
  }) {
    this.apiKey = options?.apiKey ?? env.ADAPTION_API_KEY;
    this.baseUrl = (options?.baseUrl ?? env.ADAPTION_BASE_URL).replace(/\/+$/, '');
    this.defaultModel = options?.defaultModel ?? env.ADAPTION_MODEL;
    this.visionModel = options?.visionModel ?? env.ADAPTION_VISION_MODEL;
    this.timeoutMs = options?.timeoutMs ?? env.ADAPTION_TIMEOUT_MS;
    this.fetchImpl = options?.fetchImpl ?? fetch;
  }

  public async generateText(request: AdaptionTextRequest): Promise<string> {
    if (!this.apiKey) {
      throw new AppError(
        502,
        'ADAPTION_API_KEY_MISSING',
        'ADAPTION_API_KEY is not configured on the server.'
      );
    }

    const endpoint = `${this.baseUrl}/responses`;
    const usedModel = request.model ?? this.defaultModel;
    const timeoutMs = request.timeoutMs ?? this.timeoutMs;
    const body: Record<string, unknown> = {
      model: usedModel,
      instructions: request.systemInstruction,
      input: request.input,
      temperature: request.temperature ?? 0.1,
      reasoning: {
        effort: request.reasoningEffort ?? 'none'
      }
    };
    if (request.maxOutputTokens !== undefined) {
      body.max_output_tokens = request.maxOutputTokens;
    }
    if (request.textFormat) {
      body.text = { format: request.textFormat };
    }

    let lastError: unknown = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await this.fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`
          },
          body: JSON.stringify(body),
          signal: controller.signal
        });

        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          const snippet = errBody.slice(0, 500);
          console.error(
            `[AdaptionClient] HTTP ${response.status} from ${endpoint} (model=${usedModel}, attempt=${attempt + 1}): ${snippet}`
          );

          if (!RETRYABLE_HTTP_STATUSES.has(response.status)) {
            const clientStatus =
              response.status >= 400 && response.status < 500 ? response.status : 502;
            throw new AppError(
              clientStatus,
              'ADAPTION_UPSTREAM_ERROR',
              `Adaption API error (HTTP ${response.status}, model=${usedModel}): ${snippet || 'Empty error response.'}`,
              snippet || null
            );
          }

          throw new UpstreamHttpError(response.status, snippet, usedModel);
        }

        const payload = (await response.json()) as RawResponsesApiOutput;
        const outputText = extractOutputText(payload);
        if (!outputText) {
          throw new Error(`Adaption Responses API (model=${usedModel}) returned an empty output_text.`);
        }

        return outputText.trim();
      } catch (error) {
        if (error instanceof AppError) {
          throw error;
        }
        lastError = error;
      } finally {
        clearTimeout(timer);
      }
    }

    if (isAbortError(lastError)) {
      throw new AppError(
        504,
        'ADAPTION_TIMEOUT',
        `Adaption API (model=${usedModel}) timed out after ${timeoutMs}ms (including retry).`
      );
    }

    if (lastError instanceof UpstreamHttpError) {
      throw new AppError(
        502,
        'ADAPTION_UPSTREAM_ERROR',
        `Adaption API failed after retry (HTTP ${lastError.status}, model=${lastError.model}): ${lastError.bodySnippet || 'Empty error response.'}`,
        lastError.bodySnippet || null
      );
    }

    throw new AppError(
      502,
      'ADAPTION_UPSTREAM_ERROR',
      lastError instanceof Error
        ? `Adaption API (model=${usedModel}) failed after retry: ${lastError.message}`
        : 'Failed to obtain response from Adaption API after retry.',
      lastError instanceof Error ? lastError.message : null
    );
  }

  public async streamText(
    request: AdaptionTextRequest,
    onChunk: (delta: string) => void
  ): Promise<string> {
    if (!this.apiKey) {
      throw new AppError(
        502,
        'ADAPTION_API_KEY_MISSING',
        'ADAPTION_API_KEY is not configured on the server.'
      );
    }

    const endpoint = `${this.baseUrl}/responses`;
    const body: Record<string, unknown> = {
      model: request.model ?? this.defaultModel,
      instructions: request.systemInstruction,
      input: request.input,
      temperature: request.temperature ?? 0.1,
      reasoning: {
        effort: request.reasoningEffort ?? 'none'
      },
      stream: true
    };
    if (request.textFormat) {
      body.text = { format: request.textFormat };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });

      if (!response.ok || !response.body) {
        const errBody = await response.text().catch(() => '');
        throw new AppError(
          502,
          'ADAPTION_UPSTREAM_ERROR',
          `Adaption streaming API responded with HTTP ${response.status}.`,
          errBody.slice(0, 500) || null
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let assembledText = '';
      let completedFallbackText = '';

      const processBlock = (block: string) => {
        const lines = block.split(/\r?\n/);
        const dataLines: string[] = [];
        for (const line of lines) {
          if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trimStart());
          }
        }
        if (dataLines.length === 0) return;
        const dataStr = dataLines.join('\n').trim();
        if (!dataStr || dataStr === '[DONE]') return;

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(dataStr) as Record<string, unknown>;
        } catch {
          return;
        }

        const eventType = typeof parsed.type === 'string' ? parsed.type : '';
        if (eventType === 'response.output_text.delta' && typeof parsed.delta === 'string') {
          assembledText += parsed.delta;
          onChunk(parsed.delta);
          return;
        }
        if (eventType === 'response.output_text.done' && typeof parsed.text === 'string') {
          completedFallbackText = parsed.text;
          return;
        }
        if (eventType === 'response.completed' && parsed.response) {
          const extracted = extractOutputText(parsed.response as RawResponsesApiOutput);
          if (extracted) {
            completedFallbackText = extracted;
          }
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let sepMatch: RegExpExecArray | null;
        while ((sepMatch = /\r?\n\r?\n/.exec(buffer)) !== null) {
          const block = buffer.slice(0, sepMatch.index);
          buffer = buffer.slice(sepMatch.index + sepMatch[0].length);
          if (block.trim().length > 0) {
            processBlock(block);
          }
        }
      }

      const tail = (buffer + decoder.decode()).trim();
      if (tail.length > 0) {
        processBlock(tail);
      }

      const finalOutput = (assembledText || completedFallbackText).trim();
      if (!finalOutput) {
        throw new AppError(
          502,
          'ADAPTION_EMPTY_STREAM',
          'Adaption streaming API completed with empty output.'
        );
      }

      return finalOutput;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      if (isAbortError(error)) {
        throw new AppError(
          504,
          'ADAPTION_TIMEOUT',
          `Adaption streaming API timed out after ${this.timeoutMs}ms.`
        );
      }
      throw new AppError(
        502,
        'ADAPTION_UPSTREAM_ERROR',
        'Failed while streaming response from Adaption API.',
        error instanceof Error ? error.message : null
      );
    } finally {
      clearTimeout(timer);
    }
  }

  public async generateStructuredJson<T>(
    schema: z.ZodType<T>,
    request: Omit<AdaptionTextRequest, 'textFormat'>
  ): Promise<T> {
    const raw = await this.generateText({
      ...request,
      reasoningEffort: 'none',
      textFormat: { type: 'json_object' }
    });
    const trimmed = raw.trim().replace(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i, '$1').trim();
    return schema.parse(JSON.parse(trimmed));
  }

  public async extractTextFromImage(input: {
    buffer: Buffer;
    mimeType: string;
    includeVisualStyle?: boolean;
    objective?: string;
  }): Promise<VisionOcrResult> {
    const validMime =
      input.mimeType === 'image/png' ||
      input.mimeType === 'image/webp' ||
      input.mimeType === 'image/jpeg'
        ? input.mimeType
        : 'image/jpeg';
    const base64 = input.buffer.toString('base64');
    const requestPayload = {
      temperature: 0.0,
      reasoningEffort: 'none' as const,
      maxOutputTokens: 1024,
      timeoutMs: Math.min(this.timeoutMs, 25000),
      systemInstruction: [
        'You are a strictly observational OCR & visual/functional reference analyzer.',
        'Analyze any attached image (UI screenshot, wireframe, mockup, brochure, menu, or document) and return EXACTLY three compact, strictly observational blocks using these exact headers:',
        '1. [Extracted Text]: Transcribe all readable text visible in the image verbatim, preserving the exact original script and language (English, Tamil, Hindi, etc.), numbers, punctuation, and line breaks. Write "(None visible)" if no readable text is present.',
        '2. [Visual Style Summary]: Write 1-2 concise sentences describing only the visible color palette, typography feel, and visual mood. Write "(Not applicable)" if it is a plain text document with no visual styling.',
        '3. [Observed UI & Actions]: Provide a concise comma-separated list of directly visible components, layout sections, or interactive elements (e.g., "3-column pricing table, sticky navbar, booking CTA button, search filter bar"). Write "(None visible)" if none are present.',
        'STRICT ZERO-FABRICATION RULE: Never invent unseen behavior, hidden workflows, backend logic, dates, budgets, or unstated requirements.'
      ].join('\n'),
      input: [
        {
          role: 'user' as const,
          content: [
            {
              type: 'input_text' as const,
              text: input.objective
                ? `Objective: ${input.objective}\nReturn the three strictly observational blocks ([Extracted Text], [Visual Style Summary], and [Observed UI & Actions]) focused specifically on this objective.`
                : 'Return the three strictly observational blocks: [Extracted Text], [Visual Style Summary], and [Observed UI & Actions].'
            },
            {
              type: 'input_image' as const,
              image_url: `data:${validMime};base64,${base64}`
            }
          ]
        }
      ]
    };

    let raw: string;
    try {
      raw = await this.generateText({
        ...requestPayload,
        model: this.visionModel
      });
    } catch (primaryErr) {
      const fallbackModel = env.ADAPTION_VISION_FALLBACK_MODEL?.trim();
      const isTransient =
        primaryErr instanceof AppError &&
        (primaryErr.statusCode >= 500 || primaryErr.statusCode === 429);
      if (fallbackModel && fallbackModel !== this.visionModel && isTransient) {
        console.warn(
          `[AdaptionClient] Primary vision model '${this.visionModel}' failed, trying fallback '${fallbackModel}'.`
        );
        raw = await this.generateText({
          ...requestPayload,
          model: fallbackModel
        });
      } else {
        throw primaryErr;
      }
    }

    const parsed = parseVisionOcrResponse(raw);
    return {
      extractedText: raw.trim(),
      ...(parsed.visualStyleSummary ? { visualStyleSummary: parsed.visualStyleSummary } : {})
    };
  }
}

export function parseVisionOcrResponse(raw: string): VisionOcrResult {
  const trimmed = raw.trim();
  const styleMatch = /\[Visual Style Summary\]\s*([\s\S]*)$/i.exec(trimmed);
  const textMatch = /\[Extracted Text\]\s*([\s\S]*?)(?=\[Visual Style Summary\]|$)/i.exec(trimmed);

  const visualStyleSummary = styleMatch?.[1]?.trim();
  let extractedText = textMatch?.[1]?.trim() ?? trimmed;

  if (!textMatch && styleMatch) {
    extractedText = trimmed.slice(0, styleMatch.index).trim();
  }
  if (/^\(none\)$/i.test(extractedText)) {
    extractedText = '';
  }

  return {
    extractedText,
    ...(visualStyleSummary ? { visualStyleSummary } : {})
  };
}

export const defaultAdaptionClient = new AdaptionResponsesClient();
