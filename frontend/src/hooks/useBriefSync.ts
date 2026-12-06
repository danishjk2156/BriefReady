'use client';

import useSWR from 'swr';
import { apiClient } from '@/lib/apiClient';
import type { BriefDetail } from '@/types/brief';

export function useBriefSync(briefId: string | undefined) {
  const { data, error, isLoading, isValidating, mutate } = useSWR<BriefDetail>(
    briefId ? ['brief', briefId] : null,
    ([, id]: [string, string]) => apiClient.getBrief(id),
    {
      revalidateOnFocus: true,
      refreshInterval: (latestData) => {
        if (!latestData) return 0;
        if (latestData.isLocked) return 0;
        return latestData.activeClarityLink?.status === 'ACTIVE' ? 5000 : 0;
      },
    }
  );

  const isPolling = Boolean(
    data && !data.isLocked && data.activeClarityLink?.status === 'ACTIVE'
  );

  return {
    brief: data,
    error,
    isLoading,
    isValidating,
    isPolling,
    mutate,
  };
}
