import { Router, type RequestHandler } from 'express';
import { createProjectsController } from '../controllers/projects.controller.js';
import {
  createAiRouteRateLimiter,
  createTurnstileGuard,
  enforceTextCharCap,
  MAX_RAW_PASTE_CHARS
} from '../middleware/securityGuard.js';
import { type StreamingTextRunner } from '../services/adaptionClient.js';
import { type ProjectRepository } from '../services/project.repository.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createProjectsRouter(deps: {
  projectRepo: ProjectRepository;
  streamingRunner: StreamingTextRunner;
  aiRateLimiter?: RequestHandler;
}): Router {
  const router = Router();
  const controller = createProjectsController({
    projectRepo: deps.projectRepo,
    streamingRunner: deps.streamingRunner
  });
  const aiLimiter = deps.aiRateLimiter ?? createAiRouteRateLimiter();
  const turnstileGuard = createTurnstileGuard();
  const messageCap = enforceTextCharCap('content', MAX_RAW_PASTE_CHARS, 'Chat message');

  router.get('/', asyncHandler(controller.listProjects));
  router.post('/', asyncHandler(controller.createProject));
  router.get('/:projectId', asyncHandler(controller.getProject));
  router.patch('/:projectId', asyncHandler(controller.patchProject));
  router.delete('/:projectId', asyncHandler(controller.deleteProject));
  router.post('/:projectId/chats', asyncHandler(controller.createChat));
  router.get('/:projectId/chats/:chatId/messages', asyncHandler(controller.listChatMessages));
  router.post(
    '/:projectId/chats/:chatId/message',
    aiLimiter,
    turnstileGuard,
    messageCap,
    asyncHandler(controller.sendChatMessage)
  );
  router.post('/:projectId/lock', asyncHandler(controller.lockProject));
  router.post('/:projectId/clarity/publish', aiLimiter, asyncHandler(controller.publishClarityLink));
  router.get('/:projectId/export/docx', asyncHandler(controller.exportDocx));

  return router;
}
