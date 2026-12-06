'use client';

import React from 'react';
import { Box, CalendarRange, Crosshair, Expand, List, Maximize2, Minimize2, Waypoints } from 'lucide-react';

export type AtlasDisplayMode = '3d' | 'list' | 'timeline';

export interface AtlasControlsProps {
  mode: AtlasDisplayMode;
  webgl: boolean;
  onDark: boolean;
  canFocus: boolean;
  showConnections: boolean;
  onFit: () => void;
  onFocus: () => void;
  onExpandAll: () => void;
  onCollapseAll?: () => void;
  onToggleConnections: () => void;
  onModeChange: (mode: AtlasDisplayMode) => void;
}

interface ToolButtonProps {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  onDark: boolean;
  disabled?: boolean;
  pressed?: boolean;
}

function ToolButton({ label, icon, onClick, onDark, disabled, pressed }: ToolButtonProps) {
  const tone = onDark
    ? 'border-[var(--ink-border)] text-[var(--on-ink)] hover:bg-[var(--ink-raised)]'
    : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]';
  const on = pressed
    ? onDark
      ? 'bg-[var(--ink-raised)] border-[var(--brand-highlight)]'
      : 'bg-[var(--brand-soft)] border-[var(--brand)] text-[var(--brand)]'
    : '';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      className={`inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-[8px] border px-3 text-xs font-medium transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-45 sm:h-9 ${tone} ${on}`}
    >
      <span aria-hidden="true">{icon}</span>
      {label}
    </button>
  );
}

export function AtlasControls(p: AtlasControlsProps) {
  const icon = 'h-3.5 w-3.5';
  const is3d = p.mode === '3d';
  const modeOptions: { id: AtlasDisplayMode; label: string; icon: React.ReactNode; disabled?: boolean }[] = [
    { id: '3d', label: '3D', icon: <Box className={icon} />, disabled: !p.webgl },
    { id: 'list', label: 'List', icon: <List className={icon} /> },
    { id: 'timeline', label: 'Timeline', icon: <CalendarRange className={icon} /> },
  ];

  return (
    <div
      role="toolbar"
      aria-label="Scope Atlas controls"
      className="flex flex-wrap items-center justify-between gap-2"
    >
      {/* Primary views: 3D, List, Timeline */}
      <div
        role="group"
        aria-label="Primary views"
        className={`inline-flex rounded-[9px] border p-0.5 ${
          p.onDark
            ? 'border-[var(--ink-border)] bg-[var(--ink-raised)]'
            : 'border-[var(--border)] bg-[var(--bg-surface)]'
        }`}
      >
        {modeOptions.map((opt) => {
          const active = p.mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={opt.disabled}
              aria-pressed={active}
              onClick={() => p.onModeChange(opt.id)}
              className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-[7px] px-3 text-xs font-semibold transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-40 sm:h-8 ${
                active
                  ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                  : p.onDark
                  ? 'text-[var(--on-ink-muted)] hover:text-[var(--on-ink)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <span aria-hidden="true">{opt.icon}</span>
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Graph actions: Fit All, Focus, Connections, Expand */}
      {is3d ? (
        <div role="group" aria-label="Graph actions" className="flex flex-wrap items-center gap-1.5">
          <ToolButton onDark={p.onDark} label="Fit All" icon={<Maximize2 className={icon} />} onClick={p.onFit} />
          <ToolButton
            onDark={p.onDark}
            label="Focus"
            icon={<Crosshair className={icon} />}
            onClick={p.onFocus}
            disabled={!p.canFocus}
          />
          <ToolButton
            onDark={p.onDark}
            label="Connections"
            icon={<Waypoints className={icon} />}
            onClick={p.onToggleConnections}
            pressed={p.showConnections}
          />
          <ToolButton onDark={p.onDark} label="Expand" icon={<Expand className={icon} />} onClick={p.onExpandAll} />
          {p.onCollapseAll ? (
            <ToolButton onDark={p.onDark} label="Collapse" icon={<Minimize2 className={icon} />} onClick={p.onCollapseAll} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
