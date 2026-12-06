'use client';

import useSWR from 'swr';
import { apiClient } from '@/lib/apiClient';
import type { WorkspaceProject } from '@/types/brief';

export function useProjectSync(projectId: string | undefined) {
  const validId = projectId && projectId !== 'new' ? projectId : null;

  const { data, error, isLoading, mutate } = useSWR<WorkspaceProject>(
    validId ? ['project', validId] : null,
    ([, id]: [string, string]) => apiClient.getProject(id),
    {
      revalidateOnFocus: true,
      refreshInterval: (latest) => {
        if (!latest || latest.status === 'locked') return 0;
        return latest.activeClarityLink?.status === 'ACTIVE' ? 5000 : 0;
      },
    }
  );

  return {
    project: data,
    error,
    isLoading,
    mutate,
  };
}
