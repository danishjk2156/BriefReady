import { Router, type RequestHandler } from 'express';
import { createClarityController } from '../controllers/clarity.controller.js';
import { createIdempotencyMiddleware } from '../middleware/idempotency.js';
import { createClaritySubmitRateLimiter } from '../middleware/rateLimiter.js';
import { createTurnstileGuard } from '../middleware/securityGuard.js';
import { type StreamingTextRunner } from '../services/adaptionClient.js';
import { type ProjectRepository } from '../services/project.repository.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createClarityRouter(deps: {
  projectRepo: ProjectRepository;
  llmRunner?: StreamingTextRunner;
  submitRateLimiter?: RequestHandler;
}): Router {
  const router = Router();
  const controller = createClarityController(deps.projectRepo, deps.llmRunner);
  const submitLimiter = deps.submitRateLimiter ?? createClaritySubmitRateLimiter();
  const idempotencyGuard = createIdempotencyMiddleware();
  const turnstileGuard = createTurnstileGuard();

  router.get('/:token', asyncHandler(controller.getByToken));
  router.post(
    '/:token/submit',
    submitLimiter,
    turnstileGuard,
    idempotencyGuard,
    asyncHandler(controller.submitByToken)
  );

  return router;
}
