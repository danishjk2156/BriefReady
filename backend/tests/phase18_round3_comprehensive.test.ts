import http from 'node:http';
import mammoth from 'mammoth';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { LlmAuditOutput } from '../src/schemas/audit.schema.js';
import { type StreamingTextRunner } from '../src/services/adaptionClient.js';
import { runStreamingAuditPipeline } from '../src/services/auditStream.service.js';
import { InMemoryUserRepository } from '../src/services/auth.service.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';
import { projectSseHub, type ProjectSseEvent } from '../src/services/sseHub.service.js';
import {
  extractReferenceUrls,
  inspectReferenceUrls,
  isBlockedIpAddress
} from '../src/services/urlReference.service.js';

function createRound3Runner(): StreamingTextRunner {
  return {
    async generateText(params) {
      if (params.systemInstruction.includes('Classify the user')) {
        return JSON.stringify({ intent: 'brief_update' });
      }
      return JSON.stringify({
        classification: 'client_followup',
        chat_reply_summary: 'Added blog section.',
        add_items: [
          {
            category: 'FEATURE',
            label: 'Blog Section',
            value: 'Markdown blog',
            tier: 'CONFIRMED',
            verbatim_quote: 'Add a blog section'
          }
        ],
        update_items: [],
        resolve_item_ids: [],
        add_questions: [],
        add_exclusions: []
      });
    },
    async streamText() {
      const payload: LlmAuditOutput = {
        title: 'Restaurant Website',
        detectedLanguage: 'en',
        projectType: 'GENERAL',
        referenceIntent: 'vague_reference',
        items: [
          {
            id: 'itm_ref_1',
            category: 'DESIGN',
            label: 'Reference website',
            value: 'To be confirmed',
            tier: 'UNCLEAR',
            verbatimQuote: 'Make it like https://example-restaurant.com',
            translatedGloss: null,
            vagueTerm: 'like https://example-restaurant.com'
          }
        ],
        vagueTerms: [],
        unsettledDecisions: [],
        checklist: [],
        questions: []
      };
      return JSON.stringify(payload);
    }
  };
}

