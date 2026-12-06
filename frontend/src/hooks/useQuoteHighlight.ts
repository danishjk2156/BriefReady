'use client';

import { useCallback, useState } from 'react';

export interface ActiveQuoteHighlight {
  offset: { start: number; end: number };
  tier: 'CONFIRMED' | 'UNCLEAR';
}

export function useQuoteHighlight() {
  const [activeHighlight, setActiveHighlight] = useState<ActiveQuoteHighlight | null>(null);

  const handleHoverStart = useCallback(
    (offset: { start: number; end: number } | null, tier: 'CONFIRMED' | 'UNCLEAR') => {
      if (!offset) {
        setActiveHighlight(null);
        return;
      }
      setActiveHighlight({ offset, tier });
    },
    []
  );

  const handleHoverEnd = useCallback(() => {
    setActiveHighlight(null);
  }, []);

  return {
    activeHighlight,
    handleHoverStart,
    handleHoverEnd,
  };
}
