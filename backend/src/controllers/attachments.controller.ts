import type { Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler.js';
import {
  extractAttachments,
  type AttachmentParsers
} from '../services/attachment.service.js';

export function createAttachmentsController(parsers: AttachmentParsers = {}) {
  return {
    extract: async (req: Request, res: Response): Promise<void> => {
      const uploadedFiles: Express.Multer.File[] = Array.isArray(req.files)
        ? req.files
        : req.file
          ? [req.file]
          : [];

      if (uploadedFiles.length === 0) {
        throw new AppError(
          400,
          'ATTACHMENT_REQUIRED',
          'Upload one or more files (max 3 files, 5MB each).'
        );
      }

      const contextText =
        req.body && typeof (req.body as Record<string, unknown>).context === 'string'
          ? ((req.body as Record<string, unknown>).context as string)
          : undefined;

      const result = await extractAttachments(
        uploadedFiles.map((f) => ({
          buffer: f.buffer,
          mimeType: f.mimetype,
          originalName: f.originalname
        })),
        parsers,
        { contextText }
      );

      res.status(200).json(result);
    }
  };
}