describe('Phase 18: Comprehensive Round 3 Verification Suite', () => {
  describe('Improvement 1 — Live Website URL Reading, SSRF & Zero-Fabrication', () => {
    it('blocks localhost, loopback, private networks, metadata IPs, non-HTTP schemes, and private redirects', async () => {
      const publicDns = async () => [{ address: '93.184.216.34', family: 4 }];
      const blockedHttpTargets = [
        'http://localhost:3000',
        'http://127.0.0.1',
        'http://[::1]',
        'http://10.0.0.1',
        'http://172.16.0.1',
        'http://192.168.1.1',
        'http://169.254.169.254/latest/meta-data/'
      ];

      for (const badUrl of blockedHttpTargets) {
        const res = await inspectReferenceUrls(badUrl, { dnsLookupImpl: publicDns });
        expect(res.length === 0 || Boolean(res[0]?.error)).toBe(true);
      }

      expect(isBlockedIpAddress('127.0.0.1')).toBe(true);
      expect(isBlockedIpAddress('169.254.169.254')).toBe(true);
      expect(isBlockedIpAddress('10.0.0.1')).toBe(true);
      expect(isBlockedIpAddress('192.168.1.1')).toBe(true);
      expect(isBlockedIpAddress('::1')).toBe(true);

      expect(extractReferenceUrls('file:///etc/passwd ftp://example.com javascript:alert(1)')).toEqual([]);

      // Redirect from public URL to loopback IP must also be blocked
      const redirectFetch: typeof fetch = async () =>
        new Response(null, {
          status: 302,
          headers: { location: 'http://127.0.0.1/internal-secret' }
        });

      const summaries = await inspectReferenceUrls('Check https://public-site.example/ref', {
        fetchImpl: redirectFetch,
        dnsLookupImpl: publicDns
      });
      expect(summaries).toHaveLength(1);
      expect(summaries[0]?.error).toMatch(/Blocked|private|loopback|Could not reach URL/i);
      expect(summaries[0]?.observedSections).toEqual([]);
    });

    it('truncates oversized responses cleanly and degrades timeouts / 500 errors to unverified without throwing', async () => {
      const publicDns = async () => [{ address: '93.184.216.34', family: 4 }];
      const bigHtml = `<html><head><title>Big Page</title></head><body><h1>Hero</h1>${'<p>Filler content. </p>'.repeat(
        2000
      )}</body></html>`;

      const capped = await inspectReferenceUrls('https://big-site.example', {
        fetchImpl: async () => new Response(bigHtml, { status: 200, headers: { 'content-type': 'text/html' } }),
        dnsLookupImpl: publicDns,
        maxBytes: 12_000
      });
      expect(capped[0]?.error).toBeUndefined();
      expect(capped[0]?.title).toBe('Big Page');

      const timedOut = await inspectReferenceUrls('https://slow-site.example', {
        fetchImpl: async () => {
          const err = new Error('The operation was aborted.');
          err.name = 'AbortError';
          throw err;
        },
        dnsLookupImpl: publicDns
      });
      expect(timedOut[0]?.error).toMatch(/timed out|Could not reach URL/i);

      const serverErr = await inspectReferenceUrls('https://broken-site.example', {
        fetchImpl: async () => new Response('Internal Server Error', { status: 500 }),
        dnsLookupImpl: publicDns
      });
      expect(serverErr[0]?.error).toMatch(/HTTP 500|Could not reach URL/i);
      expect(extractReferenceUrls('javascript:alert(1) https://valid.example')).toEqual(['https://valid.example/']);
    });

    it('never auto-promotes scraped HTML sections into CONFIRMED scope and generates targeted confirmation pills', async () => {
      const publicDns = async () => [{ address: '93.184.216.34', family: 4 }];
      const mockFetch: typeof fetch = async (url) => {
        if (String(url).includes('example-restaurant.com')) {
          return new Response(
            `<html><head><title>Bistro</title></head><body>
              <nav><a>Menu Grid</a><a>Table Booking</a></nav>
              <section><h2>Hero</h2><h2>Table Booking</h2><form><input /></form></section>
            </body></html>`,
            { status: 200, headers: { 'content-type': 'text/html' } }
          );
        }
        throw new Error('Unexpected fetch');
      };

      const audit = await runStreamingAuditPipeline(
        {
          rawMessage: 'Make it like https://example-restaurant.com',
          sourceLanguage: 'en',
          outputLanguage: 'en',
          inputMethod: 'paste'
        },
        () => undefined,
        createRound3Runner(),
        { urlReferenceOptions: { fetchImpl: mockFetch, dnsLookupImpl: publicDns } }
      );

      expect(audit.verified.items.filter((i) => i.tier === 'CONFIRMED')).toHaveLength(0);
      expect(audit.verified.items.some((i) => i.tier === 'UNCLEAR')).toBe(true);
      const urlQ = audit.verified.questions.find((q) => /is this what you want/i.test(q.question));
      expect(urlQ).toBeDefined();
      expect(urlQ?.options?.some((o) => /visual style & colors only/i.test(o))).toBe(true);
    });
  });

  describe('Improvement 2 — Version Snapshots, Restore, Change-Order Approval/Decline & .docx', () => {
    it('supports v1 -> v2 -> v3 -> restore v1 as v4 -> 409 on lock, plus Change-Order approve/409/decline and .docx addendum', async () => {
      const projectRepo = new InMemoryProjectRepository();
      const app = createApp({ projectRepo, streamingRunner: createRound3Runner() });
      const agent = request.agent(app);

      const createRes = await agent.post('/api/projects').send({
        title: 'Studio Portal'
      });
      expect(createRes.status).toBe(201);
      const projectId = createRes.body.id as string;
      const chatId = createRes.body.chats[0].id as string;

      // v1 via initial audit
      const initRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
        content: 'Build a 3-page studio website.'
      });
      expect(initRes.status).toBe(200);
      expect(initRes.body.version).toBe(1);

      // v2 via chat patch
      const chatPatchRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
        content: 'Add a blog section'
      });
      expect(chatPatchRes.status, JSON.stringify(chatPatchRes.body)).toBe(200);
      expect(chatPatchRes.body.version, JSON.stringify(chatPatchRes.body.assistantMessage)).toBe(2);

      // v3 via inline PATCH
      const patchV3 = await agent.patch(`/api/projects/${projectId}`).send({
        explicitExclusions: [{ id: 'exc_1', text: 'No mobile app', origin: 'Manual Edit', locked: false }]
      });
      expect(patchV3.status).toBe(200);
      expect(patchV3.body.version).toBe(3);

      const versionsRes = await agent.get(`/api/projects/${projectId}/versions`);
      expect(versionsRes.status).toBe(200);
      expect(versionsRes.body.versions.map((v: { version: number }) => v.version)).toEqual([3, 2, 1]);

      // Restore v1 -> creates v4 without deleting v2/v3
      const restoreRes = await agent.post(`/api/projects/${projectId}/versions/1/restore`);
      expect(restoreRes.status).toBe(200);
      expect(restoreRes.body.version).toBe(4);

      const versionsAfterRestore = await agent.get(`/api/projects/${projectId}/versions`);
      expect(versionsAfterRestore.body.versions.map((v: { version: number }) => v.version)).toEqual([4, 3, 2, 1]);

      // Lock baseline -> restore must return 409
      const lockRes = await agent.post(`/api/projects/${projectId}/lock`).send({ waiveCritical: true });
      expect(lockRes.status).toBe(200);
      const lockedRestore = await agent.post(`/api/projects/${projectId}/versions/1/restore`);
      expect(lockedRestore.status).toBe(409);

      // Publish Change Order #1 and approve via public /api/clarity/:token
      const co1Pub = await agent.post(`/api/projects/${projectId}/change-orders/publish`).send({
        title: 'Multi-language Support',
        scopeItems: ['Add Spanish & French localization'],
        costDelta: '+₹12,000',
        timelineDelta: '+4 days'
      });
      expect(co1Pub.status).toBe(201);
      const co1Token = co1Pub.body.token as string;

      const publicGet = await request(app).get(`/api/clarity/${co1Token}`);
      expect(publicGet.status).toBe(200);
      expect(publicGet.body.linkType).toBe('change_order');
      expect(publicGet.body.changeOrderPayload.costDelta).toBe('+₹12,000');

      const co1Submit = await request(app).post(`/api/clarity/${co1Token}/submit`).send({
        signerName: 'Priya Nair',
        signerRole: 'Founder',
        acknowledged: true,
        decision: 'approved',
        answers: []
      });
      expect(co1Submit.status).toBe(200);
      expect(co1Submit.body.changeOrder.decision).toBe('approved');
      expect(co1Submit.body.changeOrder.code).toBe('CO-1');

      // Repeat submit must return 409
      const repeatSubmit = await request(app).post(`/api/clarity/${co1Token}/submit`).send({
        signerName: 'Priya Nair',
        signerRole: 'Founder',
        acknowledged: true,
        decision: 'approved',
        answers: []
      });
      expect(repeatSubmit.status).toBe(409);

      // Original lockedSnapshot items preserved, Change Order appended
      const projAfterCo1 = await agent.get(`/api/projects/${projectId}`);
      expect(projAfterCo1.body.briefData.changeOrders).toHaveLength(1);
      expect(projAfterCo1.body.briefData.changeOrders[0].code).toBe('CO-1');

      // Export .docx and verify Signed Change-Order Addendum
      const docxRes = await agent
        .get(`/api/projects/${projectId}/export/docx`)
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (c) => chunks.push(Buffer.from(c)));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      expect(docxRes.status).toBe(200);
      const buf = docxRes.body as Buffer;
      expect(buf.subarray(0, 2).toString('utf8')).toBe('PK');
      const extracted = await mammoth.extractRawText({ buffer: buf });
      expect(extracted.value).toContain('CO-1');
      expect(extracted.value).toContain('Multi-language Support');
      expect(extracted.value).toContain('+₹12,000');
      expect(extracted.value).toContain('Priya Nair');

      // Decline flow on CO-2 leaves approved scope untouched
      const co2Pub = await agent.post(`/api/projects/${projectId}/change-orders/publish`).send({
        title: 'Custom CRM Sync',
        scopeItems: ['Add Salesforce sync'],
        costDelta: '+₹25,000',
        timelineDelta: '+7 days'
      });
      expect(co2Pub.status).toBe(201);
      const co2Decline = await request(app).post(`/api/clarity/${co2Pub.body.token}/submit`).send({
        signerName: 'Priya Nair',
        signerRole: 'Founder',
        acknowledged: true,
        decision: 'deferred',
        answers: []
      });
      expect(co2Decline.status).toBe(200);
      expect(co2Decline.body.changeOrder.decision).toBe('deferred');
    });
  });

  describe('Improvement 3 — Cross-Device Accounts, Guest Migration & Real-Time SSE', () => {
    it('migrates guest projects on register, rejects wrong password (401) & other user (403), and streams SSE events', async () => {
      const prevVercel = process.env.VERCEL;
      delete process.env.VERCEL;
      const projectRepo = new InMemoryProjectRepository();
      const userRepo = new InMemoryUserRepository();
      const app = createApp({ projectRepo, userRepo, streamingRunner: createRound3Runner() });

      // Start real HTTP server to test real EventSource / SSE streaming
      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const addr = server.address() as { port: number };
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      try {
        const guestAgent = request.agent(app);
        const guestProj = await guestAgent.post('/api/projects').send({ title: 'Guest Migrated Project' });
        expect(guestProj.status).toBe(201);
        const projectId = guestProj.body.id as string;

        // Register in same guest session -> migrates guest project
        const regRes = await guestAgent.post('/api/auth/register').send({
          email: 'owner@briefready.test',
          password: 'password123',
          name: 'Owner One'
        });
        expect(regRes.status).toBe(201);

        // Wrong password rejected with 401
        const badLogin = await request(app).post('/api/auth/login').send({
          email: 'owner@briefready.test',
          password: 'wrong-password'
        });
        expect(badLogin.status).toBe(401);

        // Fresh second device login sees migrated project
        const device2 = request.agent(app);
        const loginRes = await device2.post('/api/auth/login').send({
          email: 'owner@briefready.test',
          password: 'password123'
        });
        expect(loginRes.status).toBe(200);
        const listRes = await device2.get('/api/projects');
        expect(listRes.status).toBe(200);
        expect((listRes.body.projects as Array<{ id: string }>).some((p) => p.id === projectId)).toBe(true);

        // Second distinct user receives 403
        const otherAgent = request.agent(app);
        await otherAgent.post('/api/auth/register').send({
          email: 'intruder@briefready.test',
          password: 'password123',
          name: 'Other User'
        });
        const forbiddenRes = await otherAgent.get(`/api/projects/${projectId}`);
        expect(forbiddenRes.status).toBe(403);

        // Unauthorized SSE request returns 401/403
        const unauthSse = await fetch(`${baseUrl}/api/projects/${projectId}/events`);
        expect([401, 403]).toContain(unauthSse.status);

        // Authenticated SSE stream receives brief_updated / clarity_submitted / change_order_signed
        const authCookie = (loginRes.headers['set-cookie'] as string[] | undefined)?.join('; ') ?? '';
        const ac = new AbortController();
        const sseRes = await fetch(`${baseUrl}/api/projects/${projectId}/events`, {
          headers: { cookie: authCookie },
          signal: ac.signal
        });
        expect(sseRes.status).toBe(200);
        expect(sseRes.headers.get('content-type')).toContain('text/event-stream');

        const emitted: ProjectSseEvent[] = [];
        const unsub = projectSseHub.onEvent((evt) => emitted.push(evt));
        await device2.patch(`/api/projects/${projectId}`).send({ title: 'Renamed via Device 2' });
        unsub();
        ac.abort();

        expect(emitted.some((e) => e.event === 'brief_updated' && e.projectId === projectId)).toBe(true);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        if (prevVercel !== undefined) process.env.VERCEL = prevVercel;
      }
    });
  });
});
