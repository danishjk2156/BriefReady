import { describe, expect, it, vi } from 'vitest';
import type { LlmAuditOutput } from '../src/schemas/audit.schema.js';
import type { WorkspaceProject } from '../src/schemas/project.schema.js';
import type { StreamingTextRunner } from '../src/services/adaptionClient.js';
import { runStreamingAuditPipeline } from '../src/services/auditStream.service.js';
import { processWorkspaceChatMessage } from '../src/services/continuousChat.service.js';
import { inspectReferenceUrls } from '../src/services/urlReference.service.js';

const MOCK_HTML = `<!doctype html>
<html>
  <head>
    <title>Acme Studio — Modern Product Design</title>
    <meta name="description" content="Productized design and booking platform." />
  </head>
  <body>
    <nav>
      <a href="/work">Work</a>
      <a href="/pricing">Pricing</a>
      <a href="/login">Sign In</a>
    </nav>
    <main>
      <h1>Ship faster with Acme</h1>
      <h2>Transparent Pricing Plans</h2>
      <p>Choose Starter plan ($29/mo) or Pro plan.</p>
      <h2>Book a Demo</h2>
      <p>Schedule an appointment on our calendar.</p>
      <form action="/contact">
        <input type="email" name="email" />
        <button type="submit">Send Message</button>
      </form>
    </main>
  </body>
</html>`;

function createMockFetch(html: string): typeof fetch {
  return vi.fn(async () => {
    return new Response(html, {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' }
    });
  }) as unknown as typeof fetch;
}

const publicDnsLookup = async () => [{ address: '93.184.216.34', family: 4 }];

function createDraftProject(): WorkspaceProject {
  const now = new Date().toISOString();
  return {
    id: 'proj_url_1',
    title: 'Studio Website',
    status: 'draft',
    rawMessage: 'Need a website for my studio.',
    outputLanguage: 'en',
    version: 1,
    createdAt: now,
    updatedAt: now,
    briefData: {
      projectType: 'PORTFOLIO_BROCHURE',
      items: [
        {
          id: 'itm_deliv',
          category: 'DELIVERABLE',
          label: 'Studio Website',
          value: 'Studio website',
          tier: 'CONFIRMED',
          confirmationState: 'CLIENT_CONFIRMED',
          verbatimQuote: 'website for my studio',
          translatedGloss: null,
          vagueTerm: null,
          verifiedOffset: { start: 7, end: 26 },
          matchStatus: 'exact',
          provenance: { source: 'Original Request', timestamp: now }
        },
        {
          id: 'itm_design_open',
          category: 'DESIGN',
          label: 'Design style',
          value: 'To be confirmed',
          tier: 'UNCLEAR',
          confirmationState: 'UNDECIDED',
          verbatimQuote: null,
          translatedGloss: null,
          vagueTerm: null,
          verifiedOffset: null,
          matchStatus: 'exact',
          provenance: { source: 'Original Request', timestamp: now }
        }
      ],
      vagueTerms: [],
      unsettledDecisions: [],
      checklist: [
        { id: 'chk_1', text: 'Studio Website: Studio website', isConfirmed: true, completed: false },
        { id: 'chk_2', text: 'Design style: To be confirmed', isConfirmed: false, completed: false }
      ],
      questions: [
        {
          id: 'q_design',
          itemId: 'itm_design_open',
          priority: 'MEDIUM',
          question: 'What visual style do you prefer?',
          quotedContext: null,
          inputType: 'option_pills',
          options: ['Minimalist', 'Bold']
        }
      ],
      collisions: [],
      explicitExclusions: [],
      acceptanceCriteria: [],
      rubricCoverage: {
        overallPercent: 50,
        dimensions: []
      },
      readinessBreakdown: {
        score: 50,
        finalScore: 50,
        confirmedCount: 1,
        unclearCount: 1,
        missingCount: 0,
        criticalCollisionCount: 0,
        warningCollisionCount: 0,
        cappedByCriticalCollision: false,
        capReason: null,
        summary: '50% ready'
      },
      clarityDraft: null,
      isLocked: false,
      lockedAt: null
    }
  };
}

