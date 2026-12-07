import type { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  assertSessionOwner,
  getOrCreateSessionId,
  getSessionIdFromRequest
} from '../middleware/session.js';
import {
  createChatBodySchema,
  createProjectBodySchema,
  patchProjectBodySchema,
  publishProjectClarityBodySchema,
  sendProjectMessageBodySchema
} from '../schemas/project.schema.js';
import { type StreamingTextRunner } from '../services/adaptionClient.js';
import { prepareClarityQuestionList } from '../services/clarityLink.service.js';
import { translateQuestionsToThreeLanguages } from '../services/clarityTranslation.service.js';
import { processWorkspaceChatMessage } from '../services/continuousChat.service.js';
import { buildProjectBriefDocxBuffer } from '../services/docxExport.service.js';
import { type ProjectRepository } from '../services/project.repository.js';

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
  return {
    listProjects: async (req: Request, res: Response): Promise<void> => {
      const sessionId = getOrCreateSessionId(req, res);
      const projects = await deps.projectRepo.listProjectsBySession(sessionId);
      res.status(200).json({ projects });
    },

    createProject: async (req: Request, res: Response): Promise<void> => {
      const sessionId = getOrCreateSessionId(req, res);
      const body = createProjectBodySchema.parse(req.body ?? {});
      const project = await deps.projectRepo.createProject({
        sessionId,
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
      assertSessionOwner(req, record.sessionId);
      res.status(200).json(record.project);
    },

    patchProject: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const sessionId = getSessionIdFromRequest(req) ?? '';
      const patch = patchProjectBodySchema.parse(req.body ?? {});
      const updated = await deps.projectRepo.patchProject(projectId, sessionId, patch);
      res.status(200).json(updated);
    },

    deleteProject: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const sessionId = getSessionIdFromRequest(req) ?? '';
      await deps.projectRepo.deleteProject(projectId, sessionId);
      res.status(204).send();
    },

    createChat: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const sessionId = getSessionIdFromRequest(req) ?? '';
      const body = createChatBodySchema.parse(req.body ?? {});
      const chat = await deps.projectRepo.createChat(projectId, sessionId, body.title);
      res.status(201).json(chat);
    },

    listChatMessages: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const chatId = String(req.params.chatId ?? '');
      const sessionId = getSessionIdFromRequest(req) ?? '';
      const messages = await deps.projectRepo.listChatMessages(projectId, chatId, sessionId);
      res.status(200).json({ messages });
    },

    sendChatMessage: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const chatId = String(req.params.chatId ?? '');
      const sessionId = getOrCreateSessionId(req, res);

      const record = await deps.projectRepo.getProjectWithOwner(projectId);
      if (!record) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      }
      assertSessionOwner(req, record.sessionId);

      const chat = record.project.chats.find((c) => c.id === chatId);
      if (!chat) {
        throw new AppError(404, 'CHAT_NOT_FOUND', `Chat '${chatId}' not found in project.`);
      }

      const body = sendProjectMessageBodySchema.parse(req.body ?? {});
      const recentMessages = await deps.projectRepo.listChatMessages(projectId, chatId, sessionId);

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

      const saved = await deps.projectRepo.appendMessagesAndUpdateBrief(sessionId, {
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
      const sessionId = getSessionIdFromRequest(req) ?? '';
      const parsed = lockBodySchema.parse(req.body ?? {});
      const locked = await deps.projectRepo.lockProject(projectId, sessionId, {
        waiveCritical: parsed?.waiveCritical,
        waiverReason: parsed?.waiverReason
      });
      res.status(200).json(locked);
    },

    publishClarityLink: async (req: Request, res: Response): Promise<void> => {
      const projectId = String(req.params.projectId ?? '');
      const sessionId = getSessionIdFromRequest(req) ?? '';
      const record = await deps.projectRepo.getProjectWithOwner(projectId);
      if (!record) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', `Project '${projectId}' not found.`);
      }
      assertSessionOwner(req, record.sessionId);
      if (record.project.status === 'locked') {
        throw new AppError(409, 'BASELINE_LOCKED', 'Cannot publish a Clarity Link on a locked project.');
      }

      const body = publishProjectClarityBodySchema.parse(req.body ?? {});
      if (body.questions) {
        await deps.projectRepo.patchProject(projectId, sessionId, { questions: body.questions });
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
        sessionId,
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
      assertSessionOwner(req, record.sessionId);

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
    }
  };
}
