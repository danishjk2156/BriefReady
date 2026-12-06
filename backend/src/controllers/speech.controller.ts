import type { Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler.js';
import { speechTranscribeBodySchema } from '../schemas/speech.schema.js';
import {
  defaultSarvamSpeechClient,
  type SpeechProvider
} from '../services/sarvamSpeech.service.js';

export function createSpeechController(speechProvider: SpeechProvider = defaultSarvamSpeechClient) {
  return {
    transcribe: async (req: Request, res: Response): Promise<void> => {
      if (!req.file) {
        throw new AppError(
          400,
          'AUDIO_FILE_REQUIRED',
          'An audio file field named "audio" is required.'
        );
      }

      const body = speechTranscribeBodySchema.parse(req.body ?? {});
      const result = await speechProvider.transcribe({
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
        originalName: req.file.originalname,
        languageCode: body.languageCode
      });

      res.status(200).json(result);
    }
  };
}
