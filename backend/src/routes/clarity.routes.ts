import { Router, type RequestHandler } from 'express';
import { createClarityController } from '../controllers/clarity.controller.js';
import { createClaritySubmitRateLimiter } from '../middleware/rateLimiter.js';
import { type StreamingTextRunner } from '../services/adaptionClient.js';
import { type BriefRepository } from '../services/brief.repository.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createClarityRouter(deps: {
  repo: BriefRepository;
  llmRunner?: StreamingTextRunner;
  submitRateLimiter?: RequestHandler;
}): Router {
  const router = Router();
  const controller = createClarityController(deps.repo, deps.llmRunner);
  const submitLimiter = deps.submitRateLimiter ?? createClaritySubmitRateLimiter();

  router.get('/:token', asyncHandler(controller.getByToken));
  router.post('/:token/submit', submitLimiter, asyncHandler(controller.submitByToken));

  return router;
}