describe('Phase 14 — Live Website URL Reading & Safe Reference Confirmation', () => {
  it('blocks SSRF targets (127.0.0.1, 169.254.169.254, 192.168.1.1) and private redirects without calling fetch on private IPs', async () => {
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      const urlStr = String(input);
      if (urlStr.startsWith('https://public-redirect.example/')) {
        return new Response(null, {
          status: 302,
          headers: { location: 'http://127.0.0.1/admin' }
        });
      }
      return new Response('<html><title>Should not reach</title></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' }
      });
    }) as unknown as typeof fetch;

    const results = await inspectReferenceUrls(
      'Check http://127.0.0.1:8080/secret and http://169.254.169.254/latest/meta-data',
      { fetchImpl: fetchSpy, dnsLookupImpl: publicDnsLookup }
    );
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({ url: 'http://127.0.0.1:8080/secret', error: 'Could not reach URL' });
    expect(results[1]).toMatchObject({
      url: 'http://169.254.169.254/latest/meta-data',
      error: 'Could not reach URL'
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    const privateLan = await inspectReferenceUrls('Also http://192.168.1.1/router', {
      fetchImpl: fetchSpy,
      dnsLookupImpl: publicDnsLookup
    });
    expect(privateLan[0]).toMatchObject({ url: 'http://192.168.1.1/router', error: 'Could not reach URL' });
    expect(fetchSpy).not.toHaveBeenCalled();

    const redirectBlocked = await inspectReferenceUrls('See https://public-redirect.example/start', {
      fetchImpl: fetchSpy,
      dnsLookupImpl: publicDnsLookup
    });
    expect(redirectBlocked[0]).toMatchObject({
      url: 'https://public-redirect.example/start',
      error: 'Could not reach URL'
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('extracts grounded HTML sections & features and generates "Is this what you want?" pills in Mode A without confirming scraped features', async () => {
    const fetchImpl = createMockFetch(MOCK_HTML);
    const summaries = await inspectReferenceUrls('Make my site like https://acme.example.com', {
      fetchImpl,
      dnsLookupImpl: publicDnsLookup
    });
    expect(summaries).toHaveLength(1);
    expect(summaries[0]?.title).toBe('Acme Studio — Modern Product Design');
    expect(summaries[0]?.observedSections).toContain('Pricing');
    expect(summaries[0]?.observedSections).toContain('Transparent Pricing Plans');
    expect(summaries[0]?.observedFeatures).toEqual(
      expect.arrayContaining(['Pricing table', 'Booking / calendar', 'Contact form', 'Login / auth'])
    );

    let capturedLlmInput = '';
    const mockRunner: StreamingTextRunner = {
      streamText: async (req) => {
        capturedLlmInput = req.input;
        const output: LlmAuditOutput = {
          title: 'Acme-style Website',
          detectedLanguage: 'en',
          projectType: 'PORTFOLIO_BROCHURE',
          referenceIntent: 'vague_reference',
          items: [
            {
              id: 'itm_1',
              category: 'DELIVERABLE',
              label: 'Website',
              value: 'Website',
              tier: 'CONFIRMED',
              verbatimQuote: 'Need a website',
              translatedGloss: null,
              vagueTerm: null
            },
            {
              id: 'itm_scraped_attempt',
              category: 'FEATURE',
              label: 'Pricing table',
              value: 'Pricing table from reference',
              tier: 'CONFIRMED',
              verbatimQuote: 'https://acme.example.com',
              translatedGloss: null,
              vagueTerm: null
            },
            {
              id: 'itm_ref',
              category: 'DESIGN',
              label: 'References Mentioned',
              value: 'To be confirmed',
              tier: 'UNCLEAR',
              verbatimQuote: 'like https://acme.example.com',
              translatedGloss: null,
              vagueTerm: null
            }
          ],
          vagueTerms: [],
          unsettledDecisions: [],
          checklist: [{ id: 'chk_1', text: 'Website: Website', isConfirmed: true, completed: false }],
          questions: [
            {
              id: 'q_1',
              itemId: 'itm_ref',
              priority: 'HIGH',
              question: 'What specifically should we take from this reference?',
              quotedContext: 'like https://acme.example.com',
              inputType: 'option_pills',
              options: ['Visual style & colors', 'Page layout & sections']
            }
          ]
        };
        return JSON.stringify(output);
      },
      generateText: async () => ''
    };

    const result = await runStreamingAuditPipeline(
      {
        rawMessage: 'Need a website like https://acme.example.com',
        sourceLanguage: 'en',
        outputLanguage: 'en',
        inputMethod: 'paste'
      },
      () => undefined,
      mockRunner,
      { urlReferenceOptions: { fetchImpl, dnsLookupImpl: publicDnsLookup } }
    );

    expect(capturedLlmInput).toContain('[Inspected Reference URL: https://acme.example.com/]');
    expect(capturedLlmInput).toContain('Observed Features: Pricing table, Booking / calendar');

    const pricingItem = result.verified.items.find((i) => i.label === 'Pricing table');
    expect(pricingItem?.tier).not.toBe('CONFIRMED');

    const urlQuestion = result.verified.questions.find((q) => /is this what you want/i.test(q.question));
    expect(urlQuestion).toBeDefined();
    expect(urlQuestion?.inputType).toBe('option_pills');
    expect(urlQuestion?.options).toEqual(
      expect.arrayContaining(['Pricing table', 'Booking / calendar', 'Visual style & colors only', 'None of these'])
    );
  });

  it('wires URL inspection into Mode B (continuousChat) without polluting rawMessage or confirming scraped features', async () => {
    const fetchImpl = createMockFetch(MOCK_HTML);
    const project = createDraftProject();
    let capturedLlmInput = '';

    const mockRunner: StreamingTextRunner = {
      streamText: async () => '',
      generateText: async (req) => {
        capturedLlmInput = req.input;
        return JSON.stringify({
          classification: 'client_followup',
          reference_intent: 'vague_reference',
          add_items: [
            {
              category: 'FEATURE',
              label: 'Booking / calendar',
              value: 'Booking / calendar',
              tier: 'CONFIRMED',
              verbatim_quote: 'https://acme.example.com'
            }
          ],
          update_items: [],
          resolve_item_ids: [],
          remove_item_ids: [],
          add_exclusions: [],
          add_questions: [],
          set_approver: null,
          chat_reply_summary: 'Reviewed your reference URL and added clarification options.'
        });
      }
    };

    const res = await processWorkspaceChatMessage({
      project,
      chat: {
        id: 'chat_1',
        projectId: project.id,
        title: 'Main',
        createdAt: project.createdAt,
        updatedAt: project.updatedAt
      },
      recentMessages: [],
      content: 'Make it like https://acme.example.com',
      sourceType: 'chat',
      llmRunner: mockRunner,
      urlReferenceOptions: { fetchImpl, dnsLookupImpl: publicDnsLookup }
    });

    expect(capturedLlmInput).toContain('[Inspected Reference URL: https://acme.example.com/]');
    expect(res.nextRawMessage).not.toContain('[Inspected Reference URL:');

    const bookingItem = res.nextBriefData.items.find((i) => i.label === 'Booking / calendar');
    expect(bookingItem?.tier ?? 'UNCLEAR').not.toBe('CONFIRMED');

    const urlQuestion = res.nextBriefData.questions.find((q) => /is this what you want/i.test(q.question));
    expect(urlQuestion).toBeDefined();
    expect(urlQuestion?.inputType).toBe('option_pills');
    expect(urlQuestion?.options).toEqual(
      expect.arrayContaining(['Pricing table', 'Booking / calendar', 'Visual style & colors only', 'None of these'])
    );
  });
});
