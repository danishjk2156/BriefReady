import { describe, expect, it, vi } from 'vitest';
import type { LlmAuditOutput } from '../src/schemas/audit.schema.js';
import type { WorkspaceProject } from '../src/schemas/project.schema.js';
import { AdaptionResponsesClient, type StreamingTextRunner } from '../src/services/adaptionClient.js';
import {
  extractAttachments,
  hasReferenceIntent,
  parseVisionReferenceBlocks
} from '../src/services/attachment.service.js';
import { processWorkspaceChatMessage } from '../src/services/continuousChat.service.js';
import { InMemoryProjectRepository } from '../src/services/project.repository.js';

function createBaseChat(projectId: string) {
  const now = new Date().toISOString();
  return {
    id: 'chat_ref_1',
    projectId,
    title: 'Main Chat',
    createdAt: now,
    updatedAt: now
  };
}

function createBaseDraftProject(overrides?: Partial<WorkspaceProject>): WorkspaceProject {
  const now = new Date().toISOString();
  return {
    id: 'proj_ref_1',
    title: 'Salon Booking Website',
    status: 'draft',
    rawMessage: 'Need a salon website with modern design.',
    outputLanguage: 'en',
    version: 1,
    createdAt: now,
    updatedAt: now,
    briefData: {
      projectType: 'BOOKING_SERVICE',
      items: [
        {
          id: 'itm_deliv',
          category: 'DELIVERABLE',
          label: 'Salon Website',
          value: 'Salon website',
          tier: 'CONFIRMED',
          confirmationState: 'CLIENT_CONFIRMED',
          verbatimQuote: 'salon website',
          translatedGloss: null,
          vagueTerm: null,
          verifiedOffset: { start: 7, end: 20 },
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
          verbatimQuote: 'modern design',
          translatedGloss: null,
          vagueTerm: 'modern',
          verifiedOffset: { start: 26, end: 39 },
          matchStatus: 'exact',
          provenance: { source: 'Original Request', timestamp: now }
        }
      ],
      vagueTerms: [
        {
          term: 'modern',
          quote: 'modern design',
          risk: 'Subjective visual style',
          verifiedOffset: { start: 26, end: 39 },
          matchStatus: 'exact'
        }
      ],
      unsettledDecisions: [
        {
          id: 'dec_design',
          topic: 'Design style',
          whyItMatters: 'Aligns visual direction before design begins.',
          relatedItemId: 'itm_design_open'
        }
      ],
      checklist: [
        { id: 'chk_1', text: 'Salon Website: Salon website', isConfirmed: true, completed: false },
        { id: 'chk_2', text: 'Design style: To be confirmed', isConfirmed: false, completed: false }
      ],
      questions: [
        {
          id: 'q_design',
          itemId: 'itm_design_open',
          priority: 'MEDIUM',
          question: 'What visual direction defines "Design style"?',
          quotedContext: 'modern design',
          inputType: 'option_pills',
          options: ['Minimalist & clean', 'Bold & modern']
        }
      ],
      collisions: [],
      explicitExclusions: [],
      acceptanceCriteria: [],
      isLocked: false
    },
    ...overrides
  };
}

