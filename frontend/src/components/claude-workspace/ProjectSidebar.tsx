'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Box,
  Check,
  ChevronDown,
  FileText,
  FolderOpen,
  Home,
  Lock,
  MessageSquare,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { partitionSidebarProjects } from '@/lib/workspaceMetrics';
import type { ProjectSummary, ProjectType, WorkspaceProject } from '@/types/brief';

const PROJECT_TYPE_HEADINGS: Record<ProjectType, string> = {
  GENERAL: 'Website Scope',
  PORTFOLIO_BROCHURE: 'Portfolio / Brochure',
  ECOMMERCE: 'E-Commerce Store',
  BOOKING_SERVICE: 'Booking / Service',
  SAAS_WEB_APP: 'SaaS / Web App',
  CONTENT_CMS: 'Content / CMS',
};

function inferHeading(title: string): string {
  const lower = title.toLowerCase();
  if (/shop|store|ecom|cart|bakery/.test(lower)) return 'E-Commerce Store';
  if (/book|appoint|salon|clinic|reserv/.test(lower)) return 'Booking / Service';
  if (/saas|app|dashboard|portal/.test(lower)) return 'SaaS / Web App';
  if (/blog|cms|magazine|docs/.test(lower)) return 'Content / CMS';
  if (/portfolio|agency|brochure|landing/.test(lower)) return 'Portfolio / Brochure';
  return 'Website Scope';
}

export interface ProjectSidebarProps {
  isOpen: boolean;
  projects: ProjectSummary[];
  activeProject: WorkspaceProject;
  activeChatId: string;
  onSelectChat: (chatId: string) => void;
  onCreateChat: (title: string) => Promise<void>;
  onCreateProject: () => Promise<void>;
  onOpenLiveBrief: () => void;
  onSelectProject: (projectId: string) => void;
  onRenameProject: (projectId: string, nextTitle: string) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
}

