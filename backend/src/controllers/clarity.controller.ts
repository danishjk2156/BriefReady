import type { Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler.js';
import {
  claritySubmitSchema,
  normalizeClarityAnswers
} from '../schemas/clarity.schema.js';
import {
  defaultAdaptionClient,
  type StreamingTextRunner
} from '../services/adaptionClient.js';
import {
  fetchClarityLink,
  submitClarityLinkAnswers
} from '../services/clarityLink.service.js';
import { type ProjectRepository } from '../services/project.repository.js';

export function createClarityController(
  projectRepo: ProjectRepository,
  llmRunner: StreamingTextRunner = defaultAdaptionClient
) {
  return {
    getByToken: async (req: Request, res: Response): Promise<void> => {
      const token = String(req.params.token ?? '');
      const result = await fetchClarityLink(token, projectRepo);
      res.status(200).json(result);
    },

    submitByToken: async (req: Request, res: Response): Promise<void> => {
      const token = String(req.params.token ?? '');
      const parsed = claritySubmitSchema.parse(req.body);
      if (
        parsed.requireSignOff ||
        parsed.signerName !== undefined ||
        parsed.signerRole !== undefined ||
        parsed.acknowledged !== undefined
      ) {
        if (!parsed.signerName?.trim() || !parsed.signerRole?.trim() || parsed.acknowledged !== true) {
          throw new AppError(
            400,
            'SIGNER_ATTESTATION_REQUIRED',
            'Confirmed by Full Name, Role / Decision-Maker, and baseline acknowledgment checkbox are required.'
          );
        }
      }
      const normalized = normalizeClarityAnswers(parsed.answers);
      const result = await submitClarityLinkAnswers(token, normalized, projectRepo, llmRunner, {
        signerName: parsed.signerName?.trim() ?? null,
        signerRole: parsed.signerRole?.trim() ?? null,
        acknowledgedAt: parsed.acknowledged ? new Date().toISOString() : null,
        verifyCustomWithLlm: Boolean(parsed.requireSignOff),
        decision: parsed.decision
      });
      res.status(200).json(result);
    }
  };
}
