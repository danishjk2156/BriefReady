import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import {
  assertSessionOwner,
  getOrCreateSessionId,
  getSessionIdFromRequest
} from '../middleware/session.js';
import {
  auditRequestSchema,
  patchBriefSchema,
  type BriefDetail,
  type ClarifyingQuestion,
  type ScopeCheckResult,
  type ScopeDiffItem
} from '../schemas/audit.schema.js';
import { type StreamingTextRunner } from '../services/adaptionClient.js';
import { runStreamingAuditPipeline } from '../services/auditStream.service.js';
import { type BriefRepository } from '../services/brief.repository.js';
import { generateThreeLanguageClarityLink } from '../services/clarityLink.service.js';

const scopeCheckBodySchema = z.object({
  newMessage: z.string().trim().min(10, 'Paste at least 10 characters from the client message.')
});

const followUpBodySchema = z.object({
  itemId: z.string().min(1),
  answer: z.string().trim().min(1).max(2000)
});

function evaluateScopeDiff(brief: BriefDetail, newMessage: string): ScopeCheckResult {
  const checkedAt = new Date().toISOString();
  const clauses = newMessage
    .split(/(?:[.!?\n]+|\b(?:also|plus|and also|oh and|by the way)\b)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);

  const normalizedBaseline = brief.items
    .filter((i) => i.tier === 'CONFIRMED')
    .map((i) => ({
      item: i,
      tokens: `${i.label} ${i.value} ${i.verbatimQuote ?? ''}`
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 3)
    }));

  const targetClauses = clauses.length > 0 ? clauses : [newMessage.trim()];
  const diffs: ScopeDiffItem[] = [];

  for (const clause of targetClauses) {
    const clauseWords = clause
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3);

    let bestMatch: { item: BriefDetail['items'][number]; overlap: number } | null = null;
    for (const entry of normalizedBaseline) {
      const overlap = clauseWords.filter((w) => entry.tokens.includes(w)).length;
      if (overlap > (bestMatch?.overlap ?? 0)) {
        bestMatch = { item: entry.item, overlap };
      }
    }

    const explicitAdditionCue =
      /\b(add|extra|new page|blog|cms|dark mode|admin panel|analytics|multi-language|translations|subscription|loyalty|push notifications|mobile app|redesign|change the deadline|earlier)\b/i.test(
        clause
      );

    let verdict: ScopeDiffItem['verdict'];
    let rationale: string;
    let suggestedImpact: string;
    let baselineQuote: string | null = null;

    if (bestMatch && bestMatch.overlap >= 2 && !explicitAdditionCue) {
      verdict = 'IN_SCOPE';
      baselineQuote = bestMatch.item.verbatimQuote ?? `${bestMatch.item.label}: ${bestMatch.item.value}`;
      rationale = `Directly aligns with agreed requirement "${bestMatch.item.label}".`;
      suggestedImpact = 'Included in current baseline — no change order required.';
    } else if (bestMatch && bestMatch.overlap >= 1) {
      verdict = 'GREY_AREA';
      baselineQuote = bestMatch.item.verbatimQuote ?? `${bestMatch.item.label}: ${bestMatch.item.value}`;
      rationale = `Touches existing requirement "${bestMatch.item.label}", but adds details not explicitly confirmed.`;
      suggestedImpact = 'Confirm effort boundary before starting.';
    } else {
      verdict = 'OUT_OF_SCOPE';
      baselineQuote = null;
      rationale = 'Not present anywhere in the confirmed baseline or original client wording.';
      suggestedImpact = 'Quote as a separate Change Order or schedule into Phase 2.';
    }

    diffs.push({
      id: `dif_${crypto.randomBytes(4).toString('hex')}`,
      requestedText: clause,
      verdict,
      newMessageQuote: clause,
      baselineQuote,
      rationale,
      suggestedImpact
    });
  }

  const inScopeCount = diffs.filter((d) => d.verdict === 'IN_SCOPE').length;
  const greyAreaCount = diffs.filter((d) => d.verdict === 'GREY_AREA').length;
  const outOfScopeCount = diffs.filter((d) => d.verdict === 'OUT_OF_SCOPE').length;
  const outList = diffs
    .filter((d) => d.verdict === 'OUT_OF_SCOPE')
    .map((d) => `- "${d.newMessageQuote}"`)
    .join('\n');

  const replyLines = [
    `Hi! Thanks for sharing these updates for "${brief.title}".`,
    '',
    'I checked your message against our agreed project baseline:',
    ...(inScopeCount > 0 ? ['', `Already covered in scope (${inScopeCount} item${inScopeCount > 1 ? 's' : ''}) — happy to proceed.`] : []),
    ...(outList
      ? [
          '',
          'Outside our agreed baseline (Change Order / Phase 2):',
          outList,
          '',
          'I can share a quick Change Order estimate with timeline impact, or park these for Phase 2. Which do you prefer?'
        ]
      : ['', 'Let me know if you want to confirm the details above before implementation.'])
  ];

  return {
    briefId: brief.id,
    checkedAt,
    summary: { inScopeCount, greyAreaCount, outOfScopeCount },
    diffs,
    changeOrderReply: replyLines.join('\n')
  };
}

