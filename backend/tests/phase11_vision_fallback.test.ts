import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/middleware/errorHandler.js';
import { AdaptionResponsesClient } from '../src/services/adaptionClient.js';
import { extractAttachments } from '../src/services/attachment.service.js';

describe('Phase 11 — Adaption Vision Error Handling & Graceful Fallback', () => {
  it('does not retry non-retryable 400/413 errors and surfaces diagnostic details', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ error: 'Payload too large for vision model' }), {
        status: 413,
        headers: { 'Content-Type': 'application/json' }
      });
    });

    const client = new AdaptionResponsesClient({
      apiKey: 'test-key',
      baseUrl: 'https://api.example.test/api/v1',
      visionModel: 'gemma-4-31b-it',
      fetchImpl: fetchMock as unknown as typeof fetch
    });

    await expect(
      client.extractTextFromImage({
        buffer: Buffer.from('fake-image-bytes'),
        mimeType: 'image/png'
      })
    ).rejects.toMatchObject({
      name: 'AppError',
      statusCode: 413,
      code: 'ADAPTION_UPSTREAM_ERROR',
      message: expect.stringContaining('HTTP 413')
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries once on transient 503 and surfaces HTTP status if both attempts fail', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response('Upstream overloaded', { status: 503 });
    });

    const client = new AdaptionResponsesClient({
      apiKey: 'test-key',
      baseUrl: 'https://api.example.test/api/v1',
      visionModel: 'gemma-4-31b-it',
      fetchImpl: fetchMock as unknown as typeof fetch
    });

    await expect(
      client.extractTextFromImage({
        buffer: Buffer.from('fake-image-bytes'),
        mimeType: 'image/jpeg'
      })
    ).rejects.toMatchObject({
      statusCode: 502,
      code: 'ADAPTION_UPSTREAM_ERROR',
      message: expect.stringContaining('HTTP 503')
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns graceful unverified fallback when Vision OCR fails in extractAttachments', async () => {
    const result = await extractAttachments(
      [
        {
          buffer: Buffer.from('fake-png-bytes'),
          mimeType: 'image/png',
          originalName: 'screenshot.png'
        }
      ],
      {
        visionOcr: {
          extractTextFromImage: async () => {
            throw new AppError(502, 'ADAPTION_UPSTREAM_ERROR', 'Upstream down');
          }
        }
      }
    );

    expect(result).toEqual({
      extractedText: '',
      sourceType: 'image',
      visionStatus: 'unverified',
      warning:
        'Image could not be visually analyzed automatically — logged as an unverified visual reference.'
    });
  });
});
