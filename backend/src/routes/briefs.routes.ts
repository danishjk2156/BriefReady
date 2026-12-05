import { Router, type RequestHandler } from 'express';
import { createBriefsController } from '../controllers/briefs.controller.js';
import { createAuditRateLimiter } from '../middleware/rateLimiter.js';
import { type StreamingTextRunner } from '../services/adaptionClient.js';
import { type BriefRepository } from '../services/brief.repository.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createBriefsRouter(deps: {
  repo: BriefRepository;
  streamingRunner: StreamingTextRunner;
  auditRateLimiter?: RequestHandler;
}): Router {
  const router = Router();
  const controller = createBriefsController({
    repo: deps.repo,
    streamingRunner: deps.streamingRunner
  });
  const auditLimiter = deps.auditRateLimiter ?? createAuditRateLimiter();

  router.post('/audit/stream', auditLimiter, asyncHandler(controller.auditStream));
  router.get('/:id', asyncHandler(controller.getById));
  router.patch('/:id', asyncHandler(controller.patchById));
  router.delete('/:id', asyncHandler(controller.deleteById));
  router.post('/:id/clarity-link', asyncHandler(controller.createClarityLink));

  return router;
}