export interface BriefsControllerDeps {
  repo: BriefRepository;
  streamingRunner: StreamingTextRunner;
}

function writeSseEvent(res: Response, event: string, data: unknown): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

export function createBriefsController(deps: BriefsControllerDeps) {
  return {
    listBriefs: async (req: Request, res: Response): Promise<void> => {
      const sessionId = getSessionIdFromRequest(req) ?? '';
      const briefs = deps.repo.listBriefsBySession
        ? await deps.repo.listBriefsBySession(sessionId)
        : [];
      res.status(200).json({ briefs });
    },

    audit: async (req: Request, res: Response): Promise<void> => {
      const input = auditRequestSchema.parse(req.body);
      const sessionId = getOrCreateSessionId(req, res);

      const pipeline = await runStreamingAuditPipeline(
        input,
        () => undefined,
        deps.streamingRunner
      );

      const briefId = `brf_${crypto.randomBytes(6).toString('base64url')}`;
      const detail = await deps.repo.createBrief({
        id: briefId,
        sessionId,
        title: pipeline.title,
        rawMessage: pipeline.verified.nfcRawMessage,
        detectedLanguage: pipeline.detectedLanguage,
        outputLanguage: input.outputLanguage,
        auditPayload: {
          items: pipeline.verified.items,
          vagueTerms: pipeline.verified.vagueTerms,
          unsettledDecisions: pipeline.unsettledDecisions,
          checklist: pipeline.checklist,
          questions: pipeline.verified.questions
        }
      });

      res.status(201).json(detail);
    },

    auditStream: async (req: Request, res: Response): Promise<void> => {
      const input = auditRequestSchema.parse(req.body);
      const sessionId = getOrCreateSessionId(req, res);

      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();

      try {
        const pipeline = await runStreamingAuditPipeline(
          input,
          (delta) => {
            writeSseEvent(res, 'chunk', { text: delta });
          },
          deps.streamingRunner
        );

        const briefId = `brf_${crypto.randomBytes(6).toString('base64url')}`;
        const detail = await deps.repo.createBrief({
          id: briefId,
          sessionId,
          title: pipeline.title,
          rawMessage: pipeline.verified.nfcRawMessage,
          detectedLanguage: pipeline.detectedLanguage,
          outputLanguage: input.outputLanguage,
          auditPayload: {
            items: pipeline.verified.items,
            vagueTerms: pipeline.verified.vagueTerms,
            unsettledDecisions: pipeline.unsettledDecisions,
            checklist: pipeline.checklist,
            questions: pipeline.verified.questions
          }
        });

        writeSseEvent(res, 'verified', detail);
      } catch (err) {
        const errorPayload =
          err instanceof AppError
            ? { code: err.code, message: err.message, details: err.details }
            : {
                code: 'AUDIT_STREAM_ERROR',
                message: err instanceof Error ? err.message : 'Streaming audit failed.',
                details: null
              };
        writeSseEvent(res, 'error', { error: errorPayload });
      } finally {
        res.end();
      }
    },

    getById: async (req: Request, res: Response): Promise<void> => {
      const id = String(req.params.id ?? '');
      const record = await deps.repo.getBriefWithOwner(id);
      if (!record) {
        throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief '${id}' not found.`);
      }
      assertSessionOwner(req, record.sessionId);
      res.status(200).json(record.detail);
    },

    patchById: async (req: Request, res: Response): Promise<void> => {
      const id = String(req.params.id ?? '');
      const patch = patchBriefSchema.parse(req.body);
      const sessionId = getSessionIdFromRequest(req) ?? '';
      const updated = await deps.repo.patchBrief(id, sessionId, patch);
      res.status(200).json(updated);
    },

    deleteById: async (req: Request, res: Response): Promise<void> => {
      const id = String(req.params.id ?? '');
      const sessionId = getSessionIdFromRequest(req) ?? '';
      await deps.repo.deleteBrief(id, sessionId);
      res.status(204).send();
    },

    createClarityLink: async (req: Request, res: Response): Promise<void> => {
      const id = String(req.params.id ?? '');
      const sessionId = getSessionIdFromRequest(req) ?? '';
      const existing = await deps.repo.getBriefWithOwner(id);
      if (existing?.detail.isLocked) {
        throw new AppError(
          409,
          'BASELINE_LOCKED',
          'Cannot generate a new Clarity Link for a locked baseline.'
        );
      }
      const result = await generateThreeLanguageClarityLink(
        id,
        sessionId,
        deps.repo,
        deps.streamingRunner
      );
      res.status(201).json(result);
    },

    lockById: async (req: Request, res: Response): Promise<void> => {
      const id = String(req.params.id ?? '');
      const sessionId = getSessionIdFromRequest(req) ?? '';
      if (!deps.repo.lockBrief) {
        throw new AppError(501, 'LOCK_UNAVAILABLE', 'Baseline locking is not enabled.');
      }
      const updated = await deps.repo.lockBrief(id, sessionId);
      res.status(200).json(updated);
    },

    scopeCheckById: async (req: Request, res: Response): Promise<void> => {
      const id = String(req.params.id ?? '');
      const sessionId = getSessionIdFromRequest(req) ?? '';
      const record = await deps.repo.getBriefWithOwner(id);
      if (!record) {
        throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief '${id}' not found.`);
      }
      assertSessionOwner(req, record.sessionId);
      const { newMessage } = scopeCheckBodySchema.parse(req.body);
      const result = evaluateScopeDiff(record.detail, newMessage);
      if (deps.repo.recordScopeCheck) {
        await deps.repo.recordScopeCheck(id, sessionId, result);
      }
      res.status(200).json(result);
    },

    getScopeChecksById: async (req: Request, res: Response): Promise<void> => {
      const id = String(req.params.id ?? '');
      const record = await deps.repo.getBriefWithOwner(id);
      if (!record) {
        throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief '${id}' not found.`);
      }
      assertSessionOwner(req, record.sessionId);
      res.status(200).json({ scopeChecks: record.detail.scopeChecks ?? [] });
    },

    followUpsById: async (req: Request, res: Response): Promise<void> => {
      const id = String(req.params.id ?? '');
      const sessionId = getSessionIdFromRequest(req) ?? '';
      const record = await deps.repo.getBriefWithOwner(id);
      if (!record) {
        throw new AppError(404, 'BRIEF_NOT_FOUND', `Brief '${id}' not found.`);
      }
      assertSessionOwner(req, record.sessionId);
      if (record.detail.isLocked) {
        throw new AppError(409, 'BASELINE_LOCKED', 'Baseline is locked.');
      }
      const { itemId, answer } = followUpBodySchema.parse(req.body);
      const item = record.detail.items.find((i) => i.id === itemId);
      if (!item) {
        throw new AppError(404, 'ITEM_NOT_FOUND', 'Requirement item not found.');
      }

      const fresh: ClarifyingQuestion[] = [];
      const lower = answer.toLowerCase();
      if (/minimal|clean|modern|editorial|bold|warm/.test(lower)) {
        fresh.push({
          id: `qst_${crypto.randomBytes(4).toString('hex')}`,
          itemId: item.id,
          priority: 'MEDIUM',
          question: `For "${answer}", should we use existing brand colors/fonts or propose 1 homepage concept first?`,
          quotedContext: item.verbatimQuote ?? null,
          inputType: 'option_pills',
          options: [
            'Use existing brand palette & logo',
            'Propose 1 homepage concept first',
            'Follow 2 client reference URLs'
          ]
        });
      }

      if (fresh.length > 0) {
        const merged = [...fresh, ...record.detail.questions];
        await deps.repo.patchBrief(id, sessionId, { questions: merged });
        res.status(200).json({ questions: merged, addedCount: fresh.length, engine: 'rules' });
        return;
      }

      res.status(200).json({ questions: record.detail.questions, addedCount: 0, engine: 'rules' });
    }
  };
}
