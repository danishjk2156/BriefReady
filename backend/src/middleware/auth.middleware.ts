import type { NextFunction, Request, Response } from 'express';
import { defaultUserRepository, type UserRepository } from '../services/auth.service.js';
import type { ProjectRepository } from '../services/project.repository.js';
import type { ProjectRole } from '../types/express.js';
import { AppError } from './errorHandler.js';
import { getAuthTokenPayloadFromRequest, getSessionIdFromRequest } from './session.js';

export type ProjectPermission =
  | 'project:read'
  | 'brief:edit'
  | 'clarity:manage'
  | 'project:lock'
  | 'collaborators:manage'
  | 'project:delete';

const ROLE_PERMISSIONS: Record<ProjectRole, ReadonlySet<ProjectPermission>> = {
  owner: new Set([
    'project:read',
    'brief:edit',
    'clarity:manage',
    'project:lock',
    'collaborators:manage',
    'project:delete'
  ]),
  guest_owner: new Set([
    'project:read',
    'brief:edit',
    'clarity:manage',
    'project:lock',
    'collaborators:manage',
    'project:delete'
  ]),
  editor: new Set(['project:read', 'brief:edit', 'clarity:manage']),
  viewer: new Set(['project:read'])
};

export function attachIdentity(userRepo: UserRepository = defaultUserRepository) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    req.guestSessionId = getSessionIdFromRequest(req);
    req.authUser = null;

    try {
      const payload = getAuthTokenPayloadFromRequest(req);
      if (!payload) {
        next();
        return;
      }

      const user = await userRepo.findById(payload.uid);
      if (!user || (user.tokenVersion ?? 1) !== payload.tv) {
        next();
        return;
      }

      if (payload.sid && userRepo.findAuthSessionById) {
        const authSession = await userRepo.findAuthSessionById(payload.sid);
        if (
          !authSession ||
          authSession.userId !== user.id ||
          authSession.revokedAt !== null ||
          new Date(authSession.expiresAt).getTime() <= Date.now()
        ) {
          next();
          return;
        }
      }

      req.authUser = {
        id: user.id,
        email: user.email,
        name: user.name,
        sessionId: payload.sid,
        tokenVersion: user.tokenVersion ?? 1
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.authUser) {
    throw new AppError(401, 'AUTH_REQUIRED', 'Please sign in to continue.');
  }
  next();
}

export function requireSessionOrAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.authUser && !(req.guestSessionId ?? getSessionIdFromRequest(req))) {
    throw new AppError(401, 'SESSION_REQUIRED', 'A valid workspace session or account is required.');
  }
  next();
}

export function requireProjectPermission(permission: ProjectPermission, projectRepo: ProjectRepository) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const projectId = String(req.params.projectId ?? '');
      const record = await projectRepo.getProject(projectId);
      if (!record) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' was not found.`);
      }

      let role: ProjectRole;
      if (record.userId) {
        if (!req.authUser) {
          throw new AppError(401, 'AUTH_REQUIRED', 'Please sign in to access this shared workspace.');
        }
        if (req.authUser.id === record.userId) {
          role = 'owner';
        } else if (record.collaboratorRoles?.[req.authUser.id]) {
          role = record.collaboratorRoles[req.authUser.id]!;
        } else if (record.collaboratorUserIds?.includes(req.authUser.id)) {
          role = 'editor';
        } else {
          throw new AppError(
            403,
            'FORBIDDEN_COLLABORATOR',
            'You do not have collaborator access to this workspace.'
          );
        }
      } else {
        const sessionId = req.guestSessionId ?? getSessionIdFromRequest(req);
        if (!sessionId || sessionId !== record.sessionId) {
          throw new AppError(403, 'FORBIDDEN_SESSION', 'Session cookie does not own this brief.');
        }
        role = 'guest_owner';
      }

      if (!ROLE_PERMISSIONS[role].has(permission)) {
        throw new AppError(
          403,
          'FORBIDDEN_ROLE',
          `Your role (${role}) does not have permission to perform '${permission}'.`
        );
      }

      req.projectAccess = { record, role };
      next();
    } catch (err) {
      next(err);
    }
  };
}
