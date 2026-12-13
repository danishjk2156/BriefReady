import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { type DbQueryClient } from '../src/db/pool.js';
import { clearInMemoryIdempotencyStore } from '../src/middleware/idempotency.js';
import { executePostgresRateLimitCheck, RATE_LIMIT_UPSERT_SQL } from '../src/middleware/rateLimiter.js';
import { type StreamingTextRunner } from '../src/services/adaptionClient.js';
import { InMemoryUserRepository } from '../src/services/auth.service.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';

function createInitialAuditJson(extraItems: Array<Record<string, unknown>> = []) {
  return JSON.stringify({
    title: 'Bakery Website',
    detectedLanguage: 'en',
    projectType: 'GENERAL',
    referenceIntent: 'none',
    items: [
      {
        id: 'itm_deliv_1',
        category: 'DELIVERABLE',
        label: 'Bakery website',
        value: 'Build a bakery website',
        tier: 'CONFIRMED',
        verbatimQuote: 'Build a bakery website'
      },
      {
        id: 'itm_budget_1',
        category: 'CONSTRAINT',
        label: 'Budget',
        value: 'To be confirmed',
        tier: 'MISSING',
        verbatimQuote: null
      },
      ...extraItems
    ],
    vagueTerms: [],
    unsettledDecisions: [],
    checklist: [],
    questions: [
      {
        id: 'q_budget',
        itemId: 'itm_budget_1',
        priority: 'HIGH',
        question: 'What is your budget?',
        quotedContext: null,
        inputType: 'option_pills',
        options: ['$2,000', '$5,000']
      }
    ],
    collisions: [],
    suggestedExclusions: []
  });
}

