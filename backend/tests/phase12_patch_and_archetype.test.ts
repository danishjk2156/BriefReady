import { describe, expect, it } from 'vitest';
import { parseVisionOcrResponse } from '../src/services/adaptionClient.js';
import { extractAttachments } from '../src/services/attachment.service.js';
import { processWorkspaceChatMessage } from '../src/services/continuousChat.service.js';
import {
  ensureArchetypeMandatoryRequirements,
  evaluateRubricAndLint
} from '../src/services/readinessAndLinter.js';
import type { WorkspaceProject } from '../src/schemas/project.schema.js';

describe('Phase 12 — Archetype Rules, Visual Style Extraction & Patch Deduplication', () => {
  it('does not inject Lead Form & Inquiry Routing for a basic CSE student portfolio without form mentions', () => {
    const baseItems = [
      {
        id: 'itm_deliv',
        category: 'DELIVERABLE' as const,
        label: 'Portfolio website',
        value: 'Portfolio website for a CSE student',
        tier: 'CONFIRMED' as const,
        verbatimQuote: 'make me a website for my portfolio i am a cse student',
        translatedGloss: null,
        vagueTerm: null,
        confirmationState: 'CLIENT_CONFIRMED' as const,
        verifiedOffset: null,
        matchStatus: 'exact' as const,
        provenance: { source: 'Original Request' as const, timestamp: '2026-12-07T00:00:00.000Z' }
      }
    ];

    const arch = ensureArchetypeMandatoryRequirements('PORTFOLIO_BROCHURE', baseItems, []);
    expect(arch.items.some((i) => i.id === 'itm_arch_lead_form_routing')).toBe(false);
    expect(arch.questions.some((q) => q.id === 'q_arch_lead_form_routing')).toBe(false);
    expect(arch.items.some((i) => i.id === 'itm_arch_domain_hosting')).toBe(true);

    const lint = evaluateRubricAndLint({
      items: arch.items,
      projectType: 'PORTFOLIO_BROCHURE'
    });
    expect(lint.rubricCoverage.lead_form_routing).toBeUndefined();
  });

  it('injects Lead Form & Inquiry Routing when a portfolio request mentions an unclear contact form', () => {
    const itemsWithForm = [
      {
        id: 'itm_form',
        category: 'FEATURE' as const,
        label: 'Contact form',
        value: 'Include a contact form on the page',
        tier: 'UNCLEAR' as const,
        verbatimQuote: 'include a contact form',
        translatedGloss: null,
        vagueTerm: null,
        confirmationState: 'UNDECIDED' as const,
        verifiedOffset: null,
        matchStatus: 'exact' as const,
        provenance: { source: 'Original Request' as const, timestamp: '2026-12-07T00:00:00.000Z' }
      }
    ];

    const arch = ensureArchetypeMandatoryRequirements('PORTFOLIO_BROCHURE', itemsWithForm, []);
    expect(arch.questions.some((q) => q.id === 'q_arch_lead_form_routing')).toBe(true);
  });

  it('parses [Extracted Text] and [Visual Style Summary] from Vision OCR and passes includeVisualStyle on reference context', async () => {
    const parsed = parseVisionOcrResponse(
      '[Extracted Text]\nALEX CHEN — SYSTEMS ENGINEER\n\n[Visual Style Summary]\nDark charcoal canvas with warm terracotta accents, crisp editorial serif headings paired with geometric sans body copy, and a spacious single-column hero layout.'
    );
    expect(parsed.extractedText).toBe('ALEX CHEN — SYSTEMS ENGINEER');
    expect(parsed.visualStyleSummary).toContain('Dark charcoal canvas');

    let receivedIncludeVisualStyle = false;
    const result = await extractAttachments(
      [
        {
          buffer: Buffer.from('fake-img'),
          mimeType: 'image/jpeg',
          originalName: 'ref.jpg'
        }
      ],
      {
        visionOcr: {
          extractTextFromImage: async (input) => {
            receivedIncludeVisualStyle = Boolean(input.includeVisualStyle);
            return parsed;
          }
        }
      },
      { contextText: 'take design inspiration from it' }
    );

    expect(receivedIncludeVisualStyle).toBe(true);
    expect(result.extractedText).toBe('ALEX CHEN — SYSTEMS ENGINEER');
    expect(result.visualStyleSummary).toContain('Dark charcoal canvas');
  });

  it('updates open Design style item, removes Q2, and records visualStyleSummary without creating duplicates', async () => {
    const project: WorkspaceProject = {
      id: 'prj_test12',
      sessionId: '11111111-1111-4111-8111-111111111111',
      title: 'CSE Student Portfolio',
      status: 'draft',
      version: 1,
      rawMessage: 'make me a website for my portfolio i am a cse student',
      outputLanguage: 'en',
      briefData: {
        title: 'CSE Student Portfolio',
        projectType: 'PORTFOLIO_BROCHURE',
        detectedLanguage: 'en',
        outputLanguage: 'en',
        analysisEngine: 'adaption',
        items: [
          {
            id: 'itm_deliv',
            category: 'DELIVERABLE',
            label: 'Portfolio website',
            value: 'Portfolio website for a CSE student',
            tier: 'CONFIRMED',
            verbatimQuote: 'make me a website for my portfolio i am a cse student',
            translatedGloss: null,
            vagueTerm: null,
            confirmationState: 'CLIENT_CONFIRMED',
            verifiedOffset: null,
            matchStatus: 'exact',
            provenance: { source: 'Original Request', timestamp: '2026-12-07T00:00:00.000Z' }
          },
          {
            id: 'itm_design',
            category: 'DESIGN',
            label: 'Design style',
            value: 'To be confirmed',
            tier: 'MISSING',
            verbatimQuote: null,
            translatedGloss: null,
            vagueTerm: null,
            confirmationState: 'UNDECIDED',
            verifiedOffset: null,
            matchStatus: null,
            provenance: { source: 'Freelancer Draft', timestamp: '2026-12-07T00:00:00.000Z' }
          }
        ],
        vagueTerms: [],
        unsettledDecisions: [],
        checklist: [
          { id: 'chk_1', text: 'Portfolio website: Portfolio website for a CSE student', isConfirmed: true, completed: false },
          { id: 'chk_2', text: 'Design style: To be confirmed', isConfirmed: false, completed: false }
        ],
        questions: [
          {
            id: 'q_2',
            itemId: 'itm_design',
            priority: 'HIGH',
            question: 'What visual style, colors, or reference websites do you prefer?',
            quotedContext: null,
            inputType: 'free_text',
            options: null
          }
        ],
        collisions: [],
        explicitExclusions: [],
        acceptanceCriteria: [],
        isLocked: false,
        lockedAt: null,
        scopeChecks: []
      },
      createdAt: '2026-12-07T00:00:00.000Z',
      updatedAt: '2026-12-07T00:00:00.000Z'
    };

    const result = await processWorkspaceChatMessage({
      project,
      recentMessages: [],
      content:
        'take design inspiration from it\n\n[Visual Style Summary]\nMinimalist dark charcoal layout with warm terracotta accents and clean editorial serif headings.',
      sourceType: 'ocr'
    });

    expect(result.didUpdateBrief).toBe(true);
    const designItems = result.nextBriefData.items.filter((i) => i.category === 'DESIGN');
    expect(designItems).toHaveLength(1);
    expect(designItems[0]?.id).toBe('itm_design');
    expect(designItems[0]?.tier).toBe('CONFIRMED');
    expect(designItems[0]?.value).toMatch(/\[Screenshot Reference\]|Visual direction only/i);
    expect(designItems[0]?.value).toContain('Minimalist dark charcoal layout');
    expect(result.nextBriefData.questions.some((q) => q.id === 'q_2')).toBe(false);
  }, 15_000);
});
