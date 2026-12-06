import { Router } from 'express';
import { createSpeechController } from '../controllers/speech.controller.js';
import { memoryUpload } from '../middleware/upload.js';
import { type SpeechProvider } from '../services/sarvamSpeech.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createSpeechRouter(deps?: { speechProvider?: SpeechProvider }): Router {
  const router = Router();
  const controller = createSpeechController(deps?.speechProvider);

  router.post('/transcribe', memoryUpload.single('audio'), asyncHandler(controller.transcribe));

  return router;
}
