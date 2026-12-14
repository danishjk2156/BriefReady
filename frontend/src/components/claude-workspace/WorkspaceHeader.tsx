'use client';

import React, { useState } from 'react';
import {
  Check,
  FileText,
  HelpCircle,
  Lock,
  PanelLeft,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
} from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { computeWorkspaceMetrics } from '@/lib/workspaceMetrics';
import type { WorkspaceProject } from '@/types/brief';
import { WorkspaceGuidePopover } from './WorkspaceGuidePopover';

export interface WorkspaceHeaderProps {
  project: WorkspaceProject;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  isBriefOpen: boolean;
  onToggleBrief: () => void;
  onRenameProject: (nextTitle: string) => Promise<void>;
  isExplainMode?: boolean;
}

export function WorkspaceHeader({
  project,
  isSidebarOpen,
  onToggleSidebar,
  isBriefOpen,
  onToggleBrief,
  onRenameProject,
  isExplainMode = false,
}: WorkspaceHeaderProps) {
  const [editing, setEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(project.title);

  const metrics = computeWorkspaceMetrics(project);
  const bd = project.briefData.readinessBreakdown;
  const score = metrics.scopeReadiness;
  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);
  const formulaTooltip = metrics.readinessExplanation;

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
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--bg-surface)] px-4 sm:h-16 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-expanded={isSidebarOpen}
          aria-label="Toggle projects sidebar"
          title={isSidebarOpen ? 'Collapse Sidebar' : 'Open Sidebar'}
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
            isSidebarOpen
              ? 'border-[var(--brand)]/40 bg-[var(--brand-soft)] text-[var(--brand)]'
              : 'border-[var(--border)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
          }`}
        >
          <PanelLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <BrandMark
          href="/"
          ariaLabel="BriefReady Home"
          className="hidden shrink-0 sm:inline-flex"
        />

        <span className="hidden h-5 w-px bg-[var(--border)] sm:inline-block" aria-hidden="true" />

        {editing ? (
          <div className="flex min-w-0 items-center gap-1.5">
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
              className="h-9 w-52 rounded-[8px] border border-[var(--brand)] bg-[var(--bg-canvas)] px-3 font-sans text-[14px] font-semibold text-[var(--text-primary)] focus:outline-none sm:w-64"
              autoFocus
            />
            <button
              type="button"
              onClick={() => void commitRename()}
              aria-label="Save title"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] bg-[var(--brand)] text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-2">
            <h1
              title={project.title}
              className="max-w-[160px] truncate font-sans text-[15px] font-semibold leading-[1.3] tracking-[-0.015em] text-[var(--text-primary)] sm:max-w-[260px] md:max-w-[340px]"
            >
              {project.title}
            </h1>
            {!isLocked ? (
              <button
                type="button"
                aria-label="Rename project"
                title="Rename project"
                onClick={() => {
                  setTitleDraft(project.title);
                  setEditing(true);
                }}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
            <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--bg-canvas)] px-2.5 py-0.5 font-mono text-[11px] font-medium tracking-[0.04em] text-[var(--text-secondary)]">
              v{project.version}
            </span>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        {isLocked ? (
          <span
            data-explain="locked-baseline"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border px-3 font-mono text-[11.5px] font-semibold tier-confirmed"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Locked Baseline
          </span>
        ) : (
          <div
            data-explain="readiness"
            title={formulaTooltip}
            className={`hidden h-9 cursor-help items-center gap-1.5 rounded-full border px-3.5 font-sans text-[13px] font-medium tabular-nums tracking-[-0.01em] md:inline-flex ${
              score >= 85
                ? 'tier-confirmed'
                : bd?.cappedAt79
                  ? 'tier-danger'
                  : 'tier-unclear'
            }`}
          >
            <span>Scope Readiness · {score}%</span>
            <HelpCircle className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
          </div>
        )}

        <ThemeToggle size="sm" />

        <button
          type="button"
          data-explain="brief-toggle"
          onClick={onToggleBrief}
          aria-expanded={isBriefOpen}
          aria-controls="brief-artifact-panel"
          className={`inline-flex h-10 items-center gap-2 rounded-[10px] border px-3.5 font-sans text-[13.5px] font-medium tracking-[-0.01em] transition-colors ${
            isBriefOpen
              ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
              : 'border-[var(--border-strong)] bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
          }`}
        >
          {isBriefOpen ? (
            <PanelRightClose className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <PanelRightOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <FileText className="hidden h-4 w-4 shrink-0 sm:inline" aria-hidden="true" />
          <span>{isBriefOpen ? 'Hide Brief' : 'Brief'}</span>
        </button>

        <WorkspaceGuidePopover project={project} isExplainMode={isExplainMode} />
      </div>
    </header>
  );
}
