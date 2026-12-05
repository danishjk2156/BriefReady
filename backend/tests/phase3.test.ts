import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { LlmAuditOutput } from '../src/schemas/audit.schema.js';
import {
  AdaptionResponsesClient,
  type StreamingTextRunner
} from '../src/services/adaptionClient.js';
import {
  verifyAuditOutput,
  verifyQuoteOffset
} from '../src/services/substringVerifier.js';
import { InMemoryBriefRepository } from './helpers/inMemoryRepo.js';

function parseSseBlocks(raw: string): Array<{ event: string; data: unknown }> {
  return raw
    .split(/\r?\n\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split(/\r?\n/);
      const evLine = lines.find((l) => l.startsWith('event:'));
      const dataLine = lines.find((l) => l.startsWith('data:'));
      return {
        event: evLine ? evLine.slice(6).trim() : 'message',
        data: dataLine ? (JSON.parse(dataLine.slice(5).trim()) as unknown) : null
      };
    });
}

describe('Phase 3 — NFC Substring Verifier', () => {
  it('normalizes both rawMessage and quote to NFC for Tamil/Hindi vowel signs and maps whitespace/smart quotes', () => {
    const tamilNfc = 'எனக்கு 5 பக்கங்கள் கொண்ட இணையதளம் வேண்டும்.';
    const tamilNfd = tamilNfc.normalize('NFD');
    const tOffset = verifyQuoteOffset(tamilNfd, '5 பக்கங்கள் கொண்ட இணையதளம்'.normalize('NFC'));
    expect(tOffset).not.toBeNull();
    expect(tamilNfc.slice(tOffset!.start, tOffset!.end)).toBe('5 பக்கங்கள் கொண்ட இணையதளம்');

    const hindiNfc = 'मुझे अगले सोमवार तक एक मोबाइल ऐप चाहिए।';
    const hindiNfd = hindiNfc.normalize('NFD');
    const hOffset = verifyQuoteOffset(hindiNfd, 'अगले सोमवार तक');
    expect(hOffset).not.toBeNull();
    expect(hindiNfc.slice(hOffset!.start, hOffset!.end)).toBe('अगले सोमवार तक');

    const messy = 'Client wrote:  “Build   A  Modern\n  Site”   ASAP.';
    const mOffset = verifyQuoteOffset(messy, '"build a modern site"');
    expect(mOffset).not.toBeNull();
    expect(messy.slice(mOffset!.start, mOffset!.end)).toBe('“Build   A  Modern\n  Site”');
  });

  it('downgrades unverified CONFIRMED items to UNCLEAR and strips fabricated vague terms', () => {
    const raw = 'Need a modern portfolio website ASAP.';
    const audit: LlmAuditOutput = {
      title: 'Portfolio',
      detectedLanguage: 'en',
      items: [
        {
          id: 'itm_1',
          category: 'DELIVERABLE',
          label: 'Portfolio website',
          value: 'Portfolio website',
          tier: 'CONFIRMED',
          verbatimQuote: 'portfolio website',
          translatedGloss: null,
          vagueTerm: null
        },
        {
          id: 'itm_2',
          category: 'CONSTRAINT',
          label: 'Fixed budget',
          value: '$2000',
          tier: 'CONFIRMED',
          verbatimQuote: 'budget is $2000',
          translatedGloss: null,
          vagueTerm: null
        }
      ],
      vagueTerms: [
        { term: 'modern', quote: 'modern portfolio website', risk: 'Subjective style.' },
        { term: 'enterprise', quote: 'enterprise SLA', risk: 'Hallucinated.' }
      ],
      unsettledDecisions: [],
      checklist: [],
      questions: []
    };

    const res = verifyAuditOutput(raw, audit, '2026-12-05T12:00:00Z');
    expect(res.downgradedCount).toBe(1);
    expect(res.strippedVagueTermsCount).toBe(1);
    expect(res.items[0]?.tier).toBe('CONFIRMED');
    expect(res.items[1]?.tier).toBe('UNCLEAR');
    expect(res.items[1]?.value).toBe('To be confirmed');
    expect(res.items[1]?.verbatimQuote).toBeNull();
    expect(res.vagueTerms).toHaveLength(1);
  });
});

describe('Phase 3 — Adaption SSE streamText', () => {
  it('ignores reasoning deltas and streams output_text deltas', async () => {
    const ssePayload = [
      'event: response.reasoning_text.delta\ndata: {"type":"response.reasoning_text.delta","delta":"thinking..."}\n\n',
      'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"{\\"ok\\": "}\n\n',
      'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"true}"}\n\n',
      'event: response.completed\ndata: {"type":"response.completed","response":{"output_text":"{\\"ok\\": true}"}}\n\n'
    ].join('');

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(ssePayload.slice(0, 120)));
        controller.enqueue(encoder.encode(ssePayload.slice(120)));
        controller.close();
      }
    });

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(stream, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' }
        })
      );

    const client = new AdaptionResponsesClient({
      apiKey: 'adaption_test_key',
      defaultModel: 'deepseek-v4-flash',
      fetchImpl: fetchMock
    });

    const chunks: string[] = [];
    const full = await client.streamText(
      {
        input: 'Test',
        systemInstruction: 'Return JSON',
        textFormat: { type: 'json_object' }
      },
      (delta) => chunks.push(delta)
    );

    expect(chunks).toEqual(['{"ok": ', 'true}']);
    expect(full).toBe('{"ok": true}');
  });
});

