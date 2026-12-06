import type { Request, Response } from 'express';
import {
  claritySubmitSchema,
  normalizeClarityAnswers
} from '../schemas/clarity.schema.js';
import {
  defaultAdaptionClient,
  type StreamingTextRunner
} from '../services/adaptionClient.js';
import { type BriefRepository } from '../services/brief.repository.js';
import {
  fetchClarityLink,
  submitClarityLinkAnswers
} from '../services/clarityLink.service.js';

export function createClarityController(
  repo: BriefRepository,
  llmRunner: StreamingTextRunner = defaultAdaptionClient
) {
  return {
    getByToken: async (req: Request, res: Response): Promise<void> => {
      const token = String(req.params.token ?? '');
      const result = await fetchClarityLink(token, repo);
      res.status(200).json(result);
    },

    submitByToken: async (req: Request, res: Response): Promise<void> => {
      const token = String(req.params.token ?? '');
      const { answers } = claritySubmitSchema.parse(req.body);
      const normalized = normalizeClarityAnswers(answers);
      const result = await submitClarityLinkAnswers(token, normalized, repo, llmRunner);
      res.status(200).json(result);
    }
  };
}