export function ProjectSidebar({
  isOpen,
  projects,
  activeProject,
  activeChatId,
  onSelectChat,
  onCreateChat,
  onCreateProject,
  onOpenLiveBrief,
  onSelectProject,
  onRenameProject,
  onDeleteProject,
}: ProjectSidebarProps) {
  const [newChatMode, setNewChatMode] = useState(false);
  const [chatTitleDraft, setChatTitleDraft] = useState('');
  const [isCreatingChat, setIsCreatingChat] = useState(false);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [draftsOpen, setDraftsOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [openMenuId]);

  const handleAddChat = async () => {
    const title = chatTitleDraft.trim() || `Follow-up #${activeProject.chats.length + 1}`;
    setIsCreatingChat(true);
    try {
      await onCreateChat(title);
      setChatTitleDraft('');
      setNewChatMode(false);
    } finally {
      setIsCreatingChat(false);
    }
  };

  const commitRename = async (projectId: string, currentTitle: string) => {
    const trimmed = renameDraft.trim();
    setRenamingId(null);
    if (!trimmed || trimmed === currentTitle) return;
    await onRenameProject(projectId, trimmed);
  };

  const { activeProjects: otherActiveProjects, emptyDrafts } = partitionSidebarProjects(
    projects,
    activeProject.id
  );

  const primaryProjects = [
    {
      id: activeProject.id,
      title: activeProject.title,
      status: activeProject.status,
      readinessScore: activeProject.briefData.readinessBreakdown?.finalScore ?? 0,
      heading:
        PROJECT_TYPE_HEADINGS[activeProject.briefData.projectType ?? 'GENERAL'] ??
        inferHeading(activeProject.title),
      isActive: true,
    },
    ...otherActiveProjects.map((p) => ({
      id: p.id,
      title: p.title,
      status: p.status,
      readinessScore: p.readinessScore,
      heading: inferHeading(p.title),
      isActive: false,
    })),
  ];

  const draftProjects = emptyDrafts.map((p, idx) => ({
    id: p.id,
    title: p.title,
    displayLabel: `Empty draft #${idx + 1}`,
    status: p.status,
    readinessScore: p.readinessScore,
    heading: 'Draft',
    updatedAt: p.updatedAt,
    isActive: false,
  }));

  return (
    <aside
      aria-label="Projects and chats"
      className={`fixed inset-y-[44px] left-0 z-30 flex shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-canvas)] transition-all duration-300 ease-in-out lg:static lg:inset-auto lg:bg-[var(--bg-subtle)]/35 ${
        isOpen
          ? 'w-[224px] translate-x-0 opacity-100'
          : 'w-0 -translate-x-full overflow-hidden border-r-0 opacity-0 pointer-events-none'
      }`}
    >
      <div className="p-2.5">
        <Button
          size="sm"
          className="h-8 w-full text-xs"
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          onClick={() => void onCreateProject()}
        >
          New Project
        </Button>
      </div>

      <div ref={menuContainerRef} className="flex-1 space-y-1.5 overflow-y-auto px-2 pb-4">
        <div className="flex items-center justify-between px-2 pt-1.5 pb-0.5">
          <span className="font-sans text-[11px] font-semibold tracking-[0.01em] text-[var(--text-muted)]">
            Projects
          </span>
          <span className="font-sans text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
            {primaryProjects.length}
          </span>
        </div>

        {primaryProjects.map((proj) => {
          const isRenaming = renamingId === proj.id;
          const isMenuOpen = openMenuId === proj.id;

          return (
            <div
              key={proj.id}
              className={`rounded-[9px] transition-colors ${
                proj.isActive
                  ? 'border border-[var(--border)] bg-[var(--bg-surface)] p-2'
                  : 'border border-transparent px-2 py-1.5 hover:bg-[var(--bg-surface)]/80'
              }`}
            >
              <div className="group relative flex items-start justify-between gap-1.5">
                {isRenaming ? (
                  <div className="flex flex-1 items-center gap-1">
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void commitRename(proj.id, proj.title);
                        } else if (e.key === 'Escape') {
                          setRenamingId(null);
                        }
                      }}
                      className="h-7 flex-1 rounded-[6px] border border-[var(--brand)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)]"
                      autoFocus
                    />
                    <button
                      type="button"
                      aria-label="Save project name"
                      onClick={() => void commitRename(proj.id, proj.title)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[var(--brand)] text-[var(--on-brand)]"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (!proj.isActive) onSelectProject(proj.id);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate font-sans text-[10.5px] font-medium text-[var(--text-muted)]">
                        {proj.heading}
                      </p>
                      <p
                        className={`truncate font-sans text-[12.5px] tracking-[-0.01em] ${
                          proj.isActive
                            ? 'font-semibold text-[var(--text-primary)]'
                            : 'font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {proj.title}
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        {proj.status === 'locked' ? (
                          <Lock className="h-3 w-3 text-[var(--brand)]" aria-label="Locked" />
                        ) : (
                          `${proj.readinessScore}%`
                        )}
                      </span>

                      <button
                        type="button"
                        aria-label={`Actions for ${proj.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId(isMenuOpen ? null : proj.id);
                        }}
                        className={`inline-flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] transition-opacity hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] ${
                          isMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                        }`}
                      >
                        <MoreVertical className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </>
                )}

                {isMenuOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 top-7 z-40 w-32 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-1 shadow-md"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuId(null);
                        setRenameDraft(proj.title);
                        setRenamingId(proj.id);
                      }}
                      className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      Rename
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuId(null);
                        void onDeleteProject(proj.id);
                      }}
                      className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-xs text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                ) : null}
              </div>

              {/* Active Project Only: Live Brief + Chats */}
              {proj.isActive ? (
                <div className="mt-2 space-y-2 border-t border-[var(--border)]/70 pt-2">
                  <button
                    type="button"
                    onClick={onOpenLiveBrief}
                    className="flex w-full items-center justify-between gap-2 rounded-[7px] border border-[var(--border)] bg-[var(--brand-soft)]/50 px-2 py-1.5 text-left text-xs font-medium text-[var(--brand)] transition-colors hover:bg-[var(--brand-soft)]"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Live Brief (.docx)</span>
                    </span>
                    <span className="font-mono text-[10px]">v{activeProject.version}</span>
                  </button>

                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between px-1 pb-0.5">
                      <span className="font-sans text-[11px] font-medium text-[var(--text-muted)]">
                        Chats ({activeProject.chats.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setNewChatMode((v) => !v)}
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--brand)] hover:underline"
                      >
                        <Plus className="h-3 w-3" />
                        New Chat
                      </button>
                    </div>

                    {newChatMode ? (
                      <div className="flex gap-1 pb-1">
                        <input
                          type="text"
                          value={chatTitleDraft}
                          onChange={(e) => setChatTitleDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleAddChat();
                            } else if (e.key === 'Escape') {
                              setNewChatMode(false);
                            }
                          }}
                          placeholder="e.g., WhatsApp Reply"
                          className="h-7 flex-1 rounded-[6px] border border-[var(--brand)] bg-[var(--bg-canvas)] px-2 text-xs"
                          autoFocus
                        />
                        <Button
                          size="sm"
                          isLoading={isCreatingChat}
                          onClick={() => void handleAddChat()}
                          className="h-7 px-2 text-xs"
                        >
                          Add
                        </Button>
                      </div>
                    ) : null}

                    {activeProject.chats.map((chat) => {
                      const selected = chat.id === activeChatId;
                      return (
                        <button
                          key={chat.id}
                          type="button"
                          onClick={() => onSelectChat(chat.id)}
                          className={`flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-xs transition-colors ${
                            selected
                              ? 'bg-[var(--bg-subtle)] font-medium text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <MessageSquare className="h-3 w-3 shrink-0 opacity-70" />
                          <span className="truncate">{chat.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}

        {/* Collapsible Empty Drafts Section (Preserves All Records Without Clutter) */}
        {draftProjects.length > 0 ? (
          <div className="mt-3 border-t border-[var(--border)] pt-2.5">
            <button
              type="button"
              aria-expanded={draftsOpen}
              onClick={() => setDraftsOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-2 rounded-[7px] px-2 py-1.5 text-left font-sans text-[11.5px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Drafts ({draftProjects.length})
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${draftsOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>

            {draftsOpen ? (
              <div className="mt-1 space-y-1">
                {draftProjects.map((draft) => (
                  <div
                    key={draft.id}
                    className="group flex items-center justify-between gap-1.5 rounded-[7px] px-2 py-1.5 hover:bg-[var(--bg-surface)]/80"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProject(draft.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                        {draft.displayLabel}
                      </p>
                      <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                        {draft.updatedAt
                          ? `Updated ${new Date(draft.updatedAt).toLocaleDateString()}`
                          : 'Not yet audited'}
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${draft.displayLabel}`}
                      onClick={() => void onDeleteProject(draft.id)}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Bottom Utility Links */}
      <div className="flex items-center justify-between border-t border-[var(--border)] px-3 py-2 text-xs">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <Home className="h-3.5 w-3.5" />
          Overview
        </Link>
        <Link
          href={`/workflow-3d?projectId=${activeProject.id}`}
          className="inline-flex items-center gap-1 text-[var(--brand)] hover:underline"
        >
          <Box className="h-3.5 w-3.5" />
          3D Atlas
        </Link>
      </div>
    </aside>
  );
}
