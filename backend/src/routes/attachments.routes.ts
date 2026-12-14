import { Router } from 'express';
import { createAttachmentsController } from '../controllers/attachments.controller.js';
import { requireSessionOrAuth } from '../middleware/auth.middleware.js';
import { createAiRouteRateLimiter } from '../middleware/securityGuard.js';
import { memoryUpload } from '../middleware/upload.js';
import { type AttachmentParsers } from '../services/attachment.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createAttachmentsRouter(deps?: { parsers?: AttachmentParsers }): Router {
  const router = Router();
  const controller = createAttachmentsController(deps?.parsers);
  const aiLimiter = createAiRouteRateLimiter();

  router.post(
    '/extract',
    requireSessionOrAuth,
    aiLimiter,
    memoryUpload.any(),
    asyncHandler(controller.extract)
  );

  return router;
}
