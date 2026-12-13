'use client';

import { useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { apiClient, getApiBaseUrl, getAuthTransportHeaders } from '@/lib/apiClient';
import type { WorkspaceProject } from '@/types/brief';

export function useProjectSync(projectId: string | undefined) {
  const validId = projectId && projectId !== 'new' ? projectId : null;
  const [sseFailed, setSseFailed] = useState(false);

  const { data, error, isLoading, mutate } = useSWR<WorkspaceProject>(
    validId ? ['project', validId] : null,
    ([, id]: [string, string]) => apiClient.getProject(id),
    {
      revalidateOnFocus: true,
      refreshInterval: (latest) => {
        if (!sseFailed || !latest || latest.status === 'locked') return 0;
        return latest.activeClarityLink?.status === 'ACTIVE' ? 10000 : 0;
      },
    }
  );

  const mutateRef = useRef(mutate);
  useEffect(() => {
    mutateRef.current = mutate;
  }, [mutate]);

  useEffect(() => {
    if (!validId) return;
    let cancelled = false;
    const controller = new AbortController();
    setSseFailed(false);

    const connect = async () => {
      try {
        const url = `${getApiBaseUrl()}/projects/${encodeURIComponent(validId)}/events`;
        const response = await fetch(url, {
          method: 'GET',
          headers: {
            ...getAuthTransportHeaders(),
            Accept: 'text/event-stream',
          },
          credentials: 'include',
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          if (!cancelled) setSseFailed(true);
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let sepIdx = buffer.indexOf('\n\n');
          while (sepIdx !== -1) {
            const frame = buffer.slice(0, sepIdx);
            buffer = buffer.slice(sepIdx + 2);
            sepIdx = buffer.indexOf('\n\n');

            const isProjectUpdated = frame
              .split(/\r?\n/)
              .some(
                (line) =>
                  line.startsWith('event:') &&
                  line.slice(6).trim() === 'project_updated'
              );
            if (isProjectUpdated) {
              void mutateRef.current();
            }
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!cancelled) setSseFailed(true);
      }
    };

    void connect();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [validId]);

  return {
    project: data,
    error,
    isLoading,
    mutate,
  };
}
