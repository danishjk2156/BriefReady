'use client';

import React, { useState } from 'react';
import {
  Check,
  FileText,
  HelpCircle,
  Lock,
  MoreVertical,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
} from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import type { WorkspaceProject } from '@/types/brief';

export interface WorkspaceHeaderProps {
  project: WorkspaceProject;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  isBriefOpen: boolean;
  onToggleBrief: () => void;
  onRenameProject: (nextTitle: string) => Promise<void>;
}

export function WorkspaceHeader({
  project,
  isSidebarOpen,
  onToggleSidebar,
  isBriefOpen,
  onToggleBrief,
  onRenameProject,
}: WorkspaceHeaderProps) {
  const [editing, setEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(project.title);

  const bd = project.briefData.readinessBreakdown;
  const score = bd?.finalScore ?? 0;
  const openCrit = bd?.openCriticalCount ?? 0;
  const openWarn = bd?.openWarningCount ?? 0;
  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);

  const formulaTooltip = bd
    ? `Readiness v2 = ${bd.confirmedCount} ÷ (${bd.confirmedCount} + ${bd.unclearCount} + ${bd.missingCount}) × 100 = ${bd.basePercent}%${
        openCrit > 0 ? ` − ${15 * openCrit}% crit` : ''
      }${openWarn > 0 ? ` − ${5 * openWarn}% warn` : ''} = ${bd.finalScore}%${
        bd.cappedAt79 ? ' (capped at 79% while critical collisions remain open)' : ''
      }`
    : 'Readiness score starts once scope items are extracted.';

  const commitRename = async () => {
    const trimmed = titleDraft.trim();
    if (!trimmed || trimmed === project.title) {
      setEditing(false);
      return;
    }
    await onRenameProject(trimmed);
    setEditing(false);
  };

  return (
    <header className="sticky top-0 z-30 flex h-11 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg-canvas)] px-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-expanded={isSidebarOpen}
          aria-label="Toggle projects sidebar"
          title="Toggle Projects Sidebar"
          className={`inline-flex h-8 w-8 items-center justify-center rounded-[7px] transition-colors ${
            isSidebarOpen
              ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
          }`}
        >
          <MoreVertical className="h-4 w-4" aria-hidden="true" />
        </button>

        <BrandMark
          href="/"
          ariaLabel="BriefReady Overview"
          className="hidden opacity-85 hover:opacity-100 sm:inline-flex"
        />
        <span className="hidden text-[var(--border-strong)] sm:inline">/</span>

        {editing ? (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void commitRename();
                } else if (e.key === 'Escape') {
                  setEditing(false);
                }
              }}
              className="h-7 w-48 rounded-[6px] border border-[var(--brand)] bg-[var(--bg-surface)] px-2 text-sm font-semibold text-[var(--text-primary)]"
              autoFocus
            />
            <button
              type="button"
              onClick={() => void commitRename()}
              aria-label="Save title"
              className="inline-flex h-7 items-center rounded-[6px] bg-[var(--brand)] px-2 text-xs text-[var(--on-brand)]"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-1.5">
            <h1 className="truncate text-sm font-medium text-[var(--text-primary)]">
              {project.title}
            </h1>
            {!isLocked ? (
              <button
                type="button"
                aria-label="Rename project"
                onClick={() => {
                  setTitleDraft(project.title);
                  setEditing(true);
                }}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <Pencil className="h-3 w-3" />
              </button>
            ) : null}
            <span className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
              v{project.version}
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        {isLocked ? (
          <span className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tier-confirmed">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Locked
          </span>
        ) : (
          <div
            title={formulaTooltip}
            className={`inline-flex cursor-help items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs font-semibold ${
              score >= 85
                ? 'tier-confirmed'
                : bd?.cappedAt79
                  ? 'tier-danger'
                  : 'tier-unclear'
            }`}
          >
            <span>{score}% ready</span>
            <HelpCircle className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
          </div>
        )}

        <ThemeToggle />

        <button
          type="button"
          onClick={onToggleBrief}
          aria-expanded={isBriefOpen}
          aria-controls="brief-artifact-panel"
          className={`inline-flex h-8 items-center gap-1.5 rounded-[8px] border px-2.5 text-xs font-semibold transition-colors ${
            isBriefOpen
              ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
              : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand)]'
          }`}
        >
          {isBriefOpen ? (
            <PanelRightClose className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <PanelRightOpen className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <FileText className="hidden h-3.5 w-3.5 sm:inline" aria-hidden="true" />
          <span>{isBriefOpen ? 'Hide Brief' : 'Brief'}</span>
        </button>
      </div>
    </header>
  );
}