describe('Phase 3 — SSE Audit Stream & Brief CRUD (/api/briefs/*)', () => {
  it('streams chunks, emits verified BriefDetail without readinessScore, and supports GET/PATCH/DELETE', async () => {
    const repo = new InMemoryBriefRepository();
    const auditJson: LlmAuditOutput = {
      title: '5-Page Portfolio Website',
      detectedLanguage: 'en',
      items: [
        {
          id: 'itm_1',
          category: 'DELIVERABLE',
          label: '5-page portfolio website',
          value: '5-page portfolio website',
          tier: 'CONFIRMED',
          verbatimQuote: '5 pages and a contact form',
          translatedGloss: null,
          vagueTerm: null
        },
        {
          id: 'itm_2',
          category: 'DATE',
          label: 'Launch date',
          value: 'To be confirmed',
          tier: 'UNCLEAR',
          verbatimQuote: 'ASAP',
          translatedGloss: null,
          vagueTerm: 'ASAP'
        }
      ],
      vagueTerms: [{ term: 'ASAP', quote: 'ASAP', risk: 'No fixed deadline.' }],
      unsettledDecisions: [
        { id: 'dec_1', topic: 'Copywriting', whyItMatters: 'Owner not specified.' }
      ],
      checklist: [
        { id: 'chk_1', text: 'Build 5 pages + contact form', isConfirmed: true, completed: false },
        { id: 'chk_2', text: 'Launch date: To be confirmed', isConfirmed: false, completed: false }
      ],
      questions: [
        {
          id: 'q_1',
          itemId: 'itm_2',
          priority: 'HIGH',
          question: 'What exact launch date do you need?',
          quotedContext: 'ASAP',
          inputType: 'date_picker'
        }
      ]
    };

    const streamingRunner: StreamingTextRunner = {
      async generateText() {
        return JSON.stringify(auditJson);
      },
      async streamText(_req, onChunk) {
        const serialized = JSON.stringify(auditJson);
        const mid = Math.floor(serialized.length / 2);
        onChunk(serialized.slice(0, mid));
        onChunk(serialized.slice(mid));
        return serialized;
      }
    };

    const app = createApp({ repo, streamingRunner });
    const agent = request.agent(app);

    // Reject unsupported outputLanguage outside en | ta | hi
    const badLang = await agent.post('/api/briefs/audit/stream').send({
      rawMessage: 'Need a website with 5 pages ASAP.',
      outputLanguage: 'es'
    });
    expect(badLang.status).toBe(400);
    expect(badLang.body.error.code).toBe('VALIDATION_ERROR');

    // Stream audit
    const streamRes = await agent.post('/api/briefs/audit/stream').send({
      rawMessage: 'Hey! Need a modern portfolio website ASAP with 5 pages and a contact form.',
      outputLanguage: 'en',
      inputMethod: 'paste'
    });

    expect(streamRes.status).toBe(200);
    expect(streamRes.headers['content-type']).toContain('text/event-stream');
    expect(streamRes.headers['set-cookie']?.[0]).toContain('br_session=');

    const events = parseSseBlocks(streamRes.text);
    const chunkEvents = events.filter((e) => e.event === 'chunk');
    const verifiedEvent = events.find((e) => e.event === 'verified');

    expect(chunkEvents).toHaveLength(2);
    expect(verifiedEvent).toBeDefined();

    const verifiedDetail = verifiedEvent!.data as Record<string, unknown>;
    expect(verifiedDetail).not.toHaveProperty('readinessScore');
    expect(verifiedDetail).not.toHaveProperty('readiness_score');
    expect((verifiedDetail.items as Array<{ verifiedOffset: unknown }>)[0]?.verifiedOffset).toEqual({
      start: 47,
      end: 73
    });

    const briefId = verifiedDetail.id as string;

    // GET owner vs outsider
    const getOwner = await agent.get(`/api/briefs/${briefId}`);
    expect(getOwner.status).toBe(200);
    expect(getOwner.body.id).toBe(briefId);

    const getOutsider = await request(app).get(`/api/briefs/${briefId}`);
    expect(getOutsider.status).toBe(403);

    // PATCH appends [Manual Edit] provenance
    const items = [...getOwner.body.items];
    items[1] = { ...items[1], tier: 'CONFIRMED', value: '2026-12-20' };
    const patchRes = await agent
      .patch(`/api/briefs/${briefId}`)
      .send({ title: 'Updated Portfolio Title', items });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.title).toBe('Updated Portfolio Title');
    expect(
      patchRes.body.provenanceLogs.some(
        (p: { sourceTag: string; itemId: string }) =>
          p.sourceTag === 'Manual Edit' && p.itemId === 'itm_2'
      )
    ).toBe(true);

    // DELETE -> 204, subsequent GET -> 404
    const delRes = await agent.delete(`/api/briefs/${briefId}`);
    expect(delRes.status).toBe(204);

    const afterDel = await agent.get(`/api/briefs/${briefId}`);
    expect(afterDel.status).toBe(404);
  });
});