describe('Phase 13 — Generalized Reference Vision & Intent-Based Routing', () => {
  it('detects all reference intent keywords and parses the 3 observational vision blocks', async () => {
    for (const kw of [
      'reference',
      'inspiration',
      'like this',
      'action',
      'flow',
      'feature',
      'button',
      'layout',
      'section',
      'animation',
      'copy',
      'tone',
      'style',
      'design'
    ]) {
      expect(hasReferenceIntent(`Please check this ${kw}`)).toBe(true);
    }

    const visionOutput = [
      '[Extracted Text]',
      'Book Your Appointment',
      '',
      '[Visual Style Summary]',
      'Warm cream background with charcoal serif headings and muted gold accents.',
      '',
      '[Observed UI & Actions]',
      'sticky navbar, search filter bar, booking CTA button'
    ].join('\n');

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ output_text: visionOutput }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    );
    const client = new AdaptionResponsesClient({
      apiKey: 'test-key',
      visionModel: 'gemma-4-31b-it',
      fetchImpl: fetchMock
    });

    const extracted = await extractAttachments(
      [
        {
          buffer: Buffer.from('fake-image'),
          mimeType: 'image/png',
          originalName: 'ref.png'
        }
      ],
      { visionOcr: client }
    );

    expect(extracted.extractedText).toContain('[Extracted Text]');
    expect(extracted.extractedText).toContain('[Visual Style Summary]');
    expect(extracted.extractedText).toContain('[Observed UI & Actions]');

    const parsed = parseVisionReferenceBlocks(extracted.extractedText);
    expect(parsed.hasStructuredBlocks).toBe(true);
    expect(parsed.extractedText).toBe('Book Your Appointment');
    expect(parsed.visualStyleSummary).toContain('Warm cream background');
    expect(parsed.observedUiAndActions).toContain('booking CTA button');
  });

  it('1. design_visual: confirms visual direction with feature-exclusion boundary note and clears Design style', async () => {
    const project = createBaseDraftProject();
    const repo = new InMemoryProjectRepository();
    const message = [
      'Take design inspiration from this screenshot.',
      '',
      '[Attached Screenshot / Document Content]',
      '[Extracted Text]',
      'Luxe Studio',
      '',
      '[Visual Style Summary]',
      'Minimalist warm beige palette with clean editorial serif typography.',
      '',
      '[Observed UI & Actions]',
      'sticky navbar, search filter bar, booking CTA button'
    ].join('\n');

    const runner: StreamingTextRunner = {
      async streamText() {
        return JSON.stringify({} satisfies Partial<LlmAuditOutput>);
      },
      async generateText(req) {
        if (req.systemInstruction.includes('intent router')) {
          return JSON.stringify({ intent: 'brief_update' });
        }
        return JSON.stringify({
          classification: 'client_followup',
          reference_intent: 'design_visual',
          add_items: [
            {
              category: 'FEATURE',
              label: 'Search filter bar',
              value: 'Search filter bar',
              tier: 'CONFIRMED',
              verbatim_quote: 'search filter bar'
            }
          ],
          update_items: [
            {
              item_id: 'itm_design_open',
              new_value: 'Minimalist warm beige palette with clean editorial serif typography.',
              tier: 'CONFIRMED',
              verbatim_quote: 'Take design inspiration from this screenshot.'
            }
          ],
          add_questions: [],
          remove_item_ids: [],
          resolve_item_ids: [],
          add_exclusions: [],
          resolve_collision_ids: [],
          set_approver: null,
          chat_reply_summary: 'Updated visual direction from reference.'
        });
      }
    };

    const result = await processWorkspaceChatMessage({
      project,
      chat: createBaseChat(project.id),
      recentMessages: [],
      content: message,
      sourceType: 'ocr',
      llmRunner: runner
    });

    expect(result.didUpdateBrief).toBe(true);
    const designItems = result.nextBriefData!.items.filter((i) => i.category === 'DESIGN');
    expect(designItems).toHaveLength(1); // Updated by id, no duplicate
    expect(designItems[0]!.id).toBe('itm_design_open');
    expect(designItems[0]!.tier).toBe('CONFIRMED');
    expect(designItems[0]!.value).toContain(
      '(Visual direction only; interactive features visible in the reference are excluded unless listed in Deliverables.)'
    );

    // Unrequested observed feature must NOT be promoted
    expect(
      result.nextBriefData!.items.some((i) => /search filter/i.test(i.label) && i.tier === 'CONFIRMED')
    ).toBe(false);

    // Open Design style question and decision cleared
    expect(result.nextBriefData!.questions.some((q) => q.itemId === 'itm_design_open')).toBe(false);
    expect(result.nextBriefData!.unsettledDecisions.some((d) => /design style/i.test(d.topic))).toBe(false);
  });

  it('2. specific_feature_or_action: confirms ONLY the explicitly named booking action and ignores unrelated widgets', async () => {
    const project = createBaseDraftProject();
    const repo = new InMemoryProjectRepository();
    const message = [
      'Add this booking action from the screenshot.',
      '',
      '[Attached Screenshot / Document Content]',
      '[Extracted Text]',
      'Book Now',
      '',
      '[Visual Style Summary]',
      'Clean white layout with teal CTA buttons.',
      '',
      '[Observed UI & Actions]',
      'sticky navbar, search filter bar, booking CTA button'
    ].join('\n');

    const runner: StreamingTextRunner = {
      async streamText() {
        return '{}';
      },
      async generateText(req) {
        if (req.systemInstruction.includes('intent router')) {
          return JSON.stringify({ intent: 'brief_update' });
        }
        return JSON.stringify({
          classification: 'client_followup',
          reference_intent: 'specific_feature_or_action',
          add_items: [
            {
              category: 'FEATURE',
              label: 'Booking action',
              value: 'Booking CTA button & booking action',
              tier: 'CONFIRMED',
              verbatim_quote: 'Add this booking action'
            },
            {
              category: 'FEATURE',
              label: 'Search filter bar',
              value: 'Search filter bar',
              tier: 'CONFIRMED',
              verbatim_quote: 'search filter bar'
            }
          ],
          update_items: [],
          add_questions: [],
          remove_item_ids: [],
          resolve_item_ids: [],
          add_exclusions: [],
          resolve_collision_ids: [],
          set_approver: null,
          chat_reply_summary: 'Added booking action.'
        });
      }
    };

    const result = await processWorkspaceChatMessage({
      project,
      chat: createBaseChat(project.id),
      recentMessages: [],
      content: message,
      sourceType: 'ocr',
      llmRunner: runner
    });

    expect(result.didUpdateBrief).toBe(true);
    const confirmedFeatures = result.nextBriefData!.items.filter(
      (i) => i.category === 'FEATURE' && i.tier === 'CONFIRMED'
    );
    expect(confirmedFeatures.some((i) => /booking/i.test(i.label))).toBe(true);
    expect(confirmedFeatures.some((i) => /search/i.test(i.label))).toBe(false);
  });

  it('3. open_ended_etc: confirms named items (booking, reviews) and creates an UNCLEAR Clarify question for etc.', async () => {
    const project = createBaseDraftProject();
    const repo = new InMemoryProjectRepository();
    const message = [
      'Add features like booking, reviews, etc. from this site.',
      '',
      '[Attached Screenshot / Document Content]',
      '[Extracted Text]',
      'Book | Reviews | Live Chat | Newsletter',
      '',
      '[Visual Style Summary]',
      'Modern card-based UI.',
      '',
      '[Observed UI & Actions]',
      'booking button, reviews section, live chat widget, newsletter popup'
    ].join('\n');

    const runner: StreamingTextRunner = {
      async streamText() {
        return '{}';
      },
      async generateText(req) {
        if (req.systemInstruction.includes('intent router')) {
          return JSON.stringify({ intent: 'brief_update' });
        }
        return JSON.stringify({
          classification: 'client_followup',
          reference_intent: 'open_ended_etc',
          add_items: [
            {
              category: 'FEATURE',
              label: 'Booking',
              value: 'Booking feature',
              tier: 'CONFIRMED',
              verbatim_quote: 'booking'
            },
            {
              category: 'FEATURE',
              label: 'Reviews',
              value: 'Customer reviews section',
              tier: 'CONFIRMED',
              verbatim_quote: 'reviews'
            }
          ],
          update_items: [],
          add_questions: [],
          remove_item_ids: [],
          resolve_item_ids: [],
          add_exclusions: [],
          resolve_collision_ids: [],
          set_approver: null,
          chat_reply_summary: 'Confirmed booking and reviews; clarifying remaining features.'
        });
      }
    };

    const result = await processWorkspaceChatMessage({
      project,
      chat: createBaseChat(project.id),
      recentMessages: [],
      content: message,
      sourceType: 'ocr',
      llmRunner: runner
    });

    expect(result.didUpdateBrief).toBe(true);
    const items = result.nextBriefData!.items;
    expect(items.some((i) => i.label === 'Booking' && i.tier === 'CONFIRMED')).toBe(true);
    expect(items.some((i) => i.label === 'Reviews' && i.tier === 'CONFIRMED')).toBe(true);

    const unclearEtc = items.find((i) => i.tier === 'UNCLEAR' && /etc/i.test(i.label));
    expect(unclearEtc).toBeDefined();
    expect(unclearEtc!.superseded).not.toBe(true);

    const etcQuestion = result.nextBriefData!.questions.find((q) => q.itemId === unclearEtc!.id);
    expect(etcQuestion).toBeDefined();
    expect(etcQuestion!.options).toContain('Only the items I already named');
    expect(etcQuestion!.options).toContain('live chat widget');
  });

  it('4. vague_reference: logs under UNCLEAR References Mentioned without inflating Confirmed Scope and adds targeted Clarify question', async () => {
    const project = createBaseDraftProject();
    const repo = new InMemoryProjectRepository();
    const initialConfirmedCount = project.briefData.items.filter((i) => i.tier === 'CONFIRMED').length;

    const message = [
      'Make it like this.',
      '',
      '[Attached Screenshot / Document Content]',
      '[Extracted Text]',
      'Airbnb',
      '',
      '[Visual Style Summary]',
      'Bright white cards with coral accents and clean sans-serif typography.',
      '',
      '[Observed UI & Actions]',
      'search bar, category filter icons, listing grid, wishlist heart button'
    ].join('\n');

    const runner: StreamingTextRunner = {
      async streamText() {
        return '{}';
      },
      async generateText(req) {
        if (req.systemInstruction.includes('intent router')) {
          return JSON.stringify({ intent: 'brief_update' });
        }
        return JSON.stringify({
          classification: 'client_followup',
          reference_intent: 'vague_reference',
          add_items: [
            {
              category: 'FEATURE',
              label: 'Wishlist heart button',
              value: 'Wishlist heart button',
              tier: 'CONFIRMED',
              verbatim_quote: 'Make it like this.'
            }
          ],
          update_items: [],
          add_questions: [],
          remove_item_ids: [],
          resolve_item_ids: [],
          add_exclusions: [],
          resolve_collision_ids: [],
          set_approver: null,
          chat_reply_summary: 'Logged reference for clarification.'
        });
      }
    };

    const result = await processWorkspaceChatMessage({
      project,
      chat: createBaseChat(project.id),
      recentMessages: [],
      content: message,
      sourceType: 'ocr',
      llmRunner: runner
    });

    expect(result.didUpdateBrief).toBe(true);
    const afterConfirmedCount = result.nextBriefData!.items.filter((i) => i.tier === 'CONFIRMED').length;
    expect(afterConfirmedCount).toBe(initialConfirmedCount);

    const refUnclear = result.nextBriefData!.items.find(
      (i) => i.tier === 'UNCLEAR' && i.provenance.source === 'References Mentioned'
    );
    expect(refUnclear).toBeDefined();

    const refQuestion = result.nextBriefData!.questions.find(
      (q) => q.itemId === refUnclear!.id && q.question === 'What specifically should we take from this reference?'
    );
    expect(refQuestion).toBeDefined();
    expect(refQuestion!.options).toEqual([
      'Visual style & colors',
      'Page layout & sections',
      'Specific features / actions',
      'Brand tone & copy',
      'General vibe only'
    ]);
  });
});
