import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type RequestHandler } from 'express';
import { env } from './config/env.js';
import { attachIdentity } from './middleware/auth.middleware.js';
import { AppError, errorHandler } from './middleware/errorHandler.js';
import { createAttachmentsRouter } from './routes/attachments.routes.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createClarityRouter } from './routes/clarity.routes.js';
import { createProjectsRouter } from './routes/projects.routes.js';
import { createSpeechRouter } from './routes/speech.routes.js';
import {
  defaultAdaptionClient,
  type StreamingTextRunner
} from './services/adaptionClient.js';
import { type AttachmentParsers } from './services/attachment.service.js';
import { type UserRepository } from './services/auth.service.js';
import {
  defaultProjectRepository,
  type ProjectRepository
} from './services/project.repository.js';
import { type SpeechProvider } from './services/sarvamSpeech.service.js';

export interface AppDependencies {
  projectRepo?: ProjectRepository;
  userRepo?: UserRepository;
  streamingRunner?: StreamingTextRunner;
  claritySubmitRateLimiter?: RequestHandler;
  speechProvider?: SpeechProvider;
  attachmentParsers?: AttachmentParsers;
}

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 1);
  app.set(
    'trust proxy',
    Number.isFinite(trustProxyHops) && trustProxyHops >= 0 ? trustProxyHops : 1
  );
  const projectRepo = deps.projectRepo ?? defaultProjectRepository;
  const streamingRunner = deps.streamingRunner ?? defaultAdaptionClient;

  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (
          allowedOrigins.includes(origin) ||
          /^https:\/\/briefready(?:-[a-z0-9-]+)*\.vercel\.app$/i.test(origin)
        ) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-BriefReady-Session',
        'X-BriefReady-Auth',
        'Idempotency-Key',
        'If-None-Match'
      ],
      exposedHeaders: ['X-BriefReady-Session', 'X-BriefReady-Auth', 'Content-Disposition', 'ETag']
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(attachIdentity(deps.userRepo));

  const healthHandler = (_req: express.Request, res: express.Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'briefready-backend',
      phase: 7
    });
  };
  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  app.use('/api/auth', createAuthRouter({ projectRepo, userRepo: deps.userRepo }));
  app.use('/api/speech', createSpeechRouter({ speechProvider: deps.speechProvider }));
  app.use(
    '/api/attachments',
    createAttachmentsRouter({ parsers: deps.attachmentParsers })
  );
  app.use(
    '/api/projects',
    createProjectsRouter({
      projectRepo,
      userRepo: deps.userRepo,
      streamingRunner
    })
  );
  app.use(
    '/api/clarity',
    createClarityRouter({
      projectRepo,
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
