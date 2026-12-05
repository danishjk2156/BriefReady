import multer from 'multer';
import { env } from '../config/env.js';

export function createMemoryUpload(options?: {
  maxFileSizeMb?: number;
  maxFiles?: number;
}) {
  const maxMb = options?.maxFileSizeMb ?? env.MAX_UPLOAD_FILE_MB;
  const maxFiles = options?.maxFiles ?? env.MAX_UPLOAD_FILES;

  return multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxMb * 1024 * 1024,
      files: maxFiles
    }
  });
}

export const memoryUpload = createMemoryUpload();
