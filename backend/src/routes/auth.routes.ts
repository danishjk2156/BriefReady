import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { createAuthRateLimiter } from '../middleware/rateLimiter.js';
import {
  createAuthController,
  type UserRepository
} from '../services/auth.service.js';
import { type ProjectRepository } from '../services/project.repository.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createAuthRouter(deps?: {
  userRepo?: UserRepository;
  projectRepo?: ProjectRepository;
}): Router {
  const router = Router();
  const controller = createAuthController(deps);
  const authLimiter = createAuthRateLimiter();

  router.post('/register', authLimiter, asyncHandler(controller.register));
  router.post('/login', authLimiter, asyncHandler(controller.login));
  router.post('/logout', asyncHandler(controller.logout));
  router.post('/logout-all', requireAuth, asyncHandler(controller.logoutAll));
  router.post('/change-password', authLimiter, requireAuth, asyncHandler(controller.changePassword));
  router.get('/sessions', requireAuth, asyncHandler(controller.listSessions));
  router.get('/me', asyncHandler(controller.me));

  return router;
}
