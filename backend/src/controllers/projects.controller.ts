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
  streamingRunner: StreamingTextRunner;
}

export function createProjectsController(deps: ProjectsControllerDeps) {
  const getOwner = (req: Request, sessionId?: string) => ({
    sessionId: sessionId ?? getSessionIdFromRequest(req) ?? '',
    userId: getAuthUserIdFromRequest(req)
  });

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
      const userId = getAuthUserIdFromRequest(req);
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
      const record = await deps.projectRepo.getProjectWithOwner(projectId);
      if (!record) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      }
      assertSessionOwner(req, record.sessionId, record.userId);
      res.status(200).json(record.project);
    },

    patchProject: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const owner = getOwner(req);
      const patch = patchProjectBodySchema.parse(req.body ?? {});
      const updated = await deps.projectRepo.patchProject(projectId, owner, patch);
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
      const body = createChatBodySchema.parse(req.body ?? {});
      const chat = await deps.projectRepo.createChat(projectId, owner, body.title);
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
      assertSessionOwner(req, record.sessionId, record.userId);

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

      const saved = await deps.projectRepo.appendMessagesAndUpdateBrief(owner, {
        projectId,
        chatId,
        userMessage: {
          role: 'user',
          content: body.content,
          sourceType: body.sourceType,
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
            intent: result.intent,
            didUpdateBrief: result.didUpdateBrief,
            classification: result.classification,
            scopeCheck: result.scopeCheck,
            appliedChangeOrder: result.appliedChangeOrder
          }
        },
        nextTitle: result.nextTitle,
        nextRawMessage: result.nextRawMessage,
        nextOutputLanguage: result.nextOutputLanguage,
        nextBriefData: result.nextBriefData,
        incrementVersion: result.incrementVersion,
        newProvenance: result.newProvenance
      });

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
      const parsed = lockBodySchema.parse(req.body ?? {});
      const locked = await deps.projectRepo.lockProject(projectId, owner, {
        waiveCritical: parsed?.waiveCritical,
        waiverReason: parsed?.waiverReason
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
      assertSessionOwner(req, record.sessionId, record.userId);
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

    exportDocx: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const record = await deps.projectRepo.getProjectWithOwner(projectId);
      if (!record) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      }
      assertSessionOwner(req, record.sessionId, record.userId);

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
      assertSessionOwner(req, record.sessionId, record.userId);
      const body = publishChangeOrderBodySchema.parse(req.body ?? {});
      if (!deps.projectRepo.publishProjectChangeOrderLink) {
        throw new AppError(501, 'NOT_IMPLEMENTED', 'Change-Order links not supported.');
      }
      const link = await deps.projectRepo.publishProjectChangeOrderLink(
        projectId,
        owner,
        env.CLARITY_LINK_TTL_DAYS,
        {
          title: body.title,
          scopeItems: body.scopeItems,
          costDelta: body.costDelta,
          timelineDelta: body.timelineDelta,
          scopeCheckId: body.scopeCheckId ?? null,
          translations: {
            en: {
              title: body.title,
              scopeItems: body.scopeItems,
              costDelta: body.costDelta,
              timelineDelta: body.timelineDelta
            },
            ta: {
              title: body.title,
              scopeItems: body.scopeItems,
              costDelta: body.costDelta,
              timelineDelta: body.timelineDelta
            },
            hi: {
              title: body.title,
              scopeItems: body.scopeItems,
              costDelta: body.costDelta,
              timelineDelta: body.timelineDelta
            }
          }
        }
      );
      const whatsAppInviteText = [
        `Hi! Please review and sign off Change Order "${body.title}" (${body.costDelta} · ${body.timelineDelta}):`,
        link.url
      ].join('\n');
      res.status(201).json({ ...link, whatsAppInviteText });
    },

    streamEvents: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const record = await deps.projectRepo.getProjectWithOwner(projectId);
      if (!record) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      }
      assertSessionOwner(req, record.sessionId, record.userId);
      projectSseHub.subscribe(projectId, res);
    }
  };
}
