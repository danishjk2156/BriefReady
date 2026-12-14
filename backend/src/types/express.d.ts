import type { ProjectRecord } from '../services/project.repository.js';

export type ProjectRole = 'owner' | 'editor' | 'viewer' | 'guest_owner';

export interface RequestAuthUser {
  id: string;
  email: string;
  name: string;
  sessionId: string;
  tokenVersion: number;
}

export interface RequestProjectAccess {
  record: ProjectRecord;
  role: ProjectRole;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: RequestAuthUser | null;
      guestSessionId?: string | null;
      projectAccess?: RequestProjectAccess;
    }
  }
}
