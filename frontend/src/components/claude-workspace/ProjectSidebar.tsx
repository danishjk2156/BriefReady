'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Box,
  Check,
  ChevronDown,
  FileText,
  FolderOpen,
  LayoutGrid,
  Link2,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { partitionSidebarProjects } from '@/lib/workspaceMetrics';
import type { AuthUser, ProjectSummary, WorkspaceProject } from '@/types/brief';

export interface ProjectSidebarProps {
  isOpen: boolean;
  projects: ProjectSummary[];
  activeProject: WorkspaceProject;
  activeChatId: string;
  authUser?: AuthUser | null;
  onOpenAuthModal?: () => void;
  onSignOut?: () => Promise<void> | void;
  onSignOutAll?: () => Promise<void> | void;
  onSelectChat: (chatId: string) => void;
  onCopyChatLink?: (chatId: string) => void;
  onCreateChat: (title: string) => Promise<void>;
  onCreateProject: () => Promise<void>;
  onOpenLiveBrief: () => void;
  onSelectProject: (projectId: string) => void;
  onRenameProject: (projectId: string, nextTitle: string) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  footerTopSlot?: React.ReactNode;
}

export function ProjectSidebar({
  isOpen,
  projects,
  activeProject,
  activeChatId,
  authUser,
  onOpenAuthModal,
  onSignOut,
  onSignOutAll,
  onSelectChat,
  onCopyChatLink,
  onCreateChat,
  onCreateProject,
  onOpenLiveBrief,
  onSelectProject,
  onRenameProject,
  onDeleteProject,
  footerTopSlot,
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
      isActive: true,
    },
    ...otherActiveProjects.map((p) => ({
      id: p.id,
      title: p.title,
      status: p.status,
      readinessScore: p.readinessScore,
      isActive: false,
    })),
  ];

  const draftProjects = emptyDrafts.map((p, idx) => ({
    id: p.id,
    title: p.title,
    displayLabel: `Untitled draft #${idx + 1}`,
    updatedAt: p.updatedAt,
  }));

  return (
    <aside
      aria-label="Workspace navigation"
      className={`fixed inset-y-[56px] left-0 z-30 flex shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-canvas)] transition-all duration-200 ease-out sm:inset-y-[64px] lg:static lg:inset-auto lg:bg-[var(--bg-canvas)] ${
        isOpen
          ? 'w-[228px] translate-x-0 opacity-100'
          : 'pointer-events-none w-0 -translate-x-full overflow-hidden border-r-0 opacity-0'
      }`}
    >
      {/* Top Action: Clean Flat + New Project */}
      <div className="px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={() => void onCreateProject()}
          className="flex h-8 w-full items-center gap-2 rounded-[8px] border border-[var(--border)] bg-transparent px-2.5 font-sans text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--brand)] hover:bg-[var(--bg-surface)]"
        >
          <Plus className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
          <span>New Project</span>
        </button>
      </div>

      {/* Flat Vertical List */}
      <div ref={menuContainerRef} className="flex-1 space-y-4 overflow-y-auto px-2.5 py-2">
        <section aria-label="Projects" className="space-y-0.5">
          <p className="px-2 pb-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-muted)]">
            Projects
          </p>

          {primaryProjects.map((proj) => {
            const isRenaming = renamingId === proj.id;
            const isMenuOpen = openMenuId === proj.id;

            return (
              <div key={proj.id} className="space-y-0.5">
                <div
                  className={`group relative flex items-center justify-between gap-1.5 rounded-[8px] px-2 py-1.5 transition-colors ${
                    proj.isActive
                      ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--text-primary)]'
                  }`}
                >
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
                        className="h-7 flex-1 rounded-[6px] border border-[var(--brand)] bg-[var(--bg-surface)] px-2 font-sans text-xs text-[var(--text-primary)] focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        aria-label="Save project name"
                        onClick={() => void commitRename(proj.id, proj.title)}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-[var(--brand)] text-[var(--on-brand)]"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        title={proj.title}
                        onClick={() => {
                          if (!proj.isActive) onSelectProject(proj.id);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p
                          className={`truncate font-sans text-[12.5px] leading-snug ${
                            proj.isActive ? 'font-semibold text-[var(--text-primary)]' : 'font-medium'
                          }`}
                        >
                          {proj.title}
                        </p>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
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
                          className={`inline-flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] transition-opacity hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] ${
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
                      className="absolute right-1 top-8 z-40 w-32 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-1 shadow-[var(--shadow-float)]"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          setRenameDraft(proj.title);
                          setRenamingId(proj.id);
                        }}
                        className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left font-sans text-xs text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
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
                        className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left font-sans text-xs text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        Delete
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Active Project Only: Pinned Live Brief + Flat Chats */}
                {proj.isActive ? (
                  <div className="ml-2.5 space-y-1 border-l border-[var(--border)] pl-2.5 py-1">
                    <button
                      type="button"
                      data-explain="live-brief-link"
                      onClick={onOpenLiveBrief}
                      className="flex w-full items-center justify-between gap-2 rounded-[6px] px-2 py-1 text-left font-sans text-xs font-medium text-[var(--brand)] transition-colors hover:bg-[var(--brand-soft)]"
                    >
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">Live Brief (.docx)</span>
                      </span>
                      <span className="font-mono text-[10px]">v{activeProject.version}</span>
                    </button>

                    <div className="space-y-0.5 pt-0.5">
                      <div className="flex items-center justify-between px-2 py-0.5">
                        <span className="font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
                          Chats
                        </span>
                        <button
                          type="button"
                          onClick={() => setNewChatMode((v) => !v)}
                          className="inline-flex items-center gap-0.5 font-sans text-[11px] font-medium text-[var(--brand)] hover:underline"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          New Chat
                        </button>
                      </div>

                      {newChatMode ? (
                        <div className="flex gap-1 px-1 pb-1">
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
                            placeholder="Chat title…"
                            className="h-7 flex-1 rounded-[6px] border border-[var(--brand)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-primary)] focus:outline-none"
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

                      {activeProject.chats.map((chat) => {
                        const selected = chat.id === activeChatId;
                        return (
                          <div key={chat.id} className="group/chat flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onSelectChat(chat.id)}
                              className={`flex min-w-0 flex-1 items-center gap-2 rounded-[6px] px-2 py-1 text-left font-sans text-xs transition-colors ${
                                selected
                                  ? 'bg-[var(--bg-subtle)] font-semibold text-[var(--text-primary)]'
                                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/50 hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <MessageSquare className="h-3 w-3 shrink-0 opacity-65" aria-hidden="true" />
                              <span className="truncate">{chat.title}</span>
                            </button>
                            {onCopyChatLink ? (
                              <button
                                type="button"
                                title="Copy chat link"
                                aria-label={`Copy link to ${chat.title}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onCopyChatLink(chat.id);
                                }}
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-subtle)] hover:text-[var(--brand)] group-hover/chat:opacity-100 focus:opacity-100"
                              >
                                <Link2 className="h-3 w-3" aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </section>

        {/* Collapsible Empty Drafts */}
        {draftProjects.length > 0 ? (
          <section aria-label="Drafts" className="pt-1">
            <button
              type="button"
              aria-expanded={draftsOpen}
              onClick={() => setDraftsOpen((v) => !v)}
              className="flex h-7 w-full items-center justify-between gap-2 rounded-[6px] px-2 text-left font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <FolderOpen className="h-3 w-3" aria-hidden="true" />
                Drafts ({draftProjects.length})
              </span>
              <ChevronDown
                className={`h-3 w-3 transition-transform ${draftsOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>

            {draftsOpen ? (
              <div className="mt-1 space-y-0.5">
                {draftProjects.map((draft) => (
                  <div
                    key={draft.id}
                    className="group flex items-center justify-between gap-1 rounded-[6px] px-2 py-1 hover:bg-[var(--bg-subtle)]/60"
                  >
                    <button
                      type="button"
                      title={draft.title}
                      onClick={() => onSelectProject(draft.id)}
                      className="min-w-0 flex-1 text-left font-sans text-xs text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]"
                    >
                      <span className="block truncate">{draft.displayLabel}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${draft.displayLabel}`}
                      onClick={() => void onDeleteProject(draft.id)}
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--danger)] group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}
      </div>

      {footerTopSlot ? (
        <div className="border-t border-[var(--border)] px-2.5 py-2">{footerTopSlot}</div>
      ) : null}

      {/* Cross-Device Account Strip */}
      {onOpenAuthModal ? (
        <div className="border-t border-[var(--border)] px-3 py-2">
          {authUser ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-sans text-xs font-medium text-[var(--text-primary)]">
                    {authUser.name}
                  </p>
                  <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                    {authUser.email}
                  </p>
                </div>
                {onSignOut ? (
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    title="Sign out"
                    aria-label="Sign out"
                    className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border border-[var(--border)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    <LogOut className="h-3 w-3" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                ) : null}
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5 text-[10.5px]">
                <a
                  href="/login?next=%2Fworkspace"
                  className="text-[var(--text-muted)] hover:text-[var(--brand)] hover:underline"
                >
                  Change Password / Sessions
                </a>
                {onSignOutAll ? (
                  <button
                    type="button"
                    onClick={() => void onSignOutAll()}
                    className="text-[var(--text-muted)] hover:text-[var(--danger)] hover:underline"
                  >
                    Sign out all devices
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-left font-sans text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <LogIn className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
              <span className="truncate">Sign in / Save across devices</span>
            </button>
          )}
        </div>
      ) : null}

      {/* Minimal Footer */}
      <nav
        aria-label="Workspace destinations"
        className="flex items-center justify-between border-t border-[var(--border)] px-3 py-2 text-xs"
      >
        <Link
          href="/workspace"
          className="inline-flex items-center gap-1.5 font-sans text-xs text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
        >
          <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
          Overview
        </Link>
        <Link
          href={`/workflow-3d?projectId=${activeProject.id}`}
          className="inline-flex items-center gap-1 font-sans text-xs font-medium text-[var(--brand)] hover:underline"
        >
          <Box className="h-3.5 w-3.5" aria-hidden="true" />
          Scope Atlas
        </Link>
      </nav>
    </aside>
  );
}
