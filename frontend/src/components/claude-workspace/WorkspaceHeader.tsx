'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Box,
  Check,
  FileText,
  HelpCircle,
  Lock,
  MessageSquare,
  MoreVertical,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Plus,
} from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import type { ProjectSummary, ProjectType, WorkspaceProject } from '@/types/brief';

const PROJECT_TYPE_HEADINGS: Record<ProjectType, string> = {
  GENERAL: 'Website Scope',
  PORTFOLIO_BROCHURE: 'Portfolio / Brochure',
  ECOMMERCE: 'E-Commerce Store',
  BOOKING_SERVICE: 'Booking / Service',
  SAAS_WEB_APP: 'SaaS / Web App',
  CONTENT_CMS: 'Content / CMS',
};

function inferTaskHeading(title: string): string {
  const lower = title.toLowerCase();
  if (/shop|store|ecom|cart|bakery/.test(lower)) return 'E-Commerce Store';
  if (/book|appoint|salon|clinic|reserv/.test(lower)) return 'Booking / Service';
  if (/saas|app|dashboard|portal/.test(lower)) return 'SaaS / Web App';
  if (/blog|cms|magazine|docs/.test(lower)) return 'Content / CMS';
  if (/portfolio|agency|brochure|landing/.test(lower)) return 'Portfolio / Brochure';
  return 'Website Scope';
}

export interface WorkspaceHeaderProps {
  project: WorkspaceProject;
  projects: ProjectSummary[];
  activeChatId: string;
  onSelectChat: (chatId: string) => void;
  onCreateChat: (title: string) => Promise<void>;
  onCreateProject: () => Promise<void>;
  onSelectProject: (projectId: string) => void;
  isBriefOpen: boolean;
  onToggleBrief: () => void;
  onRenameProject: (nextTitle: string) => Promise<void>;
}

export function WorkspaceHeader({
  project,
  projects,
  activeChatId,
  onSelectChat,
  onCreateChat,
  onCreateProject,
  onSelectProject,
  isBriefOpen,
  onToggleBrief,
  onRenameProject,
}: WorkspaceHeaderProps) {
  const [editing, setEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(project.title);
  const [menuOpen, setMenuOpen] = useState(false);
  const [newChatMode, setNewChatMode] = useState(false);
  const [chatTitleDraft, setChatTitleDraft] = useState('');
  const [isCreatingChat, setIsCreatingChat] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const handleAddChat = async () => {
    const title = chatTitleDraft.trim() || `Follow-up #${project.chats.length + 1}`;
    setIsCreatingChat(true);
    try {
      await onCreateChat(title);
      setChatTitleDraft('');
      setNewChatMode(false);
    } finally {
      setIsCreatingChat(false);
    }
  };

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
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="Open projects and chats menu"
            title="Projects & Tasks"
            className={`inline-flex h-8 w-8 items-center justify-center rounded-[7px] transition-colors ${
              menuOpen
                ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MoreVertical className="h-4 w-4" aria-hidden="true" />
          </button>

          {menuOpen ? (
            <div
              role="menu"
              aria-label="Projects and chats"
              className="absolute left-0 top-10 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-2 shadow-lg"
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void onCreateProject();
                }}
                className="flex w-full items-center gap-2 rounded-[8px] bg-[var(--brand)] px-3 py-2 text-xs font-semibold text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>+ New Project / Task</span>
              </button>

              <div className="mt-2 max-h-[65vh] space-y-1.5 overflow-y-auto pr-0.5">
                {[
                  {
                    id: project.id,
                    title: project.title,
                    status: project.status,
                    heading:
                      PROJECT_TYPE_HEADINGS[project.briefData.projectType ?? 'GENERAL'] ??
                      inferTaskHeading(project.title),
                    isActive: true,
                  },
                  ...projects
                    .filter((p) => p.id !== project.id)
                    .map((p) => ({
                      id: p.id,
                      title: p.title,
                      status: p.status,
                      heading: inferTaskHeading(p.title),
                      isActive: false,
                    })),
                ].map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-[9px] border p-2 ${
                      item.isActive
                        ? 'border-[var(--brand)]/40 bg-[var(--bg-subtle)]/60'
                        : 'border-transparent hover:bg-[var(--bg-subtle)]/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        if (!item.isActive) onSelectProject(item.id);
                      }}
                      className="flex w-full items-start justify-between gap-2 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                          {item.heading}
                        </p>
                        <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                          {item.title}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${
                          item.status === 'locked' ? 'tier-confirmed' : 'tier-unclear'
                        }`}
                      >
                        {item.status === 'locked' ? 'Locked' : 'Draft'}
                      </span>
                    </button>

                    {item.isActive ? (
                      <div className="mt-2 space-y-1 border-t border-[var(--border)]/70 pt-2">
                        <div className="flex items-center justify-between px-1">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                            Chats ({project.chats.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => setNewChatMode((v) => !v)}
                            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--brand)] hover:underline"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            New Chat
                          </button>
                        </div>

                        {newChatMode ? (
                          <div className="flex items-center gap-1 px-1 pb-1">
                            <input
                              type="text"
                              value={chatTitleDraft}
                              onChange={(e) => setChatTitleDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleAddChat();
                                }
                              }}
                              placeholder="Chat title..."
                              className="h-7 flex-1 rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-primary)]"
                              autoFocus
                            />
                            <button
                              type="button"
                              disabled={isCreatingChat}
                              onClick={() => void handleAddChat()}
                              className="h-7 rounded-[6px] bg-[var(--brand)] px-2 text-[11px] font-medium text-[var(--on-brand)]"
                            >
                              Add
                            </button>
                          </div>
                        ) : null}

                        {project.chats.map((chat) => {
                          const isChatActive = chat.id === activeChatId;
                          return (
                            <button
                              key={chat.id}
                              type="button"
                              onClick={() => {
                                onSelectChat(chat.id);
                                setMenuOpen(false);
                              }}
                              className={`flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-xs transition-colors ${
                                isChatActive
                                  ? 'bg-[var(--brand-soft)] font-medium text-[var(--brand)]'
                                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <MessageSquare className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">{chat.title}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="mt-2 flex items-center justify-between border-t border-[var(--border)] pt-2 px-1 text-[11px] text-[var(--text-muted)]">
                <Link
                  href="/"
                  onClick={() => setMenuOpen(false)}
                  className="hover:text-[var(--text-primary)]"
                >
                  Overview
                </Link>
                <Link
                  href={`/workflow-3d?projectId=${project.id}`}
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex items-center gap-1 text-[var(--brand)] hover:underline"
                >
                  <Box className="h-3 w-3" aria-hidden="true" />
                  3D Workflow
                </Link>
              </div>
            </div>
          ) : null}
        </div>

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
