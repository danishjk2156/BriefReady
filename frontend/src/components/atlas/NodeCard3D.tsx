'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ATLAS_STATUS } from '@/lib/atlas/status';
import type { AtlasNode } from '@/lib/atlas/types';
import { StatusGlyph } from './StatusGlyph';

export interface NodeCardProps {
  node: AtlasNode;
  selected: boolean;
  /** True when a child requirement in this category is selected or active in the interview. */
  highlighted?: boolean;
  dimmed: boolean;
  /** Only the roving card is in the tab order; arrow keys move between siblings. */
  roving: boolean;
  compact: boolean;
  /** Entrance delay in ms, or null when the intro is not playing. */
  introDelay: number | null;
  /** Hands the wrapper element to the projector, which positions it from the 3D scene. */
  register: (id: string, el: HTMLElement | null) => void;
  onSelect: (id: string) => void;
  onFocusNode: (id: string) => void;
}

interface NodeCardBaseProps extends NodeCardProps {
  kicker: string;
  width?: 'normal' | 'wide';
  /** Optional control rendered beside the main button, e.g. the category toggle. */
  trailing?: React.ReactNode;
  showDetail?: boolean;
}

function surface(node: AtlasNode, selected: boolean, highlighted?: boolean): React.CSSProperties {
  const status = node.status ? ATLAS_STATUS[node.status] : null;
  const color = status
    ? `var(${status.cssVar})`
    : highlighted
    ? 'var(--atlas-brass)'
    : 'var(--atlas-edge-strong)';
  return {
    borderColor: color,
    borderStyle: status?.pattern === 'dashed' ? 'dashed' : status?.pattern === 'dotted' ? 'dotted' : 'solid',
    backgroundImage:
      status?.pattern === 'hatched'
        ? `repeating-linear-gradient(135deg, transparent 0 5px, color-mix(in srgb, ${color} 22%, transparent) 5px 6px)`
        : undefined,
    boxShadow: selected
      ? '0 0 0 2px var(--atlas-bg), 0 0 0 3.5px var(--atlas-sage)'
      : highlighted
      ? '0 0 0 2px var(--atlas-bg), 0 0 0 3px var(--atlas-brass)'
      : undefined,
  };
}

/**
 * A card is ordinary DOM so it stays accessible and focusable. The wrapper starts hidden and is
 * moved and scaled by the projector (see useCardProjection) to follow its place in the scene.
 */
export function NodeCard3D({
  node,
  kicker,
  selected,
  highlighted,
  dimmed,
  roving,
  compact,
  introDelay,
  register,
  width = 'normal',
  trailing,
  showDetail = false,
  onSelect,
  onFocusNode,
}: NodeCardBaseProps) {
  const status = node.status ? ATLAS_STATUS[node.status] : null;
  const satellite = node.kind === 'evidence' || node.kind === 'question';
  const widthClass =
    width === 'wide'
      ? compact
        ? 'w-[178px]'
        : 'w-[214px]'
      : compact || satellite
      ? 'w-[134px]'
      : 'w-[172px]';
  const struck = node.status === 'SUPERSEDED';

  const prevSig = useRef(`${node.status ?? ''}|${node.detail ?? ''}`);
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    const nextSig = `${node.status ?? ''}|${node.detail ?? ''}`;
    if (prevSig.current !== nextSig) {
      prevSig.current = nextSig;
      setChanged(true);
      const timer = window.setTimeout(() => setChanged(false), 950);
      return () => window.clearTimeout(timer);
    }
  }, [node.status, node.detail]);

  const showOpenMarker =
    (node.kind === 'category' || node.kind === 'requirement') &&
    typeof node.openQuestionCount === 'number' &&
    node.openQuestionCount > 0;

  return (
    <div
      ref={(el) => register(node.id, el)}
      className="pointer-events-none absolute left-0 top-0 origin-center"
      style={{ visibility: 'hidden' }}
    >
      <div
        data-atlas-node={node.id}
        style={{ ...surface(node, selected, highlighted), animationDelay: introDelay === null ? undefined : `${introDelay}ms` }}
        className={`pointer-events-auto relative flex min-h-[56px] ${widthClass} items-stretch rounded-[8px] border-[1.5px] bg-[var(--atlas-card)] font-sans text-[var(--atlas-card-ink)] shadow-[0_8px_20px_rgba(10,18,16,0.34)] transition-[opacity,transform,border-color] duration-200 ${
          introDelay === null ? '' : 'atlas-intro'
        } ${changed ? 'atlas-status-pulse' : ''} ${dimmed ? 'opacity-35' : 'opacity-100'}`}
      >
        <button
          type="button"
          aria-pressed={selected}
          aria-label={`${kicker}: ${node.label}${status ? `, ${status.label}` : ''}${
            showOpenMarker ? `, ${node.openQuestionCount} open question${node.openQuestionCount === 1 ? '' : 's'}` : ''
          }`}
          tabIndex={roving ? 0 : -1}
          onClick={() => onSelect(node.id)}
          onDoubleClick={() => onFocusNode(node.id)}
          className="min-w-0 flex-1 rounded-[6px] px-2.5 py-2 text-left"
        >
          <span className="flex items-center gap-1 font-mono text-[9px] font-medium text-[var(--atlas-card-muted)]">
            {node.status ? <StatusGlyph status={node.status} size={9} /> : null}
            <span className="truncate">{status ? `${kicker} · ${status.label}` : kicker}</span>
            {showOpenMarker ? (
              <span
                title={`${node.openQuestionCount} open question${node.openQuestionCount === 1 ? '' : 's'}`}
                className="ml-auto inline-flex shrink-0 items-center rounded-full border border-[#D2AD70]/60 bg-[#F6EFE0] px-1.5 py-[1px] font-mono text-[8.5px] font-semibold text-[#73531D]"
              >
                ?{node.openQuestionCount}
              </span>
            ) : null}
          </span>
          <span
            className={`mt-1 line-clamp-2 block text-[12px] font-semibold leading-[1.25] tracking-[-0.01em] ${
              struck ? 'line-through decoration-[1.5px]' : ''
            } ${node.kind === 'evidence' ? 'font-mono text-[10.5px] font-medium' : ''}`}
          >
            {node.kind === 'evidence' ? `“${node.label}”` : node.label}
          </span>
          {showDetail && node.detail ? (
            <span className="mt-0.5 line-clamp-2 block text-[10px] leading-[1.3] text-[var(--atlas-card-muted)]">
              {node.detail}
            </span>
          ) : null}
        </button>
        {trailing}
      </div>
    </div>
  );
}
