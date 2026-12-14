import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { AdaptionResponsesClient } from '../src/services/adaptionClient.js';
import { SarvamSpeechClient } from '../src/services/sarvamSpeech.service.js';

async function createSessionAgent(app: ReturnType<typeof createApp>) {
  const agent = request.agent(app);
  await agent.post('/api/projects').send({ title: 'Session Init' });
  return agent;
}

describe('Phase 2 — Sarvam AI STT (/api/speech/transcribe)', () => {
  it('forwards audio + allowed locale (en-IN | ta-IN | hi-IN) to Sarvam saaras:v4 and returns transcript + detectedLanguage', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          request_id: 'req_123',
          transcript: 'எனக்கு ஒரு புதிய இணையதளம் வேண்டும்.',
          language_code: 'ta-IN'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const speechClient = new SarvamSpeechClient({
      apiKey: 'sarvam_test_key',
      model: 'saaras:v4',
      fetchImpl: fetchMock,
      durationInspector: async () => 12.4
    });

    const app = createApp({ speechProvider: speechClient });
    const agent = await createSessionAgent(app);

    const res = await agent
      .post('/api/speech/transcribe')
      .field('languageCode', 'ta-IN')
      .attach('audio', Buffer.from('fake-audio-bytes'), {
        filename: 'voice.webm',
        contentType: 'audio/webm'
      });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      transcript: 'எனக்கு ஒரு புதிய இணையதளம் வேண்டும்.',
      detectedLanguage: 'ta-IN'
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.sarvam.ai/speech-to-text');
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>)['api-subscription-key']).toBe(
      'sarvam_test_key'
    );
    const form = init?.body as FormData;
    expect(form.get('model')).toBe('saaras:v4');
    expect(form.get('mode')).toBe('transcribe');
    expect(form.get('language_code')).toBe('ta-IN');
  });

  it('rejects unsupported locales (outside en-IN/ta-IN/hi-IN) and >60s audio', async () => {
    const speechClient = new SarvamSpeechClient({
      apiKey: 'sarvam_test_key',
      durationInspector: async () => 75
    });
    const app = createApp({ speechProvider: speechClient });
    const agent = await createSessionAgent(app);

    const badLocale = await agent
      .post('/api/speech/transcribe')
      .field('languageCode', 'fr-FR')
      .attach('audio', Buffer.from('fake-audio'), {
        filename: 'voice.webm',
        contentType: 'audio/webm'
      });
    expect(badLocale.status).toBe(400);
    expect(badLocale.body.error.code).toBe('VALIDATION_ERROR');

    const tooLong = await agent
      .post('/api/speech/transcribe')
      .field('languageCode', 'hi-IN')
      .attach('audio', Buffer.from('fake-audio'), {
        filename: 'voice.webm',
        contentType: 'audio/webm'
      });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.code).toBe('AUDIO_DURATION_EXCEEDED');
  });
});

describe('Phase 2 — Attachment Extraction (/api/attachments/extract)', () => {
  it('parses .txt directly and routes .pdf, .docx, and .png/.jpg/.webp (via gemma-4-31b-it)', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          output_text: 'Need a 4-page website by Dec 20'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const adaptionVision = new AdaptionResponsesClient({
      apiKey: 'adaption_test_key',
      visionModel: 'gemma-4-31b-it',
      fetchImpl: fetchMock
    });

    const app = createApp({
      attachmentParsers: {
        parsePdf: async () => 'Extracted PDF brief content',
        parseDocx: async () => 'Extracted DOCX scope content',
        visionOcr: adaptionVision
      }
    });
    const agent = await createSessionAgent(app);

    const txtRes = await agent
      .post('/api/attachments/extract')
      .attach('file', Buffer.from('  Client notes in plain text  '), {
        filename: 'notes.txt',
        contentType: 'text/plain'
      });
    expect(txtRes.status).toBe(200);
    expect(txtRes.body).toEqual({
      extractedText: 'Client notes in plain text',
      sourceType: 'txt'
    });

    const pdfRes = await agent
      .post('/api/attachments/extract')
      .attach('file', Buffer.from('%PDF-1.4 fake'), {
        filename: 'brief.pdf',
        contentType: 'application/pdf'
      });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.body).toEqual({
      extractedText: 'Extracted PDF brief content',
      sourceType: 'pdf'
    });

    const docxRes = await agent
      .post('/api/attachments/extract')
      .attach('file', Buffer.from('PK fake docx'), {
        filename: 'scope.docx',
        contentType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
    expect(docxRes.status).toBe(200);
    expect(docxRes.body).toEqual({
      extractedText: 'Extracted DOCX scope content',
      sourceType: 'docx'
    });

    const imgRes = await agent
      .post('/api/attachments/extract')
      .attach('file', Buffer.from('fake-png-bytes'), {
        filename: 'screenshot.png',
        contentType: 'image/png'
      });
    expect(imgRes.status).toBe(200);
    expect(imgRes.body).toEqual({
      extractedText: 'Need a 4-page website by Dec 20',
      sourceType: 'image'
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0]!;
    const reqBody = JSON.parse(String(init?.body));
    expect(reqBody.model).toBe('gemma-4-31b-it');
    expect(reqBody.input[0].content[1]).toMatchObject({
      type: 'input_image',
      image_url: `data:image/png;base64,${Buffer.from('fake-png-bytes').toString('base64')}`
    });
  });

  it('supports up to 3 files (multi), rejects 4 files, and rejects unsupported types', async () => {
    const app = createApp();
    const agent = await createSessionAgent(app);

    const multiRes = await agent
      .post('/api/attachments/extract')
      .attach('files', Buffer.from('First'), 'one.txt')
      .attach('files', Buffer.from('Second'), 'two.txt');
    expect(multiRes.status).toBe(200);
    expect(multiRes.body.sourceType).toBe('multi');
    expect(multiRes.body.extractedText).toContain('First');
    expect(multiRes.body.extractedText).toContain('Second');

    const fourFilesRes = await agent
      .post('/api/attachments/extract')
      .attach('files', Buffer.from('1'), '1.txt')
      .attach('files', Buffer.from('2'), '2.txt')
      .attach('files', Buffer.from('3'), '3.txt')
      .attach('files', Buffer.from('4'), '4.txt');
    expect(fourFilesRes.status).toBe(400);
    expect(fourFilesRes.body.error.code).toBe('TOO_MANY_FILES');

    const badExtRes = await agent
      .post('/api/attachments/extract')
      .attach('file', Buffer.from('MZ'), 'malware.exe');
    expect(badExtRes.status).toBe(400);
    expect(badExtRes.body.error.code).toBe('UNSUPPORTED_ATTACHMENT_TYPE');
  });
});
