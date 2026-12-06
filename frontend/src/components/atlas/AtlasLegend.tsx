import React from 'react';
import { ATLAS_STATUS, ATLAS_STATUS_ORDER } from '@/lib/atlas/status';
import type { AtlasStatus } from '@/lib/atlas/types';
import { StatusGlyph } from './StatusGlyph';

export interface AtlasLegendProps {
  present: ReadonlySet<AtlasStatus>;
}

/** Lists only statuses that occur, so a real brief never implies states the backend cannot produce. */
export function AtlasLegend({ present }: AtlasLegendProps) {
  return (
    <ul aria-label="Status legend" className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
      {ATLAS_STATUS_ORDER.filter((s) => present.has(s)).map((status) => (
        <li key={status} className="flex items-center gap-1.5">
          <StatusGlyph status={status} />
          <span>{ATLAS_STATUS[status].label}</span>
        </li>
      ))}
    </ul>
  );
}
