'use client'

import useSWR from 'swr'
import { apiClient } from '@/lib/apiClient'
import type { BriefDetail } from '@/types/brief'

export function useBriefSync(briefId: string) {
  const swr = useSWR<BriefDetail>(
    briefId ? `/briefs/${briefId}` : null,
    () => apiClient.getBrief(briefId),
    {
      refreshInterval: (latestData) => {
        if (
          latestData &&
          !latestData.isLocked &&
          latestData.activeClarityLink?.status === 'ACTIVE'
        ) {
          return 5000
        }
        return 0
      },
      revalidateOnFocus: true,
      shouldRetryOnError: false,
    }
  )

  const isPolling =
    Boolean(swr.data) &&
    !swr.data?.isLocked &&
    swr.data?.activeClarityLink?.status === 'ACTIVE'

  return {
    ...swr,
    isPolling,
  }
}
