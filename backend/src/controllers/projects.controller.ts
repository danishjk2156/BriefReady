import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  assertSessionOwner,
  getAuthUserIdFromRequest,
  getOrCreateSessionId,
  getSessionIdFromRequest
} from '../middleware/session.js';
import {
  createChatBodySchema,
  createProjectBodySchema,
  patchProjectBodySchema,
  publishChangeOrderBodySchema,
  publishProjectClarityBodySchema,
  sendProjectMessageBodySchema
} from '../schemas/project.schema.js';
import { type StreamingTextRunner } from '../services/adaptionClient.js';
import { defaultUserRepository, type UserRepository } from '../services/auth.service.js';
import { prepareClarityQuestionList } from '../services/clarityLink.service.js';
import { translateQuestionsToThreeLanguages } from '../services/clarityTranslation.service.js';
import { processWorkspaceChatMessage } from '../services/continuousChat.service.js';
import { buildProjectBriefDocxBuffer } from '../services/docxExport.service.js';
import { type ProjectRepository } from '../services/project.repository.js';
import { projectSseHub } from '../services/sseHub.service.js';
import { computeBriefVersionDiff } from '../services/versionHistory.service.js';

const lockBodySchema = z
  .object({
    waiveCritical: z.boolean().optional(),
    waiverReason: z.string().trim().max(500).optional()
  })
  .optional();

export interface ProjectsControllerDeps {
  projectRepo: ProjectRepository;
  userRepo?: UserRepository;
  streamingRunner: StreamingTextRunner;
}

function deriveChangeOrderTitle(rawTitle: string | undefined, scopeItems: string[]): string {
  const trimmed = (rawTitle ?? '').trim();
  if (trimmed && !/^(extra|change order|untitled|addition)$/i.test(trimmed)) {
    return trimmed.slice(0, 80);
  }
  const source = (scopeItems[0] ?? '').trim();
  if (!source) return 'Scope Change Order';
  const normalized = source
    .replace(/\s*,\s*/g, ', ')
    .replace(/\breact\b/gi, 'React')
    .replace(/\bnext\.?js\b/gi, 'Next.js')
    .replace(/\bnode(?:\.?js)?\b/gi, 'Node')
    .replace(/\bexpress\b/gi, 'Express')
    .replace(/\btypescript\b/gi, 'TypeScript')
    .replace(/\bpostgres(?:ql)?\b/gi, 'PostgreSQL')
    .replace(/\bmongodb\b/gi, 'MongoDB')
    .replace(/\baws\b/gi, 'AWS')
    .replace(/\bsso\b/gi, 'SSO')
    .replace(/\bseo\b/gi, 'SEO')
    .replace(/\bcms\b/gi, 'CMS')
    .replace(/\bios\b/gi, 'iOS');
  const techMatch = normalized.match(
    /^(?:please\s+|just\s+|we\s+want\s+to\s+|must\s+)?(?:use|switch\s+to|migrate\s+to|build\s+(?:it\s+)?(?:with|in|on))\s+(.+)$/i
  );
  if (techMatch?.[1]) {
    return `Tech Stack: ${techMatch[1].trim()}`.slice(0, 60);
  }
  const stripped = normalized
    .replace(/^(?:please\s+|just\s+|can\s+you\s+|could\s+you\s+|we\s+(?:also\s+)?(?:need|want)\s+(?:to\s+)?)/i, '')
    .trim();
  const titled = stripped ? stripped.charAt(0).toUpperCase() + stripped.slice(1) : 'Scope Change Order';
  return titled.slice(0, 60);
}

