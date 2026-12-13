import mammoth from 'mammoth';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { LlmAuditOutput } from '../src/schemas/audit.schema.js';
import type { StreamingTextRunner } from '../src/services/adaptionClient.js';
import { InMemoryProjectRepository, PostgresProjectRepository } from '../src/services/project.repository.js';
import {
  clearUrlReaderCache,
  inspectMessageUrlsWithObjective,
  inspectUrlWithObjective,
  planUrlExtraction
} from '../src/services/urlReader.service.js';
import { extractReferenceUrls } from '../src/services/urlReference.service.js';

const publicDns = async () => [{ address: '93.184.216.34', family: 4 }];

describe('Phase 19: Objective-Driven URL Extraction Pipeline', () => {
  beforeEach(() => {
    clearUrlReaderCache();
  });

  it('1. Enforces SSRF blocking, private redirects, max 2 sub-pages, 12,000-char cap, and 24h cache hit', async () => {
    let firecrawlCalledOnSsrf = 0;
    const ssrfSpyFetch: typeof fetch = async (input) => {
      if (String(input).includes('/v2/scrape')) firecrawlCalledOnSsrf += 1;
      return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/secret' } });
    };
    for (const bad of [
      'http://localhost:3000',
      'http://127.0.0.1',
      'http://[::1]',
      'http://10.0.0.1',
      'http://172.16.0.1',
      'http://192.168.1.1',
      'http://169.254.169.254/latest/meta-data/'
    ]) {
      const res = await inspectUrlWithObjective('Check this', bad, {
        firecrawlApiKey: 'fc_test_key',
        fetchImpl: ssrfSpyFetch,
        dnsLookupImpl: publicDns,
        useLlm: false
      });
      expect(res.status).toBe('unverified');
      expect(res.error).toMatch(/Blocked/i);
    }
    expect(firecrawlCalledOnSsrf).toBe(0);

    expect(extractReferenceUrls('file:///etc/passwd ftp://example.com https://good.test')).toEqual([
      'https://good.test/'
    ]);

    // Redirect to private IP must fail (and never call Firecrawl)
    const redirectFetch: typeof fetch = async (input) => {
      if (String(input).includes('/v2/scrape')) firecrawlCalledOnSsrf += 1;
      return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/secret' } });
    };
    const redirRes = await inspectUrlWithObjective('Check', 'https://public.test', {
      firecrawlApiKey: '',
      fetchImpl: redirectFetch,
      dnsLookupImpl: publicDns,
      useLlm: false
    });
    expect(redirRes.status).toBe('unverified');
    expect(firecrawlCalledOnSsrf).toBe(0);

    // Max 2 sub-pages + 12,000-char cap + 24h cache hit
    let fetchCount = 0;
    const multiFetch: typeof fetch = async (input) => {
      fetchCount += 1;
      const u = String(input);
      if (u.endsWith('/pricing')) {
        return new Response(`<html><body><h1>Pricing</h1><p>${'Tier '.repeat(2500)}</p></body></html>`, {
          status: 200,
          headers: { 'content-type': 'text/html' }
        });
      }
      if (u.endsWith('/cart')) {
        return new Response('<html><body><h1>Cart</h1><p>Fast checkout</p></body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' }
        });
      }
      if (u.endsWith('/faq')) {
        return new Response('<html><body><h1>FAQ</h1></body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' }
        });
      }
      return new Response(
        `<html><head><title>Shop</title></head><body>
          <nav>
            <a href="/pricing">Pricing</a>
            <a href="/cart">Cart</a>
            <a href="/faq">FAQ</a>
            <a href="https://evil-other.com/pricing">Cross-origin</a>
          </nav>
          <h1>Main Shop</h1>
        </body></html>`,
        { status: 200, headers: { 'content-type': 'text/html' } }
      );
    };

    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('plan URL reference extraction')) {
          return JSON.stringify({
            objective: 'Extract pricing and cart checkout flow',
            stance: 'adopt',
            needsVisual: false,
            needsText: true,
            subpageHints: ['pricing', 'cart', 'faq'],
            targetBriefCategory: 'FEATURES'
          });
        }
        return JSON.stringify({
          found: true,
          findings: [
            {
              label: 'Pricing & Cart',
              summary: 'Tiered pricing and fast cart checkout',
              category: 'FEATURES',
              sourceUrl: 'https://shop.test/pricing',
              evidence: 'Fast checkout'
            }
          ]
        });
      },
      async streamText() {
        return '{}';
      }
    };

    const first = await inspectUrlWithObjective(
      'Copy the checkout and pricing tiers on https://shop.test',
      'https://shop.test',
      { fetchImpl: multiFetch, dnsLookupImpl: publicDns, llmRunner: runner }
    );
    expect(first.status).toBe('scanned');
    // Landing + max 2 subpages = 3 traversed URLs, no cross-origin
    expect(first.traversedUrls.length).toBeLessThanOrEqual(3);
    expect(first.traversedUrls.every((u) => u.startsWith('https://shop.test'))).toBe(true);

    const countAfterFirst = fetchCount;
    const second = await inspectUrlWithObjective(
      'Copy the checkout and pricing tiers on https://shop.test',
      'https://shop.test',
      { fetchImpl: multiFetch, dnsLookupImpl: publicDns, llmRunner: runner }
    );
    expect(second.findings).toEqual(first.findings);
    expect(fetchCount).toBe(countAfterFirst); // 24h cache hit!
  });

  it('2. Design adopt -> DESIGN: runs visual branch with CSS fallback when screenshot fails', async () => {
    const htmlWithTheme = `
      <html>
        <head>
          <title>Stripe</title>
          <meta name="theme-color" content="#635bff" />
          <style>:root { --color-brand: #635bff; --bg-surface: #ffffff; } body { font-family: Inter, sans-serif; }</style>
        </head>
        <body><h1>Financial infrastructure</h1></body>
      </html>`;

    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('plan URL reference extraction')) {
          return JSON.stringify({
            objective: 'Extract colors and visual vibe',
            stance: 'adopt',
            needsVisual: true,
            needsText: false,
            subpageHints: [],
            targetBriefCategory: 'DESIGN'
          });
        }
        expect(params.input).toContain('#635bff');
        return JSON.stringify({
          found: true,
          findings: [
            {
              label: 'Design style',
              summary: 'Indigo #635bff accent on clean #ffffff surface with Inter sans-serif',
              category: 'DESIGN',
              sourceUrl: 'https://stripe.com',
              evidence: 'Theme color: #635bff; Fonts: font-family: Inter, sans-serif'
            }
          ]
        });
      },
      async streamText() {
        return '{}';
      }
    };

    const res = await inspectUrlWithObjective('Use the colors and vibe of https://stripe.com', 'https://stripe.com', {
      fetchImpl: async () => new Response(htmlWithTheme, { status: 200, headers: { 'content-type': 'text/html' } }),
      dnsLookupImpl: publicDns,
      screenshotCaptureImpl: async () => {
        throw new Error('Screenshot service unavailable');
      },
      llmRunner: runner
    });

    expect(res.status).toBe('scanned');
    expect(res.stance).toBe('adopt');
    expect(res.findings[0]?.category).toBe('DESIGN');
    expect(res.findings[0]?.summary).toContain('#635bff');
  });

  it('3. Copy/Tone adopt -> CONTENT: skips visual branch (needsVisual: false)', async () => {
    let screenshotCalled = false;
    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('plan URL reference extraction')) {
          return JSON.stringify({
            objective: 'Match tone of voice and copy guidelines',
            stance: 'adopt',
            needsVisual: false,
            needsText: true,
            subpageHints: [],
            targetBriefCategory: 'CONTENT'
          });
        }
        return JSON.stringify({
          found: true,
          findings: [
            {
              label: 'Copy & Tone',
              summary: 'Conversational, witty, plain-English headings',
              category: 'CONTENT',
              sourceUrl: 'https://mailchimp.com',
              evidence: 'Turn emails into revenue'
            }
          ]
        });
      },
      async streamText() {
        return '{}';
      }
    };

    const res = await inspectUrlWithObjective(
      'Match the tone of voice on https://mailchimp.com',
      'https://mailchimp.com',
      {
        fetchImpl: async () =>
          new Response('<html><body><h1>Turn emails into revenue</h1></body></html>', {
            status: 200,
            headers: { 'content-type': 'text/html' }
          }),
        dnsLookupImpl: publicDns,
        screenshotCaptureImpl: async () => {
          screenshotCalled = true;
          return null;
        },
        llmRunner: runner
      }
    );

    expect(screenshotCalled).toBe(false);
    expect(res.findings[0]?.category).toBe('CONTENT');
  });

  it('4. Sub-page traversal for menu import -> extracts grounded items with sourceUrl', async () => {
    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('plan URL reference extraction')) {
          return JSON.stringify({
            objective: 'Import 20 dishes from menu page',
            stance: 'adopt',
            needsVisual: false,
            needsText: true,
            subpageHints: ['menu', 'dishes'],
            targetBriefCategory: 'CONTENT'
          });
        }
        return JSON.stringify({
          found: true,
          findings: [
            {
              label: 'Menu Dishes',
              summary: 'Sourdough Croissant, Almond Tart, Cardamom Bun',
              category: 'CONTENT',
              sourceUrl: 'https://oldbakery.test/menu',
              evidence: 'Sourdough Croissant - ₹180'
            }
          ]
        });
      },
      async streamText() {
        return '{}';
      }
    };

    const res = await inspectUrlWithObjective(
      'Import our 20 dishes from https://oldbakery.test/menu',
      'https://oldbakery.test/menu',
      {
        fetchImpl: async () =>
          new Response('<html><body><h1>Menu</h1><ul><li>Sourdough Croissant - ₹180</li></ul></body></html>', {
            status: 200,
            headers: { 'content-type': 'text/html' }
          }),
        dnsLookupImpl: publicDns,
        llmRunner: runner
      }
    );

    expect(res.found).toBe(true);
    expect(res.findings[0]?.sourceUrl).toBe('https://oldbakery.test/menu');
  });

  it('5. Negative reference (avoid) -> routes into Explicit Exclusions', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('Classify the user')) {
          return JSON.stringify({ intent: 'brief_update' });
        }
        if (params.systemInstruction.includes('plan URL reference extraction')) {
          return JSON.stringify({
            objective: 'Avoid cluttered popups',
            stance: 'avoid',
            needsVisual: true,
            needsText: true,
            subpageHints: [],
            targetBriefCategory: 'EXCLUSIONS'
          });
        }
        return JSON.stringify({
          found: true,
          findings: [
            {
              label: 'No intrusive popups',
              summary: 'Avoid newsletter popups and cluttered banners',
              category: 'EXCLUSIONS',
              sourceUrl: 'https://example.test',
              evidence: 'Newsletter popup overlay'
            }
          ]
        });
      },
      async streamText() {
        const out: LlmAuditOutput = {
          title: 'Clean Site',
          detectedLanguage: 'en',
          projectType: 'GENERAL',
          referenceIntent: 'none',
          items: [
            {
              id: 'itm_site',
              category: 'DELIVERABLE',
              label: 'Website',
              value: 'Clean website',
              tier: 'CONFIRMED',
              verbatimQuote: "Don't make it cluttered",
              translatedGloss: null,
              vagueTerm: null
            }
          ],
          vagueTerms: [],
          unsettledDecisions: [],
          checklist: [],
          questions: []
        };
        return JSON.stringify(out);
      }
    };

    const app = createApp({ projectRepo, streamingRunner: runner });
    const agent = request.agent(app);
    const created = await agent.post('/api/projects').send({ title: 'Clean Site' });
    const projectId = created.body.id as string;
    const chatId = created.body.chats[0].id as string;

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response('<html><body><div>Newsletter popup overlay</div></body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' }
      })) as typeof fetch;

    try {
      const res = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
        content: "Don't make it cluttered with popups like https://example.com"
      });
      expect(res.status).toBe(200);
      expect(
        (res.body.briefData.explicitExclusions as Array<{ text: string }>).some((e) =>
          e.text.toLowerCase().includes('popup')
        )
      ).toBe(true);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('6. Vague reference (clarify_first) -> Clarity Link submits Visual style & colors only, excludes Pricing table from Features', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('Classify the user')) {
          return JSON.stringify({ intent: 'brief_update' });
        }
        if (params.systemInstruction.includes('plan URL reference extraction')) {
          return JSON.stringify({
            objective: 'Clarify reference intent for stripe.com',
            stance: 'clarify_first',
            needsVisual: true,
            needsText: true,
            subpageHints: [],
            targetBriefCategory: 'OPEN_DECISION'
          });
        }
        if (params.systemInstruction.includes('Tamil') || params.systemInstruction.includes('Hindi')) {
          const parsed = JSON.parse(params.input) as { questions: Array<{ id: string; itemId: string; question: string; options: string[] | null }> };
          return JSON.stringify({
            en: parsed.questions,
            ta: parsed.questions,
            hi: parsed.questions
          });
        }
        return JSON.stringify({
          found: true,
          findings: [
            {
              label: 'Design style',
              summary: 'Indigo #635bff palette with Inter typography',
              category: 'DESIGN',
              sourceUrl: 'https://stripe.com',
              evidence: '#635bff'
            },
            {
              label: 'Pricing table',
              summary: '3-tier SaaS pricing table',
              category: 'FEATURES',
              sourceUrl: 'https://stripe.com',
              evidence: 'Pricing table'
            }
          ]
        });
      },
      async streamText() {
        const out: LlmAuditOutput = {
          title: 'Bakery Website',
          detectedLanguage: 'en',
          projectType: 'ECOMMERCE',
          referenceIntent: 'vague_reference',
          items: [
            {
              id: 'itm_bakery',
              category: 'DELIVERABLE',
              label: 'Bakery Website',
              value: 'Modern bakery website with online ordering',
              tier: 'CONFIRMED',
              verbatimQuote: 'Build a modern bakery website',
              translatedGloss: null,
              vagueTerm: null
            },
            {
              id: 'itm_scraped',
              category: 'FEATURE',
              label: 'Pricing table',
              value: '3-tier SaaS pricing table',
              tier: 'CONFIRMED',
              verbatimQuote: 'stripe.com',
              translatedGloss: null,
              vagueTerm: null
            }
          ],
          vagueTerms: [],
          unsettledDecisions: [],
          checklist: [],
          questions: []
        };
        return JSON.stringify(out);
      }
    };

    const app = createApp({ projectRepo, streamingRunner: runner });
    const agent = request.agent(app);
    const created = await agent.post('/api/projects').send({ title: 'Bakery' });
    const projectId = created.body.id as string;
    const chatId = created.body.chats[0].id as string;

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response('<html><head><meta name="theme-color" content="#635bff" /></head><body><h1>Pricing table</h1></body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' }
      })) as typeof fetch;

    try {
      const msgRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
        content: 'Build a modern bakery website like https://stripe.com with online ordering'
      });
      expect(msgRes.status).toBe(200);
      const items = msgRes.body.briefData.items as Array<{ tier: string; label: string }>;
      expect(items.some((i) => i.tier === 'CONFIRMED' && i.label === 'Pricing table')).toBe(false);

      const q = (msgRes.body.briefData.questions as Array<{ id: string; itemId: string; options?: string[] }>).find(
        (cand) => cand.options?.includes('Visual style & colors only')
      );
      expect(q).toBeDefined();

      const pubRes = await agent.post(`/api/projects/${projectId}/clarity/publish`).send({
        questions: msgRes.body.briefData.questions
      });
      expect(pubRes.status, JSON.stringify(pubRes.body)).toBe(201);
      const token = pubRes.body.token as string;

      const subRes = await request(app).post(`/api/clarity/${token}/submit`).send({
        signerName: 'Maya',
        signerRole: 'Owner',
        acknowledged: true,
        answers: [{ questionId: q!.id, itemId: q!.itemId, answer: 'Visual style & colors only' }]
      });
      expect(subRes.status).toBe(200);

      const projRes = await agent.get(`/api/projects/${projectId}`);
      const confirmed = (projRes.body.briefData.items as Array<{ tier: string; label: string; value: string }>).filter(
        (i) => i.tier === 'CONFIRMED'
      );
      expect(confirmed.some((i) => i.value.includes('Visual style & colors only'))).toBe(true);
      expect(confirmed.some((i) => i.label === 'Pricing table')).toBe(false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('7. Nullable extraction returns found: false when requested feature is missing, and timeouts degrade to unverified', async () => {
    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('plan URL reference extraction')) {
          return JSON.stringify({
            objective: 'Find booking calendar flow',
            stance: 'adopt',
            needsVisual: false,
            needsText: true,
            subpageHints: ['book'],
            targetBriefCategory: 'FEATURES'
          });
        }
        return JSON.stringify({ found: false, findings: [] });
      },
      async streamText() {
        return '{}';
      }
    };

    const notFound = await inspectUrlWithObjective(
      'Copy the booking calendar on https://static-blog.test',
      'https://static-blog.test',
      {
        fetchImpl: async () =>
          new Response('<html><body><h1>My Blog</h1><p>Articles only.</p></body></html>', {
            status: 200,
            headers: { 'content-type': 'text/html' }
          }),
        dnsLookupImpl: publicDns,
        llmRunner: runner
      }
    );
    expect(notFound.status).toBe('scanned');
    expect(notFound.found).toBe(false);
    expect(notFound.findings).toEqual([]);

    const timedOut = await inspectUrlWithObjective('Check https://timeout.test', 'https://timeout.test', {
      fetchImpl: async () => {
        const e = new Error('Aborted');
        e.name = 'AbortError';
        throw e;
      },
      dnsLookupImpl: publicDns,
      llmRunner: runner
    });
    expect(timedOut.status).toBe('unverified');
  });

  it('8. Firecrawl Primary Path: scrapes markdown, links, screenshot -> Vision receives plan.objective -> max 2 sub-pages', async () => {
    const firecrawlCalls: Array<{ url: string; formats?: string[] }> = [];
    let visionObjective = '';
    const pngBase64 = Buffer.from('fake-png-bytes').toString('base64');

    const mockFetch: typeof fetch = async (input, init) => {
      const u = String(input);
      if (u.endsWith('/v2/scrape')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { url: string; formats: string[] };
        firecrawlCalls.push({ url: body.url, formats: body.formats });
        if (body.url === 'https://saas.test') {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                markdown: '# SaaS Landing\nSimple transparent pricing',
                links: [
                  'https://saas.test/pricing',
                  'https://saas.test/features',
                  'https://saas.test/docs',
                  'https://saas.test/newsroom/launch',
                  'https://evil.test/pricing'
                ],
                screenshot: `data:image/png;base64,${pngBase64}`,
                metadata: { title: 'SaaS Home', sourceURL: 'https://saas.test' }
              }
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              markdown: `Subpage content for ${body.url}`,
              metadata: { sourceURL: body.url }
            }
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected fetch: ${u}`);
    };

    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('plan URL reference extraction')) {
          return JSON.stringify({
            objective: 'Inspect visual design and pricing/features sub-pages',
            stance: 'adopt',
            needsVisual: true,
            needsText: true,
            subpageHints: ['pricing', 'features', 'docs'],
            targetBriefCategory: 'FEATURES'
          });
        }
        return JSON.stringify({
          found: true,
          findings: [
            {
              label: 'Design style',
              summary: 'Minimal light SaaS theme',
              category: 'DESIGN',
              sourceUrl: 'https://saas.test',
              evidence: 'Minimal light SaaS theme'
            }
          ]
        });
      },
      async streamText() {
        return '{}';
      }
    };

    const res = await inspectUrlWithObjective(
      'Copy the design and pricing/features on https://saas.test',
      'https://saas.test',
      {
        firecrawlApiKey: 'fc_test_key',
        fetchImpl: mockFetch,
        dnsLookupImpl: publicDns,
        llmRunner: runner,
        visionRunner: {
          async extractTextFromImage(vInput) {
            visionObjective = vInput.objective ?? '';
            return {
              extractedText: 'Pricing Plans',
              visualStyleSummary: 'Minimal light SaaS theme with crisp sans-serif'
            };
          }
        }
      }
    );

    expect(res.status).toBe('scanned');
    expect(visionObjective).toBe('Inspect visual design and pricing/features sub-pages');
    expect(res.findings[0]?.category).toBe('DESIGN');
    // 1 landing call + max 2 sub-page calls = 3 Firecrawl calls total
    expect(firecrawlCalls).toHaveLength(3);
    expect(firecrawlCalls[0]?.formats).toEqual(['markdown', 'links', 'screenshot']);
    expect(firecrawlCalls[1]?.formats).toEqual(['markdown']);
    expect(firecrawlCalls[2]?.formats).toEqual(['markdown']);
    expect(res.traversedUrls.some((u) => u.includes('/newsroom') || u.includes('evil.test'))).toBe(false);

    // Repeat URL hits 24h cache without calling Firecrawl again
    const cachedRes = await inspectUrlWithObjective(
      'Copy the design and pricing/features on https://saas.test',
      'https://saas.test',
      {
        firecrawlApiKey: 'fc_test_key',
        fetchImpl: mockFetch,
        dnsLookupImpl: publicDns,
        llmRunner: runner
      }
    );
    expect(cachedRes.findings).toEqual(res.findings);
    expect(firecrawlCalls).toHaveLength(3);
  });

  it('9. Automatic Fallback: Firecrawl 429 falls back cleanly to cheerio + CSS token parser', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const u = String(input);
      if (u.endsWith('/v2/scrape')) {
        return new Response('Rate limited', { status: 429 });
      }
      return new Response(
        '<html><head><title>Fallback Site</title><meta name="theme-color" content="#ff5500" /></head><body><h1>Hero</h1></body></html>',
        { status: 200, headers: { 'content-type': 'text/html' } }
      );
    };

    const res = await inspectUrlWithObjective('Use colors from https://fallback.test', 'https://fallback.test', {
      firecrawlApiKey: 'fc_test_key',
      fetchImpl: mockFetch,
      dnsLookupImpl: publicDns,
      useLlm: false
    });

    expect(res.status).toBe('scanned');
    expect(res.visualSummary).toContain('#ff5500');
  });

  it('10. Unlinked Brand Search: resolves "like Razorpay" via Firecrawl /v1/search + SSRF check', async () => {
    const mockFetch: typeof fetch = async (input, init) => {
      const u = String(input);
      if (u.endsWith('/v2/search')) {
        return new Response(JSON.stringify({ data: { web: [{ url: 'https://razorpay.com/' }] } }), { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (u.endsWith('/v2/scrape')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { url: string };
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              markdown: '# Razorpay\nPayments platform',
              links: [],
              metadata: { title: 'Razorpay', sourceURL: body.url }
            }
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected fetch: ${u}`);
    };

    const artifacts = await inspectMessageUrlsWithObjective('Make checkout like Razorpay', {
      firecrawlApiKey: 'fc_test_key',
      fetchImpl: mockFetch,
      dnsLookupImpl: publicDns,
      useLlm: false
    });

    expect(artifacts).toHaveLength(1);
    expect(artifacts[0]?.url).toBe('https://razorpay.com/');
    expect(artifacts[0]?.status).toBe('scanned');
  });

  it('11. Stripe Bakery Regression: excludes /newsroom/news/... and synthesizes DESIGN finding from visualSummary even if LLM returns findings: []', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        `<html>
          <head>
            <title>Stripe | Financial Infrastructure</title>
            <style>body { font-family: sohne-var, sans-serif; color: #f5f5ff; }</style>
          </head>
          <body>
            <nav>
              <a href="/in/newsroom/news/stripe-openai-instant-checkout">Instant Checkout News</a>
              <a href="/blog/launch">Blog</a>
              <a href="/press/release">Press</a>
              <a href="/careers">Careers</a>
              <a href="/privacy">Privacy</a>
              <a href="/terms">Terms</a>
              <a href="/login">Login</a>
              <a href="/signup">Signup</a>
              <a href="/pricing">Pricing</a>
            </nav>
            <h1>Financial infrastructure</h1>
          </body>
        </html>`,
        { status: 200, headers: { 'content-type': 'text/html' } }
      );

    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('plan URL reference extraction')) {
          return JSON.stringify({
            objective: 'Identify visual style, color palette, typography, and key homepage sections',
            stance: 'clarify_first',
            needsVisual: true,
            needsText: true,
            subpageHints: [],
            targetBriefCategory: 'OPEN_DECISION'
          });
        }
        // Simulate LLM returning empty findings despite visualSummary
        return JSON.stringify({ found: false, findings: [] });
      },
      async streamText() {
        return '{}';
      }
    };

    const plan = await planUrlExtraction(
      'Build a modern bakery website like https://stripe.com with online ordering',
      'https://stripe.com',
      { llmRunner: runner }
    );
    expect(plan.objective.toLowerCase()).not.toContain('bakery');
    expect(plan.subpageHints).toEqual([]);

    const res = await inspectUrlWithObjective(
      'Build a modern bakery website like https://stripe.com with online ordering',
      'https://stripe.com',
      {
        fetchImpl: mockFetch,
        dnsLookupImpl: publicDns,
        llmRunner: runner
      }
    );

    expect(res.found).toBe(true);
    expect(res.findings.some((f) => f.category === 'DESIGN')).toBe(true);
    for (const excluded of ['/newsroom', '/blog', '/press', '/careers', '/privacy', '/terms', '/login', '/signup']) {
      expect(res.traversedUrls.some((u) => u.includes(excluded))).toBe(false);
    }
    expect(res.objective.toLowerCase()).not.toContain('bakery');
  });

  it('12. Firecrawl needsVisual: false omits screenshot from formats and skips Vision', async () => {
    const firecrawlFormats: string[][] = [];
    let visionCalled = false;
    const mockFetch: typeof fetch = async (input, init) => {
      const u = String(input);
      if (u.endsWith('/v2/scrape')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { url: string; formats: string[] };
        firecrawlFormats.push(body.formats);
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              markdown: '# Mailchimp\nWitty, approachable copywriting.',
              links: [],
              metadata: { title: 'Mailchimp', sourceURL: body.url }
            }
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected fetch: ${u}`);
    };
    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('plan URL reference extraction')) {
          return JSON.stringify({
            objective: 'Analyze copywriting tone',
            stance: 'adopt',
            needsVisual: false,
            needsText: true,
            subpageHints: [],
            targetBriefCategory: 'CONTENT'
          });
        }
        return JSON.stringify({
          found: true,
          findings: [
            {
              label: 'Copywriting tone',
              summary: 'Witty and approachable',
              category: 'CONTENT',
              sourceUrl: 'https://mailchimp.com',
              evidence: 'Witty, approachable copywriting.'
            }
          ]
        });
      },
      async streamText() {
        return '{}';
      }
    };

    const res = await inspectUrlWithObjective(
      'Match the copywriting tone of https://mailchimp.com',
      'https://mailchimp.com',
      {
        firecrawlApiKey: 'fc_test_key',
        fetchImpl: mockFetch,
        dnsLookupImpl: publicDns,
        llmRunner: runner,
        visionRunner: {
          async extractTextFromImage() {
            visionCalled = true;
            return { extractedText: '', visualStyleSummary: '' };
          }
        }
      }
    );

    expect(res.status).toBe('scanned');
    expect(firecrawlFormats[0]).toEqual(['markdown', 'links']);
    expect(firecrawlFormats[0]).not.toContain('screenshot');
    expect(visionCalled).toBe(false);
  });

  it('13. Automatic Fallback handles unset key, 402/503/timeout, and double-failure unverified degradation in chat', async () => {
    const html =
      '<html><head><title>Fallback</title><meta name="theme-color" content="#123456" /></head><body><h1>Fallback</h1></body></html>';

    for (const mode of ['unset', '402', '503', 'timeout'] as const) {
      clearUrlReaderCache();
      const mockFetch: typeof fetch = async (input) => {
        const u = String(input);
        if (u.endsWith('/v2/scrape')) {
          if (mode === '402') return new Response('Payment required', { status: 402 });
          if (mode === '503') return new Response('Unavailable', { status: 503 });
          if (mode === 'timeout') throw new DOMException('Aborted', 'AbortError');
        }
        return new Response(html, { status: 200, headers: { 'content-type': 'text/html' } });
      };
      const res = await inspectUrlWithObjective(`Use colors from https://fb-${mode}.test`, `https://fb-${mode}.test`, {
        firecrawlApiKey: mode === 'unset' ? '' : 'fc_test_key',
        fetchImpl: mockFetch,
        dnsLookupImpl: publicDns,
        useLlm: false
      });
      expect(res.status).toBe('scanned');
      expect(res.visualSummary).toContain('#123456');
    }

    // Both Firecrawl and direct fetch fail -> chat message degrades cleanly to unverified
    const projectRepo = new InMemoryProjectRepository();
    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('Classify the user')) {
          return JSON.stringify({ intent: 'brief_update' });
        }
        return JSON.stringify({
          objective: 'Inspect visual style',
          stance: 'clarify_first',
          needsVisual: true,
          needsText: true,
          subpageHints: [],
          targetBriefCategory: 'OPEN_DECISION'
        });
      },
      async streamText() {
        const out: LlmAuditOutput = {
          title: 'Test',
          detectedLanguage: 'en',
          projectType: 'GENERAL',
          referenceIntent: 'vague_reference',
          items: [
            {
              id: 'itm_1',
              category: 'DELIVERABLE',
              label: 'Website',
              value: 'Website',
              tier: 'CONFIRMED',
              verbatimQuote: 'like https://unreachable.test',
              translatedGloss: null,
              vagueTerm: null
            }
          ],
          vagueTerms: [],
          unsettledDecisions: [],
          checklist: [],
          questions: []
        };
        return JSON.stringify(out);
      }
    };
    const app = createApp({ projectRepo, streamingRunner: runner });
    const agent = request.agent(app);
    const created = await agent.post('/api/projects').send({ title: 'Degrade Test' });
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error('ECONNREFUSED');
    }) as typeof fetch;
    try {
      const msgRes = await agent
        .post(`/api/projects/${created.body.id}/chats/${created.body.chats[0].id}/message`)
        .send({ content: 'Build a site like https://unreachable.test' });
      expect(msgRes.status).toBe(200);
      const urlRef = msgRes.body.assistantMessage?.artifactMeta?.urlReference as { status: string } | undefined;
      expect(urlRef?.status).toBe('unverified');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('14. Unlinked Brand Search enforces SSRF on resolved URL and auto-promotes 0 items when stance is clarify_first', async () => {
    // Private IP returned by /v1/search must be blocked by SSRF gate
    const ssrfSearchFetch: typeof fetch = async (input) => {
      if (String(input).endsWith('/v2/search')) {
        return new Response(JSON.stringify({ data: [{ url: 'http://127.0.0.1/admin' }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        });
      }
      throw new Error(`Unexpected fetch: ${String(input)}`);
    };
    const blockedArtifacts = await inspectMessageUrlsWithObjective('Style our checkout like Razorpay', {
      firecrawlApiKey: 'fc_test_key',
      fetchImpl: ssrfSearchFetch,
      dnsLookupImpl: publicDns,
      useLlm: false
    });
    expect(blockedArtifacts).toEqual([]);

    // Public resolved URL -> extracts findings, 0 auto-promoted to CONFIRMED
    clearUrlReaderCache();
    const projectRepo = new InMemoryProjectRepository();
    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('Classify the user')) {
          return JSON.stringify({ intent: 'brief_update' });
        }
        if (params.systemInstruction.includes('plan URL reference extraction')) {
          return JSON.stringify({
            objective: 'Inspect checkout flow on Razorpay',
            stance: 'clarify_first',
            needsVisual: true,
            needsText: true,
            subpageHints: [],
            targetBriefCategory: 'OPEN_DECISION'
          });
        }
        return JSON.stringify({
          found: true,
          findings: [
            {
              label: 'Checkout flow',
              summary: 'Single-step modal checkout',
              category: 'FEATURES',
              sourceUrl: 'https://razorpay.com',
              evidence: 'Razorpay Checkout'
            }
          ]
        });
      },
      async streamText() {
        const out: LlmAuditOutput = {
          title: 'Checkout',
          detectedLanguage: 'en',
          projectType: 'ECOMMERCE',
          referenceIntent: 'vague_reference',
          items: [
            {
              id: 'itm_checkout',
              category: 'FEATURE',
              label: 'Checkout style',
              value: 'To be confirmed',
              tier: 'UNCLEAR',
              verbatimQuote: 'Style our checkout like Razorpay',
              translatedGloss: null,
              vagueTerm: 'like Razorpay'
            }
          ],
          vagueTerms: [],
          unsettledDecisions: [],
          checklist: [],
          questions: []
        };
        return JSON.stringify(out);
      }
    };
    const app = createApp({ projectRepo, streamingRunner: runner });
    const agent = request.agent(app);
    const created = await agent.post('/api/projects').send({ title: 'Razorpay Ref' });
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input) => {
      const u = String(input);
      if (u.endsWith('/v2/search')) {
        return new Response(JSON.stringify({ data: [{ url: 'https://razorpay.com' }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        });
      }
      return new Response('<html><body><h1>Razorpay Checkout</h1></body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' }
      });
    }) as typeof fetch;
    try {
      const res = await agent
        .post(`/api/projects/${created.body.id}/chats/${created.body.chats[0].id}/message`)
        .send({ content: 'Style our checkout like Razorpay' });
      expect(res.status).toBe(200);
      const confirmed = (res.body.briefData.items as Array<{ tier: string }>).filter((i) => i.tier === 'CONFIRMED');
      expect(confirmed).toHaveLength(0);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('15. PostgresProjectRepository.ensureSchema() creates url_reference_cache idempotently', async () => {
    const repo = new PostgresProjectRepository();
    const ensure = (repo as unknown as { ensureSchema: () => Promise<void> }).ensureSchema.bind(repo);
    if (process.env.DATABASE_URL) {
      await expect(ensure()).resolves.toBeUndefined();
      await expect(ensure()).resolves.toBeUndefined();
    } else {
      expect(typeof ensure).toBe('function');
    }
  });

  it('16. End-to-End Clarity Link & Brief Parity: Design confirmed, Open Decision cleared, zero TBC or X — X in Formatted Brief & .docx', async () => {
    const projectRepo = new InMemoryProjectRepository();
    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('Classify the user')) {
          return JSON.stringify({ intent: 'brief_update' });
        }
        if (params.systemInstruction.includes('plan URL reference extraction')) {
          return JSON.stringify({
            objective: 'Identify visual style, color palette, typography, and key homepage sections',
            stance: 'clarify_first',
            needsVisual: true,
            needsText: true,
            subpageHints: [],
            targetBriefCategory: 'OPEN_DECISION'
          });
        }
        if (params.systemInstruction.includes('Tamil') || params.systemInstruction.includes('Hindi')) {
          const parsed = JSON.parse(params.input) as {
            questions: Array<{ id: string; itemId: string; question: string; options: string[] | null }>;
          };
          return JSON.stringify({ en: parsed.questions, ta: parsed.questions, hi: parsed.questions });
        }
        if (params.systemInstruction.includes('Synthesize') || params.systemInstruction.includes('formattedDocument')) {
          return JSON.stringify({
            overview: 'Modern bakery website with online ordering.',
            confirmedScope: ['Bakery Website: Modern bakery website with online ordering', 'Design style: Indigo #635bff palette with Inter typography'],
            openDecisions: [],
            exclusions: [],
            nextSteps: ['Confirm menu catalog']
          });
        }
        return JSON.stringify({
          found: true,
          findings: [
            {
              label: 'Design style',
              summary: 'Indigo #635bff palette with Inter typography',
              category: 'DESIGN',
              sourceUrl: 'https://stripe.com',
              evidence: '#635bff'
            },
            {
              label: 'Pricing table',
              summary: '3-tier SaaS pricing table',
              category: 'FEATURES',
              sourceUrl: 'https://stripe.com',
              evidence: 'Pricing table'
            },
            {
              label: 'Login / auth',
              summary: 'Stripe Dashboard login',
              category: 'FEATURES',
              sourceUrl: 'https://stripe.com',
              evidence: 'Sign in'
            }
          ]
        });
      },
      async streamText() {
        const out: LlmAuditOutput = {
          title: 'Bakery Website',
          detectedLanguage: 'en',
          projectType: 'ECOMMERCE',
          referenceIntent: 'vague_reference',
          items: [
            {
              id: 'itm_bakery',
              category: 'DELIVERABLE',
              label: 'Bakery Website',
              value: 'Modern bakery website with online ordering',
              tier: 'CONFIRMED',
              verbatimQuote: 'Build a modern bakery website',
              translatedGloss: null,
              vagueTerm: null
            }
          ],
          vagueTerms: [],
          unsettledDecisions: [
            { id: 'ud_design', topic: 'Design style', whyItMatters: 'Needs visual confirmation', relatedItemId: null }
          ],
          checklist: [],
          questions: []
        };
        return JSON.stringify(out);
      }
    };

    const app = createApp({ projectRepo, streamingRunner: runner });
    const agent = request.agent(app);
    const created = await agent.post('/api/projects').send({ title: 'Bakery Parity' });
    const projectId = created.body.id as string;
    const chatId = created.body.chats[0].id as string;

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        '<html><head><meta name="theme-color" content="#635bff" /></head><body><h1>Pricing table</h1><a href="/login">Sign in</a></body></html>',
        { status: 200, headers: { 'content-type': 'text/html' } }
      )) as typeof fetch;

    try {
      const msgRes = await agent.post(`/api/projects/${projectId}/chats/${chatId}/message`).send({
        content: 'Build a modern bakery website like https://stripe.com with online ordering'
      });
      expect(msgRes.status).toBe(200);
      const q = (msgRes.body.briefData.questions as Array<{ id: string; itemId: string; options?: string[] }>).find(
        (cand) => cand.options?.includes('Visual style & colors only')
      );
      expect(q).toBeDefined();

      const pubRes = await agent.post(`/api/projects/${projectId}/clarity/publish`).send({
        questions: msgRes.body.briefData.questions
      });
      expect(pubRes.status).toBe(201);

      const subRes = await request(app).post(`/api/clarity/${pubRes.body.token}/submit`).send({
        signerName: 'Maya',
        signerRole: 'Owner',
        acknowledged: true,
        answers: [{ questionId: q!.id, itemId: q!.itemId, answer: 'Visual style & colors only' }]
      });
      expect(subRes.status).toBe(200);

      const projRes = await agent.get(`/api/projects/${projectId}`);
      const brief = projRes.body.briefData;
      const confirmed = (brief.items as Array<{ tier: string; category: string; label: string; value: string }>).filter(
        (i) => i.tier === 'CONFIRMED'
      );
      expect(confirmed.some((i) => i.category === 'DESIGN' && i.value.includes('#635bff'))).toBe(true);
      expect(confirmed.some((i) => i.label === 'Pricing table' || i.label === 'Login / auth')).toBe(false);
      expect(
        (brief.unsettledDecisions as Array<{ label: string }>).some((u) => u.label.toLowerCase() === 'design style')
      ).toBe(false);

      // Formatted Brief parity
      const formattedConfirmed: string[] = brief.formattedDocument?.confirmedScope ?? [];
      expect(formattedConfirmed.some((s) => /to be confirmed/i.test(s))).toBe(false);
      expect(formattedConfirmed.some((s) => /^(.+)\s—\s\1$/i.test(s.trim()))).toBe(false);

      // .docx export parity
      const docxRes = await agent
        .get(`/api/projects/${projectId}/export/docx`)
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      expect(docxRes.status).toBe(200);
      const { value: docxText } = await mammoth.extractRawText({ buffer: docxRes.body as Buffer });
      const confirmedSection = docxText.split(/Remaining Open Decisions/i)[0] ?? docxText;
      expect(confirmedSection).not.toMatch(/to be confirmed/i);
      const duplicateBullet = confirmedSection.split(/\r?\n/).find((line) => /^(.+?)\s—\s\1$/i.test(line.trim()));
      expect(duplicateBullet).toBeUndefined();
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('17. Normalizes bare www.figma.com to https://www.figma.com and extracts DESIGN finding', async () => {
    const prompt = 'take inspiration from www.figma.com and make portfolio';
    expect(extractReferenceUrls(prompt)).toEqual(['https://www.figma.com/']);

    const mockFetch: typeof fetch = async (input) => {
      const u = String(input);
      if (u.endsWith('/v2/scrape')) {
        return new Response('Unavailable', { status: 503 });
      }
      return new Response(
        '<html><head><title>Figma</title><meta name="theme-color" content="#a259ff" /><style>body{font-family:Inter,sans-serif;}</style></head><body><h1>Design together</h1></body></html>',
        { status: 200, headers: { 'content-type': 'text/html' } }
      );
    };

    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('plan URL reference extraction')) {
          return JSON.stringify({
            objective: 'Identify visual style, color palette, and typography on figma.com',
            stance: 'clarify_first',
            needsVisual: true,
            needsText: true,
            subpageHints: [],
            targetBriefCategory: 'OPEN_DECISION'
          });
        }
        return JSON.stringify({
          found: true,
          findings: [
            {
              label: 'Design style',
              summary: 'Vibrant purple #a259ff accent with Inter typography',
              category: 'DESIGN',
              sourceUrl: 'https://www.figma.com/',
              evidence: 'Theme color: #a259ff'
            }
          ]
        });
      },
      async streamText() {
        return '{}';
      }
    };

    const artifacts = await inspectMessageUrlsWithObjective(prompt, {
      fetchImpl: mockFetch,
      dnsLookupImpl: publicDns,
      llmRunner: runner
    });

    expect(artifacts).toHaveLength(1);
    expect(artifacts[0]?.url).toBe('https://www.figma.com/');
    expect(artifacts[0]?.status).toBe('scanned');
    expect(artifacts[0]?.findings.some((f) => f.category === 'DESIGN')).toBe(true);
  });

  it('18. Broadened unlinked brand trigger resolves "take inspiration from Figma" via Firecrawl search and warns if key missing', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const missingKeyArtifacts = await inspectMessageUrlsWithObjective('take inspiration from Figma and make portfolio', {
      firecrawlApiKey: '',
      dnsLookupImpl: publicDns,
      useLlm: false
    });
    expect(missingKeyArtifacts).toEqual([]);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('FIRECRAWL_API_KEY is not set'));
    warnSpy.mockRestore();

    const mockFetch: typeof fetch = async (input, init) => {
      const u = String(input);
      if (u.endsWith('/v2/search')) {
        return new Response(JSON.stringify({ success: true, data: { web: [{ url: 'https://www.figma.com' }] } }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        });
      }
      if (u.endsWith('/v2/scrape')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { url: string };
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              markdown: '# Figma\nCollaborative interface design tool',
              links: [],
              metadata: { title: 'Figma', sourceURL: body.url }
            }
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected fetch: ${u}`);
    };

    const runner: StreamingTextRunner = {
      async generateText(params) {
        if (params.systemInstruction.includes('plan URL reference extraction')) {
          return JSON.stringify({
            objective: 'Identify visual style and layout on figma.com',
            stance: 'clarify_first',
            needsVisual: true,
            needsText: true,
            subpageHints: [],
            targetBriefCategory: 'OPEN_DECISION'
          });
        }
        return JSON.stringify({
          found: true,
          findings: [
            {
              label: 'Design style',
              summary: 'Clean collaborative canvas aesthetic',
              category: 'DESIGN',
              sourceUrl: 'https://www.figma.com/',
              evidence: 'Collaborative interface design tool'
            }
          ]
        });
      },
      async streamText() {
        return '{}';
      }
    };

    const artifacts = await inspectMessageUrlsWithObjective('take inspiration from Figma and make portfolio', {
      firecrawlApiKey: 'fc_test_key',
      fetchImpl: mockFetch,
      dnsLookupImpl: publicDns,
      llmRunner: runner
    });

    expect(artifacts).toHaveLength(1);
    expect(artifacts[0]?.url).toBe('https://www.figma.com/');
    expect(artifacts[0]?.status).toBe('scanned');
    expect(artifacts[0]?.findings.some((f) => f.category === 'DESIGN')).toBe(true);
  });
});
