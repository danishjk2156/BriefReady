import { Router } from 'express';
import { createSpeechController } from '../controllers/speech.controller.js';
import { requireSessionOrAuth } from '../middleware/auth.middleware.js';
import { createAiRouteRateLimiter } from '../middleware/securityGuard.js';
import { memoryUpload } from '../middleware/upload.js';
import { type SpeechProvider } from '../services/sarvamSpeech.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createSpeechRouter(deps?: { speechProvider?: SpeechProvider }): Router {
  const router = Router();
  const controller = createSpeechController(deps?.speechProvider);
  const aiLimiter = createAiRouteRateLimiter();

  router.post(
    '/transcribe',
    requireSessionOrAuth,
    aiLimiter,
    memoryUpload.single('audio'),
    asyncHandler(controller.transcribe)
  );

  return router;
}
