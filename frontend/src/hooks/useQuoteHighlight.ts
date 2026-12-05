'use client'

import { useCallback, useState } from 'react'
import type { VerifiedOffset } from '@/types/brief'

export function useQuoteHighlight() {
  const [activeOffset, setActiveOffset] = useState<VerifiedOffset | null>(null)
  const [activeTier, setActiveTier] = useState<'CONFIRMED' | 'UNCLEAR' | undefined>(undefined)

  const onHoverStart = useCallback(
    (offset: VerifiedOffset | null, tier: 'CONFIRMED' | 'UNCLEAR') => {
      setActiveOffset(offset)
      setActiveTier(tier)
    },
    []
  )

  const onHoverEnd = useCallback(() => {
    setActiveOffset(null)
    setActiveTier(undefined)
  }, [])

  return {
    activeOffset,
    activeTier,
    onHoverStart,
    onHoverEnd,
  }
}