describe('Phase 17: Concurrency, Idempotency & Conditional Sync Cursor', () => {
  beforeEach(() => {
    clearInMemoryIdempotencyStore();
  });

  it('replays identical Idempotency-Key responses without re-running LLM and rejects payload mismatch with 422', async () => {
    let llmCalls = 0;
    const runner = {
      async generateText() {
        llmCalls += 1;
        return createInitialAuditJson();
      },
      async streamText(_req: unknown, onChunk: (c: string) => void) {
        llmCalls += 1;
        const out = createInitialAuditJson();
        onChunk(out);
        return out;
      }
    } as unknown as StreamingTextRunner;

    const projectRepo = new InMemoryProjectRepository();
    const userRepo = new InMemoryUserRepository();
    const app = createApp({ projectRepo, userRepo, streamingRunner: runner });

    const created = await request(app).post('/api/projects').send({ title: 'Idem Test' });
    expect(created.status).toBe(201);
    const sessionCookie = created.headers['x-briefready-session'];
    const projectId = created.body.id as string;
    const chatId = created.body.chats[0].id as string;

    const idemKey = '11111111-1111-4111-8111-111111111111';
    const payload = { content: 'Build a bakery website for our shop.', sourceType: 'paste' };

    const res1 = await request(app)
      .post(`/api/projects/${projectId}/chats/${chatId}/message`)
      .set('X-BriefReady-Session', sessionCookie)
      .set('Idempotency-Key', idemKey)
      .send(payload);
    expect(res1.status, JSON.stringify(res1.body)).toBe(200);
    const callsAfterFirst = llmCalls;
    expect(callsAfterFirst).toBeGreaterThanOrEqual(1);

    const res2 = await request(app)
      .post(`/api/projects/${projectId}/chats/${chatId}/message`)
      .set('X-BriefReady-Session', sessionCookie)
      .set('Idempotency-Key', idemKey)
      .send(payload);
    expect(res2.status).toBe(200);
    expect(res2.body.version).toBe(res1.body.version);
    expect(llmCalls).toBe(callsAfterFirst);

    const mismatch = await request(app)
      .post(`/api/projects/${projectId}/chats/${chatId}/message`)
      .set('X-BriefReady-Session', sessionCookie)
      .set('Idempotency-Key', idemKey)
      .send({ content: 'Different content', sourceType: 'paste' });
    expect(mismatch.status).toBe(422);
    expect(mismatch.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('merges concurrent chat + Clarity submission without lost updates and rejects mid-flight lock race with 409 BASELINE_LOCKED', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const userRepo = new InMemoryUserRepository();

    let triggerConcurrentAction: (() => Promise<void>) | null = null;
    let callCount = 0;

    let openQsForTranslation: Array<{ id: string; itemId: string; question: string; options?: string[] | null }> = [];

    const runner = {
      async generateText(opts: { systemInstruction?: string; input?: string }) {
        callCount += 1;
        if (opts?.systemInstruction?.includes('translator')) {
          const items = openQsForTranslation.map((q) => ({
            id: q.id,
            itemId: q.itemId,
            question: q.question,
            options: q.options ?? ['$2,000', '$5,000']
          }));
          return JSON.stringify({ en: items, ta: items, hi: items });
        }
        if (opts?.systemInstruction?.includes('Continuous Patch Engine')) {
          // On a chat patch call, simulate a concurrent mutation while LLM is in-flight!
          if (triggerConcurrentAction) {
            await triggerConcurrentAction();
          }
          return JSON.stringify({
            classification: 'client_followup',
            chat_reply_summary: 'Added dark mode preference.',
            resolve_item_ids: [],
            add_items: [
              {
                category: 'DESIGN',
                label: 'Dark mode theme',
                value: 'Use dark mode',
                tier: 'CONFIRMED',
                verbatim_quote: 'Use dark mode'
              }
            ],
            add_exclusions: [],
            add_questions: []
          });
        }
        return 'brief_update';
      },
      async streamText(_req: unknown, onChunk: (c: string) => void) {
        callCount += 1;
        const out = createInitialAuditJson();
        onChunk(out);
        return out;
      }
    } as unknown as StreamingTextRunner;

    const app = createApp({ projectRepo, userRepo, streamingRunner: runner });

    const created = await request(app).post('/api/projects').send({ title: 'Race Test' });
    expect(created.status).toBe(201);
    const sessionCookie = created.headers['x-briefready-session'];
    const projectId = created.body.id as string;
    const chatId = created.body.chats[0].id as string;

    // 1. Initial audit
    const initRes = await request(app)
      .post(`/api/projects/${projectId}/chats/${chatId}/message`)
      .set('X-BriefReady-Session', sessionCookie)
      .send({ content: 'Build a bakery website', sourceType: 'paste' });
    expect(initRes.status, JSON.stringify(initRes.body)).toBe(200);

    // 2. Publish Clarity Link for open question
    const openQs = initRes.body.briefData.questions as Array<{
      id: string;
      itemId: string;
      question: string;
      options?: string[] | null;
    }>;
    expect(openQs.length).toBeGreaterThanOrEqual(1);
    openQsForTranslation = openQs;
    const targetQ = openQs[0]!;

    const pubRes = await request(app)
      .post(`/api/projects/${projectId}/clarity/publish`)
      .set('X-BriefReady-Session', sessionCookie)
      .send({ questions: openQs });
    expect(pubRes.status, JSON.stringify(pubRes.body)).toBe(201);
    const clarityToken = pubRes.body.token as string;

    // 3. While chat patch is in-flight, submit Clarity Link concurrently
    triggerConcurrentAction = async () => {
      triggerConcurrentAction = null;
      const claritySubmit = await request(app)
        .post(`/api/clarity/${clarityToken}/submit`)
        .send({
          answers: [
            {
              questionId: targetQ.id,
              itemId: targetQ.itemId,
              value: '$5,000',
              answer: '$5,000',
              isCustom: false
            }
          ],
          signerName: 'Alice',
          signerRole: 'Founder',
          acknowledged: true
        });
      expect(claritySubmit.status, JSON.stringify(claritySubmit.body)).toBe(200);
      expect(claritySubmit.body.status).toBe('SUBMITTED');
      expect(claritySubmit.body.updatedItemCount, JSON.stringify(claritySubmit.body)).toBe(1);

      // Double Clarity submit must return 409 LINK_ALREADY_SUBMITTED
      const doubleSubmit = await request(app)
        .post(`/api/clarity/${clarityToken}/submit`)
        .send({
          answers: [
            {
              questionId: targetQ.id,
              itemId: targetQ.itemId,
              value: '$2,000',
              answer: '$2,000',
              isCustom: false
            }
          ],
          signerName: 'Alice',
          signerRole: 'Founder',
          acknowledged: true
        });
      expect(doubleSubmit.status).toBe(409);
      expect(doubleSubmit.body.error.code).toBe('LINK_ALREADY_SUBMITTED');
    };

    const patchRes = await request(app)
      .post(`/api/projects/${projectId}/chats/${chatId}/message`)
      .set('X-BriefReady-Session', sessionCookie)
      .send({ content: 'Use dark mode please.', sourceType: 'paste' });
    expect(patchRes.status).toBe(200);

    // Verify BOTH Clarity confirmation ($5,000) AND concurrent chat item (Dark mode theme) survived!
    const finalProj = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('X-BriefReady-Session', sessionCookie);
    expect(finalProj.status).toBe(200);
    const items = finalProj.body.briefData.items as Array<{ id: string; tier: string; value: string }>;
    const budgetItem = items.find((i) => i.id === targetQ.itemId);
    const darkItem = items.find(
      (i) => i.label.toLowerCase().includes('dark mode') || i.value.toLowerCase().includes('dark mode')
    );
    expect(budgetItem?.tier, JSON.stringify({ targetQ, budgetItem, patchVersion: patchRes.body.version, patchIntent: patchRes.body.intent })).toBe('CONFIRMED');
    expect(budgetItem?.value).toBe('$5,000');
    expect(darkItem?.tier, JSON.stringify(items)).toBe('CONFIRMED');

    // 4. Mid-flight lock race: lock the project while another draft patch is running
    triggerConcurrentAction = async () => {
      triggerConcurrentAction = null;
      const lockRes = await request(app)
        .post(`/api/projects/${projectId}/lock`)
        .set('X-BriefReady-Session', sessionCookie)
        .send({ waiveCritical: true, waiverReason: 'Proceeding' });
      expect(lockRes.status).toBe(200);
    };

    const raceLockRes = await request(app)
      .post(`/api/projects/${projectId}/chats/${chatId}/message`)
      .set('X-BriefReady-Session', sessionCookie)
      .send({ content: 'Also add a contact page.', sourceType: 'paste' });
    expect(raceLockRes.status).toBe(409);
    expect(raceLockRes.body.error.code).toBe('BASELINE_LOCKED');
  });

  it('returns strong ETag and 304 Not Modified on GET /sync-cursor, and 410 on /events when VERCEL=1', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const userRepo = new InMemoryUserRepository();
    const app = createApp({ projectRepo, userRepo });

    const created = await request(app).post('/api/projects').send({ title: 'Sync Cursor Test' });
    expect(created.status).toBe(201);
    const sessionCookie = created.headers['x-briefready-session'];
    const projectId = created.body.id as string;

    const c1 = await request(app)
      .get(`/api/projects/${projectId}/sync-cursor`)
      .set('X-BriefReady-Session', sessionCookie);
    expect(c1.status).toBe(200);
    expect(c1.headers.etag).toBeTruthy();
    expect(c1.body.version).toBe(1);
    expect(c1.body.status).toBe('draft');

    const c2 = await request(app)
      .get(`/api/projects/${projectId}/sync-cursor`)
      .set('X-BriefReady-Session', sessionCookie)
      .set('If-None-Match', c1.headers.etag);
    expect(c2.status).toBe(304);

    // Mutate project -> assert 200 with a new ETag
    const patchRes = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('X-BriefReady-Session', sessionCookie)
      .send({ title: 'Updated Sync Cursor Title' });
    expect(patchRes.status).toBe(200);

    const c3 = await request(app)
      .get(`/api/projects/${projectId}/sync-cursor`)
      .set('X-BriefReady-Session', sessionCookie)
      .set('If-None-Match', c1.headers.etag);
    expect(c3.status).toBe(200);
    expect(c3.headers.etag).toBeTruthy();
    expect(c3.headers.etag).not.toBe(c1.headers.etag);

    // Verify /events returns 410 when VERCEL=1
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = '1';
    try {
      const sseRes = await request(app)
        .get(`/api/projects/${projectId}/events`)
        .set('X-BriefReady-Session', sessionCookie);
      expect(sseRes.status).toBe(410);
      expect(sseRes.body.error.code).toBe('SSE_DISABLED');
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }
  });

  it('handles parallel double Clarity submit (1x 200, 1x 409), parallel CO-1/CO-2 numbering, and clarity/publish Idempotency-Key replay', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const userRepo = new InMemoryUserRepository();
    let transCalls = 0;

    const runner = {
      async generateText(opts: { systemInstruction?: string }) {
        if (opts?.systemInstruction?.includes('translator')) {
          transCalls += 1;
          const qItem = {
            id: 'q_1',
            itemId: 'itm_1',
            question: 'What is the timeline?',
            options: ['2 weeks', '4 weeks']
          };
          return JSON.stringify({ en: [qItem], ta: [qItem], hi: [qItem] });
        }
        return JSON.stringify({ en: [], ta: [], hi: [] });
      }
    } as unknown as StreamingTextRunner;

    const app = createApp({ projectRepo, userRepo, streamingRunner: runner });

    const created = await request(app).post('/api/projects').send({ title: 'Parallel CO & Clarity' });
    expect(created.status).toBe(201);
    const sessionCookie = created.headers['x-briefready-session'];
    const projectId = created.body.id as string;
    const chatId = created.body.chats[0].id as string;

    // Seed an open item/question via PATCH
    const seeded = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('X-BriefReady-Session', sessionCookie)
      .send({
        items: [
          {
            id: 'itm_1',
            category: 'DATE',
            label: 'Timeline',
            value: 'To be confirmed',
            tier: 'MISSING',
            verbatimQuote: null,
            translatedGloss: null,
            vagueTerm: null,
            verifiedOffset: null,
            provenance: { source: 'Original Request', timestamp: new Date().toISOString() }
          }
        ],
        questions: [
          {
            id: 'q_1',
            itemId: 'itm_1',
            priority: 'HIGH',
            question: 'What is the timeline?',
            quotedContext: null,
            inputType: 'option_pills',
            options: ['2 weeks', '4 weeks']
          }
        ]
      });
    expect(seeded.status).toBe(200);

    // 1. Idempotency replay on POST /clarity/publish
    const pubKey = '22222222-2222-4222-8222-222222222222';
    const pubBody = { label: 'Round 1' };
    const pub1 = await request(app)
      .post(`/api/projects/${projectId}/clarity/publish`)
      .set('X-BriefReady-Session', sessionCookie)
      .set('Idempotency-Key', pubKey)
      .send(pubBody);
    expect(pub1.status).toBe(201);
    expect(transCalls).toBe(1);

    const pub2 = await request(app)
      .post(`/api/projects/${projectId}/clarity/publish`)
      .set('X-BriefReady-Session', sessionCookie)
      .set('Idempotency-Key', pubKey)
      .send(pubBody);
    expect(pub2.status).toBe(201);
    expect(pub2.body.token).toBe(pub1.body.token);
    expect(transCalls).toBe(1);

    const pubMismatch = await request(app)
      .post(`/api/projects/${projectId}/clarity/publish`)
      .set('X-BriefReady-Session', sessionCookie)
      .set('Idempotency-Key', pubKey)
      .send({ label: 'Different Round' });
    expect(pubMismatch.status).toBe(422);
    expect(pubMismatch.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');

    // 2. Parallel double Clarity submit -> exactly ONE 200 and ONE 409
    const token = pub1.body.token as string;
    const submitPayload = {
      answers: [{ questionId: 'q_1', itemId: 'itm_1', value: '2 weeks', answer: '2 weeks', isCustom: false }],
      signerName: 'Bob',
      signerRole: 'Owner',
      acknowledged: true
    };
    const [sA, sB] = await Promise.all([
      request(app).post(`/api/clarity/${token}/submit`).send(submitPayload),
      request(app).post(`/api/clarity/${token}/submit`).send(submitPayload)
    ]);
    const statuses = [sA.status, sB.status].sort();
    expect(statuses).toEqual([200, 409]);

    const msgsAfterClarity = await request(app)
      .get(`/api/projects/${projectId}/chats/${chatId}/messages`)
      .set('X-BriefReady-Session', sessionCookie);
    const claritySyncMsgs = (msgsAfterClarity.body.messages as Array<{ sourceType: string }>).filter(
      (m) => m.sourceType === 'clarity_sync'
    );
    expect(claritySyncMsgs.length).toBe(1);

    // 3. Lock project and fire two parallel Change-Order approvals -> CO-1 & CO-2
    const lockRes = await request(app)
      .post(`/api/projects/${projectId}/lock`)
      .set('X-BriefReady-Session', sessionCookie)
      .send({ waiveCritical: true, waiverReason: 'Ready' });
    expect(lockRes.status).toBe(200);

    const co1Pub = await request(app)
      .post(`/api/projects/${projectId}/change-orders/publish`)
      .set('X-BriefReady-Session', sessionCookie)
      .send({
        title: 'Add SSO',
        scopeItems: ['Google SSO login'],
        costDelta: '+$500',
        timelineDelta: '+3 days'
      });
    const co2Pub = await request(app)
      .post(`/api/projects/${projectId}/change-orders/publish`)
      .set('X-BriefReady-Session', sessionCookie)
      .send({
        title: 'Add Audit Log',
        scopeItems: ['CSV export of audit log'],
        costDelta: '+$300',
        timelineDelta: '+2 days'
      });
    expect(co1Pub.status).toBe(201);
    expect(co2Pub.status).toBe(201);

    const [co1Sub, co2Sub] = await Promise.all([
      request(app)
        .post(`/api/clarity/${co1Pub.body.token}/submit`)
        .send({ decision: 'approved', signerName: 'Bob', signerRole: 'Owner', acknowledged: true }),
      request(app)
        .post(`/api/clarity/${co2Pub.body.token}/submit`)
        .send({ decision: 'approved', signerName: 'Bob', signerRole: 'Owner', acknowledged: true })
    ]);
    expect(co1Sub.status).toBe(200);
    expect(co2Sub.status).toBe(200);

    const projAfterCos = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('X-BriefReady-Session', sessionCookie);
    const codes = ((projAfterCos.body.briefData.changeOrders ?? []) as Array<{ code: string }>).map((c) => c.code);
    expect(codes).toEqual(['CO-1', 'CO-2']);
  });

  it('executes persistent Postgres rate-limit upsert SQL (increment, 429 trigger, and automatic window reset)', async () => {
    const buckets = new Map<string, { windowStartMs: number; hitCount: number }>();
    let fakeNowMs = 1_700_000_000_000;

    const fakePgClient: DbQueryClient = {
      async query<T>(text: string, values?: unknown[]) {
        expect(text).toBe(RATE_LIMIT_UPSERT_SQL);
        const bucketKey = String(values?.[0]);
        const windowMs = Number(values?.[1]);
        const existing = buckets.get(bucketKey);

        if (!existing || existing.windowStartMs <= fakeNowMs - windowMs) {
          const next = { windowStartMs: fakeNowMs, hitCount: 1 };
          buckets.set(bucketKey, next);
          return {
            rows: [{ hit_count: next.hitCount, window_start: new Date(next.windowStartMs) } as unknown as T],
            rowCount: 1,
            command: 'INSERT',
            oid: 0,
            fields: []
          };
        }

        existing.hitCount += 1;
        return {
          rows: [
            {
              hit_count: existing.hitCount,
              window_start: new Date(existing.windowStartMs)
            } as unknown as T
          ],
          rowCount: 1,
          command: 'INSERT',
          oid: 0,
          fields: []
        };
      }
    };

    const windowMs = 15 * 60 * 1000;
    const max = 2;

    const r1 = await executePostgresRateLimitCheck(fakePgClient, 'ai:user:1', windowMs, max, fakeNowMs);
    expect(r1.allowed).toBe(true);
    expect(r1.hitCount).toBe(1);
    expect(r1.remaining).toBe(1);

    const r2 = await executePostgresRateLimitCheck(fakePgClient, 'ai:user:1', windowMs, max, fakeNowMs + 1000);
    expect(r2.allowed).toBe(true);
    expect(r2.hitCount).toBe(2);
    expect(r2.remaining).toBe(0);

    const r3 = await executePostgresRateLimitCheck(fakePgClient, 'ai:user:1', windowMs, max, fakeNowMs + 2000);
    expect(r3.allowed).toBe(false);
    expect(r3.hitCount).toBe(3);
    expect(r3.remaining).toBe(0);

    // Advance past window expiry -> resets cleanly back to hitCount = 1
    fakeNowMs += windowMs + 1;
    const r4 = await executePostgresRateLimitCheck(fakePgClient, 'ai:user:1', windowMs, max, fakeNowMs);
    expect(r4.allowed).toBe(true);
    expect(r4.hitCount).toBe(1);
    expect(r4.remaining).toBe(1);
  });
});
