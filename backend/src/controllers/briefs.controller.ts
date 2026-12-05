import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler.js';
import {
  assertSessionOwner,
  getOrCreateSessionId,
  getSessionIdFromRequest
} from '../middleware/session.js';
import { auditRequestSchema, patchBriefSchema } from '../schemas/audit.schema.js';
import { type StreamingTextRunner } from '../services/adaptionClient.js';
import { runStreamingAuditPipeline } from '../services/auditStream.service.js';
import { type BriefRepository } from '../services/brief.repository.js';
import { generateThreeLanguageClarityLink } from '../services/clarityLink.service.js';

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
      const result = await generateThreeLanguageClarityLink(
        id,
        sessionId,
        deps.repo,
        deps.streamingRunner
      );
      res.status(201).json(result);
    }
  };
}
