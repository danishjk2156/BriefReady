import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type RequestHandler } from 'express';
import { env } from './config/env.js';
import { AppError, errorHandler } from './middleware/errorHandler.js';
import { createAttachmentsRouter } from './routes/attachments.routes.js';
import { createBriefsRouter } from './routes/briefs.routes.js';
import { createClarityRouter } from './routes/clarity.routes.js';
import { createSpeechRouter } from './routes/speech.routes.js';
import {
  defaultAdaptionClient,
  type StreamingTextRunner
} from './services/adaptionClient.js';
import { type AttachmentParsers } from './services/attachment.service.js';
import {
  defaultBriefRepository,
  type BriefRepository
} from './services/brief.repository.js';
import { type SpeechProvider } from './services/sarvamSpeech.service.js';

export interface AppDependencies {
  repo?: BriefRepository;
  streamingRunner?: StreamingTextRunner;
  auditRateLimiter?: RequestHandler;
  claritySubmitRateLimiter?: RequestHandler;
  speechProvider?: SpeechProvider;
  attachmentParsers?: AttachmentParsers;
}

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();
  const repo = deps.repo ?? defaultBriefRepository;
  const streamingRunner = deps.streamingRunner ?? defaultAdaptionClient;

  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
      credentials: true
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'briefready-backend',
      phase: 4
    });
  });

  app.use('/api/speech', createSpeechRouter({ speechProvider: deps.speechProvider }));
  app.use(
    '/api/attachments',
    createAttachmentsRouter({ parsers: deps.attachmentParsers })
  );
  app.use(
    '/api/briefs',
    createBriefsRouter({
      repo,
      streamingRunner,
      auditRateLimiter: deps.auditRateLimiter
    })
  );
  app.use(
    '/api/clarity',
    createClarityRouter({
      repo,
      llmRunner: streamingRunner,
      submitRateLimiter: deps.claritySubmitRateLimiter
    })
  );

  app.use((_req, _res, next) => {
    next(new AppError(404, 'ROUTE_NOT_FOUND', 'Requested API endpoint does not exist.'));
  });

  app.use(errorHandler);

  return app;
}
