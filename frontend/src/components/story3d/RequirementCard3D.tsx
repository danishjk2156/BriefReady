'use client';

import React from 'react';
import type { StoryClusterSpec } from './storyTimeline';

export interface StoryRequirementCardProps {
  cluster: StoryClusterSpec;
  resolvedValue?: string | null;
  selected: boolean;
  register: (id: string, el: HTMLElement | null) => void;
  onSelect: (cluster: StoryClusterSpec) => void;
}

/**
 * Real HTML requirement card projected cleanly onto its 3D cluster platform
 * during Scenes 03–05. Consistent dimensions, muted status treatment, zero overlap.
 */
export function RequirementCard3D({
  cluster,
  resolvedValue,
  selected,
  register,
  onSelect,
}: StoryRequirementCardProps) {
  const isResolved = Boolean(resolvedValue);
  const status = isResolved ? 'CONFIRMED' : cluster.status;

  const borderClass =
    status === 'CONFIRMED'
      ? 'border-[#2E7D64]'
      : status === 'UNCLEAR'
      ? 'border-[#D2AD70]'
      : 'border-[#7C7E77] border-dashed';

  const dotClass =
    status === 'CONFIRMED'
      ? 'bg-[#2E7D64]'
      : status === 'UNCLEAR'
      ? 'bg-[#D2AD70]'
      : 'border border-dashed border-[#7C7E77] bg-transparent';

  const statusText =
    status === 'CONFIRMED' ? 'Confirmed' : status === 'UNCLEAR' ? 'Unclear' : 'Missing';

  return (
    <div
      ref={(el) => register(cluster.id, el)}
      className="pointer-events-none absolute left-0 top-0 origin-center"
      style={{ visibility: 'hidden', opacity: 0 }}
    >
      <button
        type="button"
        onClick={() => onSelect(cluster)}
        className={`pointer-events-auto w-[166px] rounded-[8px] border-[1.5px] bg-[#FFFCF6] px-2.5 py-2 text-left font-sans text-[#15221F] shadow-[0_10px_24px_rgba(10,18,16,0.36)] transition-shadow duration-200 ${borderClass} ${
          selected ? 'ring-2 ring-[#83B49B] ring-offset-2 ring-offset-[#15221F]' : ''
        } ${isResolved ? 'atlas-status-pulse' : ''}`}
      >
        <div className="flex items-center justify-between gap-1.5 font-mono text-[9px] font-medium text-[#586862]">
          <span className="inline-flex items-center gap-1 truncate">
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
            <span className="truncate">{cluster.label}</span>
          </span>
          <span className="shrink-0 text-[8.5px]">{statusText}</span>
        </div>

        <p className="mt-1 line-clamp-1 text-[11.5px] font-semibold leading-tight text-[#15221F]">
          {resolvedValue ?? cluster.requirementTitle}
        </p>

        <p className="mt-1 truncate font-mono text-[9.5px] text-[#586862]">
          {isResolved
            ? 'Client-confirmed · Verified'
            : cluster.quote
            ? `“${cluster.quote}” ${cluster.offsetLabel ?? ''}`
            : 'Unstated · Needs decision'}
        </p>
      </button>
    </div>
  );
}
