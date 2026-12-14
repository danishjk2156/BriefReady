import { Router, type RequestHandler } from 'express';
import { createProjectsController } from '../controllers/projects.controller.js';
import { requireAuth, requireProjectPermission } from '../middleware/auth.middleware.js';
import { createIdempotencyMiddleware } from '../middleware/idempotency.js';
import {
  createAiRouteRateLimiter,
  createTurnstileGuard,
  enforceTextCharCap,
  MAX_RAW_PASTE_CHARS
} from '../middleware/securityGuard.js';
import { type StreamingTextRunner } from '../services/adaptionClient.js';
import { type UserRepository } from '../services/auth.service.js';
import { type ProjectRepository } from '../services/project.repository.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createProjectsRouter(deps: {
  projectRepo: ProjectRepository;
  userRepo?: UserRepository;
  streamingRunner: StreamingTextRunner;
  aiRateLimiter?: RequestHandler;
}): Router {
  const router = Router();
  const controller = createProjectsController({
    projectRepo: deps.projectRepo,
    userRepo: deps.userRepo,
    streamingRunner: deps.streamingRunner
  });
  const aiLimiter = deps.aiRateLimiter ?? createAiRouteRateLimiter();
  const idempotencyGuard = createIdempotencyMiddleware();
  const turnstileGuard = createTurnstileGuard();
  const messageCap = enforceTextCharCap('content', MAX_RAW_PASTE_CHARS, 'Chat message');

  const canRead = requireProjectPermission('project:read', deps.projectRepo);
  const canEdit = requireProjectPermission('brief:edit', deps.projectRepo);
  const canManageClarity = requireProjectPermission('clarity:manage', deps.projectRepo);
  const canLock = requireProjectPermission('project:lock', deps.projectRepo);
  const canManageCollabs = requireProjectPermission('collaborators:manage', deps.projectRepo);
  const canDelete = requireProjectPermission('project:delete', deps.projectRepo);

  router.get('/', asyncHandler(controller.listProjects));
  router.post('/', asyncHandler(controller.createProject));
  router.post('/join/:token', requireAuth, asyncHandler(controller.joinByInviteToken));
  router.get('/:projectId', canRead, asyncHandler(controller.getProject));
  router.patch('/:projectId', canEdit, asyncHandler(controller.patchProject));
  router.delete('/:projectId', canDelete, asyncHandler(controller.deleteProject));
  router.post('/:projectId/chats', canEdit, asyncHandler(controller.createChat));
  router.get('/:projectId/chats/:chatId/messages', canRead, asyncHandler(controller.listChatMessages));
  router.post(
    '/:projectId/chats/:chatId/message',
    canEdit,
    aiLimiter,
    turnstileGuard,
    idempotencyGuard,
    messageCap,
    asyncHandler(controller.sendChatMessage)
  );
  router.post('/:projectId/lock', canLock, asyncHandler(controller.lockProject));
  router.get('/:projectId/clarity/links', canRead, asyncHandler(controller.listClarityLinks));
  router.post('/:projectId/clarity/:linkId/revoke', canManageClarity, asyncHandler(controller.revokeClarityLink));
  router.post(
    '/:projectId/clarity/publish',
    canManageClarity,
    aiLimiter,
    idempotencyGuard,
    asyncHandler(controller.publishClarityLink)
  );
  router.post(
    '/:projectId/change-orders/publish',
    canManageClarity,
    idempotencyGuard,
    asyncHandler(controller.publishChangeOrder)
  );
  router.get('/:projectId/versions', canRead, asyncHandler(controller.listVersions));
  router.get('/:projectId/versions/compare', canRead, asyncHandler(controller.compareVersions));
  router.post('/:projectId/versions/:version/rollback', canEdit, asyncHandler(controller.rollbackVersion));
  router.post('/:projectId/versions/:version/restore', canEdit, asyncHandler(controller.rollbackVersion));
  router.get('/:projectId/sync-cursor', canRead, asyncHandler(controller.getSyncCursor));
  router.get('/:projectId/events', canRead, asyncHandler(controller.streamEvents));
  router.get('/:projectId/collaborators', canRead, asyncHandler(controller.listCollaborators));
  router.delete('/:projectId/collaborators/:userId', canManageCollabs, asyncHandler(controller.removeCollaborator));
  router.post('/:projectId/collaborators/invite', canManageCollabs, asyncHandler(controller.createCollaboratorInvite));
  router.get('/:projectId/export/docx', canRead, asyncHandler(controller.exportDocx));

  return router;
}
