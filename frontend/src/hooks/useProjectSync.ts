'use client';

import { useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { apiClient } from '@/lib/apiClient';
import type { WorkspaceProject } from '@/types/brief';

export interface ProjectSseNotification {
  event: string;
  chatId?: string;
  version?: number;
  actorName?: string | null;
  source?: string;
}

const ACTIVE_POLL_INTERVAL_MS = 3000;

export function useProjectSync(projectId: string | undefined) {
  const validId = projectId && projectId !== 'new' ? projectId : null;
  const [collaboratorsRevision, setCollaboratorsRevision] = useState(0);
  const [messagesRevision, setMessagesRevision] = useState(0);
  const [lastSseEvent, setLastSseEvent] = useState<ProjectSseNotification | null>(null);

  const { data, error, isLoading, mutate } = useSWR<WorkspaceProject>(
    validId ? ['project', validId] : null,
    ([, id]: [string, string]) => apiClient.getProject(id),
    {
      revalidateOnFocus: true,
    }
  );

  const mutateRef = useRef(mutate);
  useEffect(() => {
    mutateRef.current = mutate;
  }, [mutate]);

  useEffect(() => {
    if (!validId) return;

    let cancelled = false;
    let timerId: number | null = null;
    let etag: string | null = null;
    let prevCursor: {
      version: number;
      status: 'draft' | 'locked';
      updatedAt: string;
      latestMessageId: string | null;
      collaboratorCount: number;
      activeClarityCount: number;
    } | null = null;

    const clearTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const pollOnce = async () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      try {
        const res = await apiClient.getProjectSyncCursor(validId, etag);
        if (cancelled) return;
        etag = res.etag;
        if (!res.notModified && res.cursor) {
          const next = res.cursor;
          if (prevCursor) {
            if (next.collaboratorCount !== prevCursor.collaboratorCount) {
              setCollaboratorsRevision((r) => r + 1);
              setLastSseEvent({ event: 'collaborators_updated' });
            }
            if (
              next.latestMessageId !== prevCursor.latestMessageId ||
              next.version !== prevCursor.version ||
              next.activeClarityCount !== prevCursor.activeClarityCount ||
              next.status !== prevCursor.status
            ) {
              setMessagesRevision((r) => r + 1);
              setLastSseEvent({
                event:
                  next.activeClarityCount < prevCursor.activeClarityCount &&
                  next.version > prevCursor.version
                    ? 'clarity_submitted'
                    : next.latestMessageId !== prevCursor.latestMessageId
                      ? 'message_created'
                      : 'brief_updated',
                version: next.version,
              });
              void mutateRef.current();
            }
          }
          prevCursor = next;
        }
      } catch {
        // Ignore transient sync-cursor polling failures; next interval retries cleanly.
      }
    };

    const scheduleNext = () => {
      clearTimer();
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      timerId = window.setTimeout(() => {
        void pollOnce().finally(() => {
          scheduleNext();
        });
      }, ACTIVE_POLL_INTERVAL_MS);
    };

    const handleVisibilityOrFocus = () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        clearTimer();
        return;
      }
      void pollOnce().finally(() => {
        scheduleNext();
      });
    };

    // Initial cursor prime + start visibility-aware polling
    void pollOnce().finally(() => {
      scheduleNext();
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleVisibilityOrFocus);
    }

    return () => {
      cancelled = true;
      clearTimer();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleVisibilityOrFocus);
      }
    };
  }, [validId]);

  return {
    project: data,
    error,
    isLoading,
    mutate,
    collaboratorsRevision,
    messagesRevision,
    lastSseEvent,
  };
}
