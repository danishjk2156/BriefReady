'use client';

import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { NodeCard3D, type NodeCardProps } from './NodeCard3D';

export interface CategoryClusterProps extends NodeCardProps {
  expanded: boolean;
  onToggle: (id: string) => void;
}

export function CategoryCluster3D({ expanded, onToggle, ...card }: CategoryClusterProps) {
  const Icon = expanded ? ChevronDown : ChevronRight;
  return (
    <NodeCard3D
      {...card}
      kicker="Category"
      showDetail
      trailing={
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={`${expanded ? 'Collapse' : 'Expand'} ${card.node.label}`}
          tabIndex={card.roving ? 0 : -1}
          onClick={() => onToggle(card.node.id)}
          className="flex w-7 shrink-0 items-center justify-center rounded-r-[6px] border-l border-[var(--atlas-edge-strong)] text-[var(--atlas-card-muted)] hover:bg-black/5"
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      }
    />
  );
}