export function createProjectsController(deps: ProjectsControllerDeps) {
  const getOwner = (req: Request, sessionId?: string) => ({
    sessionId: sessionId ?? getSessionIdFromRequest(req) ?? '',
    userId: getAuthUserIdFromRequest(req)
  });

  const resolveActor = async (req: Request): Promise<{ userId: string | null; name: string }> => {
    const userId = getAuthUserIdFromRequest(req);
    if (!userId) return { userId: null, name: 'Guest' };
    const uRepo = deps.userRepo ?? defaultUserRepository;
    const user = await uRepo.findById(userId).catch(() => null);
    if (!user) return { userId: null, name: 'Guest' };
    return { userId: user.id, name: user.name };
  };

  return {
    listProjects: async (req: Request, res: Response): Promise<void> => {
      const sessionId = getOrCreateSessionId(req, res);
      const owner = getOwner(req, sessionId);
      const projects = deps.projectRepo.listProjectsByOwner
        ? await deps.projectRepo.listProjectsByOwner(owner)
        : await deps.projectRepo.listProjectsBySession(sessionId);
      res.status(200).json({ projects });
    },

    createProject: async (req: Request, res: Response): Promise<void> => {
      const sessionId = getOrCreateSessionId(req, res);
      const rawUserId = getAuthUserIdFromRequest(req);
      const existingUser = rawUserId
        ? await (deps.userRepo ?? defaultUserRepository).findById(rawUserId).catch(() => null)
        : null;
      const userId = existingUser ? existingUser.id : null;
      const body = createProjectBodySchema.parse(req.body ?? {});
      const project = await deps.projectRepo.createProject({
        sessionId,
        userId,
        title: body.title,
        outputLanguage: body.outputLanguage,
        initialChatTitle: body.initialChatTitle
      });
      res.status(201).json(project);
    },

    getProject: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const access = req.projectAccess;
      const record = access?.record ?? (await deps.projectRepo.getProjectWithOwner(projectId));
      if (!record) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      }
      if (!access) {
        assertSessionOwner(req, record.sessionId, record.userId, record.collaboratorUserIds);
      }
      const role = access?.role === 'guest_owner' ? 'owner' : (access?.role ?? 'owner');
      res.status(200).json({ ...record.project, currentUserRole: role });
    },

    patchProject: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const owner = getOwner(req);
      const actor = await resolveActor(req);
      const patch = patchProjectBodySchema.parse(req.body ?? {});
      const updated = await deps.projectRepo.patchProject(projectId, owner, patch);
      projectSseHub.emitProjectUpdated({
        event: 'brief_updated',
        projectId,
        version: updated.version,
        actorName: actor.name,
        source: 'manual_edit',
        updatedAt: updated.updatedAt
      });
      res.status(200).json(updated);
    },

    deleteProject: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const owner = getOwner(req);
      await deps.projectRepo.deleteProject(projectId, owner);
      res.status(204).send();
    },

    createChat: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const owner = getOwner(req);
      const actor = await resolveActor(req);
      const body = createChatBodySchema.parse(req.body ?? {});
      const chat = await deps.projectRepo.createChat(projectId, owner, body.title);
      projectSseHub.emitProjectUpdated({
        event: 'chat_created',
        projectId,
        chatId: chat.id,
        title: chat.title,
        actorName: actor.name,
        updatedAt: chat.updatedAt
      });
      res.status(201).json(chat);
    },

    listChatMessages: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const chatId = String(req.params.chatId ?? '');
      const owner = getOwner(req);
      const messages = await deps.projectRepo.listChatMessages(projectId, chatId, owner);
      res.status(200).json({ messages });
    },

    sendChatMessage: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const chatId = String(req.params.chatId ?? '');
      const sessionId = getOrCreateSessionId(req, res);
      const owner = getOwner(req, sessionId);

      const record = await deps.projectRepo.getProjectWithOwner(projectId);
      if (!record) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      }
      assertSessionOwner(req, record.sessionId, record.userId, record.collaboratorUserIds);

      const chat = record.project.chats.find((c) => c.id === chatId);
      if (!chat) {
        throw new AppError(404, 'CHAT_NOT_FOUND', `Chat '${chatId}' not found in project.`);
      }

      const body = sendProjectMessageBodySchema.parse(req.body ?? {});
      const recentMessages = await deps.projectRepo.listChatMessages(projectId, chatId, owner);

      const result = await processWorkspaceChatMessage({
        project: record.project,
        chat,
        recentMessages,
        content: body.content,
        sourceType: body.sourceType,
        outputLanguage: body.outputLanguage,
        tone: body.tone,
        applyChangeOrder: body.applyChangeOrder,
        llmRunner: deps.streamingRunner
      });

      const actor = await resolveActor(req);
      const saved = await deps.projectRepo.appendMessagesAndUpdateBrief(owner, {
        projectId,
        chatId,
        userMessage: {
          role: 'user',
          content: body.content,
          sourceType: body.sourceType,
          senderUserId: actor.userId,
          senderName: actor.name,
          artifactMeta: body.attachments?.length ? { attachments: body.attachments } : null
        },
        assistantMessage: {
          role: 'assistant',
          content: result.assistantContent,
          sourceType: body.sourceType,
          artifactMeta: {
            version: result.incrementVersion ? record.project.version + 1 : record.project.version,
            changedIds: result.changedIds,
            mode: result.mode,
            type: result.artifactType,
            questionIds: result.questionIds,
            intent: result.intent,
            ...(result.route ? { route: result.route } : {}),
            ...(typeof result.routeConfidence === 'number'
              ? { routeConfidence: result.routeConfidence }
              : {}),
            didUpdateBrief: result.didUpdateBrief,
            classification: result.classification,
            scopeCheck: result.scopeCheck,
            appliedChangeOrder: result.appliedChangeOrder,
            ...(result.urlReference ? { urlReference: result.urlReference } : {})
          }
        },
        nextTitle: result.nextTitle,
        nextRawMessage: result.nextRawMessage,
        nextOutputLanguage: result.nextOutputLanguage,
        nextBriefData: result.nextBriefData,
        incrementVersion: result.incrementVersion,
        newProvenance: result.newProvenance,
        baseVersion: record.project.version,
        expectedMode: result.mode,
        changedIds: result.changedIds
      });

      if (saved.userMessage) {
        projectSseHub.emitProjectUpdated({
          event: 'message_created',
          projectId,
          chatId,
          messageId: saved.userMessage.id,
          role: 'user',
          actorName: actor.name,
          updatedAt: saved.userMessage.createdAt
        });
      }
      if (saved.assistantMessage) {
        projectSseHub.emitProjectUpdated({
          event: 'message_created',
          projectId,
          chatId,
          messageId: saved.assistantMessage.id,
          role: 'assistant',
          actorName: 'BriefReady',
          updatedAt: saved.assistantMessage.createdAt
        });
      }
      if (result.didUpdateBrief) {
        projectSseHub.emitProjectUpdated({
          event: 'brief_updated',
          projectId,
          version: saved.project.version,
          actorName: actor.name,
          source: result.mode,
          updatedAt: saved.project.updatedAt
        });
      }

      res.status(200).json({
        userMessage: saved.userMessage,
        assistantMessage: saved.assistantMessage,
        project: saved.project,
        briefData: saved.project.briefData,
        version: saved.project.version,
        changedIds: result.changedIds,
        intent: result.intent,
        didUpdateBrief: result.didUpdateBrief
      });
    },

    lockProject: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const owner = getOwner(req);
      const actor = await resolveActor(req);
      const parsed = lockBodySchema.parse(req.body ?? {});
      const locked = await deps.projectRepo.lockProject(projectId, owner, {
        waiveCritical: parsed?.waiveCritical,
        waiverReason: parsed?.waiverReason
      });
      projectSseHub.emitProjectUpdated({
        event: 'brief_updated',
        projectId,
        version: locked.version,
        actorName: actor.name,
        source: 'lock',
        updatedAt: locked.updatedAt
      });
      res.status(200).json(locked);
    },

    publishClarityLink: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const owner = getOwner(req);
      const record = await deps.projectRepo.getProjectWithOwner(projectId);
      if (!record) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      }
      assertSessionOwner(req, record.sessionId, record.userId, record.collaboratorUserIds);
      if (record.project.status === 'locked') {
        throw new AppError(409, 'BASELINE_LOCKED', 'Cannot publish a Clarity Link on a locked project.');
      }

      const body = publishProjectClarityBodySchema.parse(req.body ?? {});
      if (body.questions) {
        await deps.projectRepo.patchProject(projectId, owner, { questions: body.questions });
      }

      const questions =
        body.questions && body.questions.length > 0
          ? body.questions
          : prepareClarityQuestionList(
              record.project.briefData.items,
              record.project.briefData.questions,
              record.project.briefData.collisions ?? []
            );

      const translations = await translateQuestionsToThreeLanguages(questions, deps.streamingRunner);
      const link = await deps.projectRepo.publishProjectClarityLink(
        projectId,
        owner,
        env.CLARITY_LINK_TTL_DAYS,
        {
          questions,
          translations,
          reviewedByFreelancer: true
        },
        {
          revokePreviousActive: body.revokePreviousActive,
          label: body.label
        }
      );

      const whatsAppInviteText = [
        `Hi! Here is a Clarity Link for "${record.project.title}" (${questions.length} open item${questions.length === 1 ? '' : 's'} — no login required, available in English, Tamil & Hindi):`,
        link.url,
        '',
        'Once you confirm these choices, I will lock our project baseline so we can start right away!'
      ].join('\n');

      res.status(201).json({ ...link, whatsAppInviteText });
    },

    listClarityLinks: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const owner = getOwner(req);
      const links = await deps.projectRepo.listClarityLinksByProject(projectId, owner);
      res.status(200).json({ links });
    },

    revokeClarityLink: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const linkId = String(req.params.linkId ?? '');
      const owner = getOwner(req);
      const link = await deps.projectRepo.revokeClarityLink(projectId, linkId, owner);
      res.status(200).json({ link });
    },

    exportDocx: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const record = await deps.projectRepo.getProjectWithOwner(projectId);
      if (!record) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      }
      assertSessionOwner(req, record.sessionId, record.userId, record.collaboratorUserIds);

      const buffer = await buildProjectBriefDocxBuffer(record.project);
      const slug =
        record.project.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, '') || 'BriefReady_Scope';
      const filename = `${slug}_v${record.project.version}.docx`;

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.status(200).send(buffer);
    },

    listVersions: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const owner = getOwner(req);
      if (!deps.projectRepo.listProjectVersions) {
        res.status(200).json({ versions: [] });
        return;
      }
      const versions = await deps.projectRepo.listProjectVersions(projectId, owner);
      res.status(200).json({ versions });
    },

    compareVersions: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const owner = getOwner(req);
      const parseVer = (raw: unknown): number => {
        const s = String(raw ?? '').replace(/^v/i, '');
        const n = Number.parseInt(s, 10);
        if (!Number.isFinite(n) || n < 1) {
          throw new AppError(400, 'INVALID_VERSION', `Invalid version parameter: '${String(raw)}'`);
        }
        return n;
      };
      const fromV = parseVer(req.query.from);
      const toV = parseVer(req.query.to);
      if (!deps.projectRepo.getProjectVersionSnapshot) {
        throw new AppError(501, 'NOT_IMPLEMENTED', 'Version history not supported.');
      }
      const [fromSnap, toSnap] = await Promise.all([
        deps.projectRepo.getProjectVersionSnapshot(projectId, fromV, owner),
        deps.projectRepo.getProjectVersionSnapshot(projectId, toV, owner)
      ]);
      res.status(200).json(computeBriefVersionDiff(fromSnap, toSnap));
    },

    rollbackVersion: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const owner = getOwner(req);
      const rawVer = String(req.params.version ?? '').replace(/^v/i, '');
      const version = Number.parseInt(rawVer, 10);
      if (!Number.isFinite(version) || version < 1) {
        throw new AppError(400, 'INVALID_VERSION', `Invalid version '${rawVer}'.`);
      }
      if (!deps.projectRepo.rollbackProjectVersion) {
        throw new AppError(501, 'NOT_IMPLEMENTED', 'Version rollback not supported.');
      }
      const project = await deps.projectRepo.rollbackProjectVersion(projectId, version, owner);
      res.status(200).json(project);
    },

    publishChangeOrder: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const owner = getOwner(req);
      const record = await deps.projectRepo.getProjectWithOwner(projectId);
      if (!record) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      }
      assertSessionOwner(req, record.sessionId, record.userId, record.collaboratorUserIds);
      const body = publishChangeOrderBodySchema.parse(req.body ?? {});
      const resolvedTitle = deriveChangeOrderTitle(body.title, body.scopeItems);
      if (!deps.projectRepo.publishProjectChangeOrderLink) {
        throw new AppError(501, 'NOT_IMPLEMENTED', 'Change-Order links not supported.');
      }
      const link = await deps.projectRepo.publishProjectChangeOrderLink(
        projectId,
        owner,
        env.CLARITY_LINK_TTL_DAYS,
        {
          title: resolvedTitle,
          scopeItems: body.scopeItems,
          costDelta: body.costDelta,
          timelineDelta: body.timelineDelta,
          scopeCheckId: body.scopeCheckId ?? null,
          translations: {
            en: {
              title: resolvedTitle,
              scopeItems: body.scopeItems,
              costDelta: body.costDelta,
              timelineDelta: body.timelineDelta
            },
            ta: {
              title: resolvedTitle,
              scopeItems: body.scopeItems,
              costDelta: body.costDelta,
              timelineDelta: body.timelineDelta
            },
            hi: {
              title: resolvedTitle,
              scopeItems: body.scopeItems,
              costDelta: body.costDelta,
              timelineDelta: body.timelineDelta
            }
          }
        }
      );
      const whatsAppInviteText = [
        `Hi! Please review and sign off Change Order "${resolvedTitle}" (${body.costDelta} · ${body.timelineDelta}):`,
        link.url
      ].join('\n');
      res.status(201).json({ ...link, whatsAppInviteText });
    },

    getSyncCursor: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const record = await deps.projectRepo.getProjectWithOwner(projectId);
      if (!record) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      }
      assertSessionOwner(req, record.sessionId, record.userId, record.collaboratorUserIds);

      if (!deps.projectRepo.getSyncCursor) {
        throw new AppError(501, 'NOT_IMPLEMENTED', 'Sync cursor not supported.');
      }
      const cursor = await deps.projectRepo.getSyncCursor(projectId);
      if (!cursor) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      }

      const etag = `"${crypto
        .createHash('sha256')
        .update(JSON.stringify(cursor))
        .digest('base64url')}"`;

      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', 'no-cache');

      const ifNoneMatch = req.header('if-none-match');
      if (ifNoneMatch) {
        const candidates = ifNoneMatch.split(',').map((s) => s.trim().replace(/^W\//, ''));
        if (candidates.includes(etag) || candidates.includes('*')) {
          res.status(304).end();
          return;
        }
      }

      res.status(200).json(cursor);
    },

    streamEvents: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const record = await deps.projectRepo.getProjectWithOwner(projectId);
      if (!record) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      }
      assertSessionOwner(req, record.sessionId, record.userId, record.collaboratorUserIds);
      projectSseHub.subscribe(projectId, res);
    },

    createCollaboratorInvite: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const owner = getOwner(req);
      if (!deps.projectRepo.createCollaboratorInvite) {
        throw new AppError(501, 'NOT_IMPLEMENTED', 'Collaborator invites not supported.');
      }
      const rawRole = (req.body as { role?: unknown } | undefined)?.role;
      const role: 'editor' | 'viewer' = rawRole === 'viewer' ? 'viewer' : 'editor';
      const invite = await deps.projectRepo.createCollaboratorInvite(projectId, owner, 7, role);
      res.status(201).json(invite);
    },

    joinByInviteToken: async (req: Request, res: Response): Promise<void> => {
      const token = String(req.params.token ?? '');
      const userId = getAuthUserIdFromRequest(req);
      if (!userId) {
        throw new AppError(
          401,
          'AUTH_REQUIRED',
          'Please sign in or create an account before joining a shared project.'
        );
      }
      if (!deps.projectRepo.joinProjectByInviteToken) {
        throw new AppError(501, 'NOT_IMPLEMENTED', 'Collaborator invites not supported.');
      }
      const project = await deps.projectRepo.joinProjectByInviteToken(token, userId);
      res.status(200).json({ project, projectId: project.id });
    },

    listCollaborators: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const owner = getOwner(req);
      if (!deps.projectRepo.listProjectCollaborators) {
        res.status(200).json({ collaborators: [], canManage: false, isGuestProject: true });
        return;
      }
      const uRepo = deps.userRepo ?? defaultUserRepository;
      const result = await deps.projectRepo.listProjectCollaborators(
        projectId,
        owner,
        async (uid) => {
          const u = await uRepo.findById(uid);
          return u ? { name: u.name, email: u.email } : null;
        }
      );
      res.status(200).json(result);
    },

    removeCollaborator: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const targetUserId = String(req.params.userId ?? '');
      const owner = getOwner(req);
      if (!deps.projectRepo.removeProjectCollaborator) {
        throw new AppError(501, 'NOT_IMPLEMENTED', 'Collaborator removal not supported.');
      }
      await deps.projectRepo.removeProjectCollaborator(projectId, targetUserId, owner);
      res.status(204).send();
    }
  };
}
