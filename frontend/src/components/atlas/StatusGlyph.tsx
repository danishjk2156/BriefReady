import React from 'react';
import { ATLAS_STATUS } from '@/lib/atlas/status';
import type { AtlasStatus } from '@/lib/atlas/types';

export interface StatusGlyphProps {
  status: AtlasStatus;
  size?: number;
}

/** Small marker whose shape, not just colour, identifies the status. */
export function StatusGlyph({ status, size = 10 }: StatusGlyphProps) {
  const { marker, cssVar } = ATLAS_STATUS[status];
  const color = `var(${cssVar})`;
  const shape = (() => {
    switch (marker) {
      case 'disc':
        return <circle cx="5" cy="5" r="4" fill={color} />;
      case 'ring':
        return <circle cx="5" cy="5" r="3.2" fill="none" stroke={color} strokeWidth="1.6" />;
      case 'triangle':
        return <path d="M5 1 9 9H1z" fill={color} />;
      case 'square':
        return <rect x="1.5" y="1.5" width="7" height="7" fill={color} />;
      case 'diamond':
        return <path d="M5 0.5 9.5 5 5 9.5 0.5 5z" fill={color} />;
      case 'dash':
        return <rect x="1" y="4" width="8" height="2" fill={color} />;
      case 'cross':
        return <path d="m2 2 6 6M8 2 2 8" stroke={color} strokeWidth="1.8" fill="none" />;
    }
  })();
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden="true" className="shrink-0">
      {shape}
    </svg>
  );
}
