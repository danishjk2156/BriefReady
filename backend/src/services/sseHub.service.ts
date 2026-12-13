import type { Response } from 'express';

export interface ProjectSsePayload {
  event:
    | 'clarity_submitted'
    | 'change_order_submitted'
    | 'version_rolled_back'
    | 'brief_updated'
    | 'collaborators_updated'
    | 'chat_created'
    | 'message_created';
  type?: string;
  projectId: string;
  version?: number;
  chatId?: string;
  title?: string;
  messageId?: string;
  role?: 'user' | 'assistant' | 'system';
  actorName?: string | null;
  source?: string;
  updatedAt?: string;
}

class ProjectSseHub {
  private readonly clientsByProject = new Map<string, Set<Response>>();
  private readonly listeners: Array<(payload: ProjectSsePayload) => void> = [];

  public subscribe(projectId: string, res: Response): void {
    if (process.env.VERCEL === '1') {
      res.status(410).json({
        error: {
          code: 'SSE_DISABLED',
          message: 'SSE streams are disabled on serverless deployments. Use /sync-cursor instead.',
          details: null
        }
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    res.write(': connected\n\n');

    let set = this.clientsByProject.get(projectId);
    if (!set) {
      set = new Set<Response>();
      this.clientsByProject.set(projectId, set);
    }
    set.add(res);

    const heartbeat = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': ping\n\n');
      }
    }, 20_000);
    heartbeat.unref?.();

    const maxLifetime = setTimeout(() => {
      if (!res.writableEnded) {
        res.end();
      }
    }, 55_000);
    maxLifetime.unref?.();

    res.on('close', () => {
      clearInterval(heartbeat);
      clearTimeout(maxLifetime);
      const current = this.clientsByProject.get(projectId);
      if (current) {
        current.delete(res);
        if (current.size === 0) {
          this.clientsByProject.delete(projectId);
        }
      }
    });
  }

  public emitProjectUpdated(payload: ProjectSsePayload): void {
    const normalized: ProjectSsePayload = {
      ...payload,
      type: payload.type ?? payload.event
    };
    for (const listener of this.listeners) {
      try {
        listener(normalized);
      } catch {
        // ignore listener errors
      }
    }

    const clients = this.clientsByProject.get(normalized.projectId);
    if (!clients || clients.size === 0) return;

    const frame = `event: project_updated\ndata: ${JSON.stringify(normalized)}\n\n`;
    for (const res of clients) {
      if (!res.writableEnded) {
        res.write(frame);
      }
    }
  }

  public onEvent(listener: (payload: ProjectSsePayload) => void): () => void {
    this.listeners.push(listener);
    return () => {
      const idx = this.listeners.indexOf(listener);
      if (idx >= 0) this.listeners.splice(idx, 1);
    };
  }

  public getSubscriberCount(projectId: string): number {
    return this.clientsByProject.get(projectId)?.size ?? 0;
  }
}

export const projectSseHub = new ProjectSseHub();
