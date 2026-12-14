import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/env.js';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details: unknown;

  constructor(statusCode: number, code: string, message: string, details: unknown = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details
      }
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed.',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message
        }))
      }
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const codeMap: Record<string, string> = {
      LIMIT_FILE_SIZE: 'FILE_TOO_LARGE',
      LIMIT_FILE_COUNT: 'TOO_MANY_FILES',
      LIMIT_UNEXPECTED_FILE: 'UNEXPECTED_FILE_FIELD'
    };
    const messageMap: Record<string, string> = {
      LIMIT_FILE_SIZE: `Uploaded file exceeds the ${env.MAX_UPLOAD_FILE_MB}MB per-file limit.`,
      LIMIT_FILE_COUNT: `Cannot upload more than ${env.MAX_UPLOAD_FILES} files per request.`,
      LIMIT_UNEXPECTED_FILE: 'Unexpected file field in upload request.'
    };
    res.status(400).json({
      error: {
        code: codeMap[err.code] ?? 'FILE_UPLOAD_ERROR',
        message: messageMap[err.code] ?? err.message,
        details: null
      }
    });
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
        details: null
      }
    });
    return;
  }

  console.error('[ErrorHandler] 500:', err);

  const rawErrorMessage =
    err instanceof Error
      ? err.message.trim() ||
        (Array.isArray((err as { errors?: unknown[] }).errors) &&
        (err as { errors?: unknown[] }).errors!.length > 0
          ? String((err as { errors?: unknown[] }).errors![0])
          : err.name)
      : 'Unknown internal error.';

  const message =
    env.NODE_ENV === 'production'
      ? 'An unexpected internal error occurred.'
      : rawErrorMessage || 'Unknown internal error.';

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message,
      details: null
    }
  });
}
