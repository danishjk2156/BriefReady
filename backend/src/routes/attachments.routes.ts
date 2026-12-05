import { Router } from 'express';
import { createAttachmentsController } from '../controllers/attachments.controller.js';
import { memoryUpload } from '../middleware/upload.js';
import { type AttachmentParsers } from '../services/attachment.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createAttachmentsRouter(deps?: { parsers?: AttachmentParsers }): Router {
  const router = Router();
  const controller = createAttachmentsController(deps?.parsers);

  router.post('/extract', memoryUpload.any(), asyncHandler(controller.extract));

  return router;
}
