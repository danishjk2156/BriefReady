'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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

export const ACTIVE_POLL_INTERVAL_MS = 3_000;
export const WARM_POLL_INTERVAL_MS = 10_000;
export const IDLE_POLL_INTERVAL_MS = 30_000;
export const WARM_IDLE_THRESHOLD_MS = 60_000;
export const DEEP_IDLE_THRESHOLD_MS = 180_000;

export function computeSyncPollIntervalMs(idleElapsedMs: number): number {
  if (idleElapsedMs >= DEEP_IDLE_THRESHOLD_MS) return IDLE_POLL_INTERVAL_MS;
  if (idleElapsedMs >= WARM_IDLE_THRESHOLD_MS) return WARM_POLL_INTERVAL_MS;
  return ACTIVE_POLL_INTERVAL_MS;
}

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

  const lastActivityMsRef = useRef<number>(Date.now());
  const scheduleResetRef = useRef<(() => void) | null>(null);

  const wrappedMutate = useCallback(
    ((...args: Parameters<typeof mutate>) => {
      lastActivityMsRef.current = Date.now();
      scheduleResetRef.current?.();
      return mutate(...args);
    }) as typeof mutate,
    [mutate]
  );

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

    lastActivityMsRef.current = Date.now();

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
      const idleElapsedMs = Date.now() - lastActivityMsRef.current;
      const delayMs = computeSyncPollIntervalMs(idleElapsedMs);
      timerId = window.setTimeout(() => {
        void pollOnce().finally(() => {
          scheduleNext();
        });
      }, delayMs);
    };

    scheduleResetRef.current = scheduleNext;

    const handleUserActivity = () => {
      lastActivityMsRef.current = Date.now();
      scheduleNext();
    };

    const handleVisibilityOrFocus = () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        clearTimer();
        return;
      }
      lastActivityMsRef.current = Date.now();
      void pollOnce().finally(() => {
        scheduleNext();
      });
    };

    void pollOnce().finally(() => {
      scheduleNext();
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);
      document.addEventListener('pointerdown', handleUserActivity, { passive: true });
      document.addEventListener('keydown', handleUserActivity, { passive: true });
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleVisibilityOrFocus);
    }

    return () => {
      cancelled = true;
      scheduleResetRef.current = null;
      clearTimer();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
        document.removeEventListener('pointerdown', handleUserActivity);
        document.removeEventListener('keydown', handleUserActivity);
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
    mutate: wrappedMutate,
    collaboratorsRevision,
    messagesRevision,
    lastSseEvent,
  };
}
