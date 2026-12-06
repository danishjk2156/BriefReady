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
  if (/shop|store|ecom|cart|bakery|boutique/.test(lower)) return 'E-Commerce Store';
  if (/book|appoint|salon|clinic|reserv|gym/.test(lower)) return 'Booking / Service';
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

  const activeIsUntitledEmpty =
    activeProject.briefData.items.length === 0 &&
    activeProject.title.trim().toLowerCase() === 'untitled scope brief';

  const primaryProjects = [
    {
      id: activeProject.id,
      title: activeProject.title,
      status: activeProject.status,
      readinessScore: activeProject.briefData.readinessBreakdown?.finalScore ?? 0,
      heading: activeIsUntitledEmpty
        ? 'New Draft'
        : PROJECT_TYPE_HEADINGS[activeProject.briefData.projectType ?? 'GENERAL'] ??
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
    displayLabel: `Untitled draft #${idx + 1}`,
    status: p.status,
    readinessScore: p.readinessScore,
    updatedAt: p.updatedAt,
  }));

  return (
    <aside
      aria-label="Workspace navigation"
      className={`fixed inset-y-[56px] left-0 z-30 flex shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-canvas)] transition-all duration-300 ease-in-out sm:inset-y-[64px] lg:static lg:inset-auto lg:bg-[var(--bg-subtle)]/40 ${
        isOpen
          ? 'w-[252px] translate-x-0 opacity-100'
          : 'pointer-events-none w-0 -translate-x-full overflow-hidden border-r-0 opacity-0'
      }`}
    >
      {/* Primary Sidebar Action */}
      <div className="p-4 pb-3">
        <Button
          variant="appPrimary"
          size="md"
          className="w-full"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => void onCreateProject()}
        >
          New Project
        </Button>
      </div>

      {/* Structured Scrollable Navigation */}
      <div ref={menuContainerRef} className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {/* Active Projects Section */}
        <section aria-label="Active Projects" className="space-y-1.5">
          <div className="flex items-center justify-between px-2 pb-1">
            <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Active Projects
            </span>
            <span className="font-mono text-[10.5px] font-medium tabular-nums text-[var(--text-muted)]">
              {primaryProjects.length}
            </span>
          </div>

          {primaryProjects.map((proj) => {
            const isRenaming = renamingId === proj.id;
            const isMenuOpen = openMenuId === proj.id;

            return (
              <div
                key={proj.id}
                className={`rounded-[10px] transition-colors ${
                  proj.isActive
                    ? 'border border-[var(--border)] border-l-[3px] border-l-[var(--brand)] bg-[var(--bg-surface)] p-2.5 shadow-[0_2px_10px_rgba(36,26,23,0.05)]'
                    : 'border border-transparent px-2.5 py-2 hover:bg-[var(--bg-surface)]/80'
                }`}
              >
                <div className="group relative flex items-center justify-between gap-2">
                  {isRenaming ? (
                    <div className="flex flex-1 items-center gap-1.5">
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
                        className="h-8 flex-1 rounded-[7px] border border-[var(--brand)] bg-[var(--bg-canvas)] px-2 font-sans text-[12.5px] text-[var(--text-primary)] focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        aria-label="Save project name"
                        onClick={() => void commitRename(proj.id, proj.title)}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] bg-[var(--brand)] text-[var(--on-brand)]"
                      >
                        <Check className="h-3.5 w-3.5" />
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
                        <p className="truncate font-sans text-[11px] font-medium text-[var(--text-muted)]">
                          {proj.heading}
                        </p>
                        <p
                          className={`mt-0.5 truncate font-sans text-[13px] leading-[1.35] tracking-[-0.01em] ${
                            proj.isActive
                              ? 'font-semibold text-[var(--text-primary)]'
                              : 'font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {proj.title}
                        </p>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[10.5px] font-medium tabular-nums text-[var(--text-secondary)]">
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
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] transition-opacity hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] ${
                            isMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                          }`}
                        >
                          <MoreVertical className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </>
                  )}

                  {isMenuOpen ? (
                    <div
                      role="menu"
                      className="absolute right-0 top-8 z-40 w-36 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] p-1 shadow-[var(--shadow-float)]"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          setRenameDraft(proj.title);
                          setRenamingId(proj.id);
                        }}
                        className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-2 text-left font-sans text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Rename
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          void onDeleteProject(proj.id);
                        }}
                        className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-2 text-left font-sans text-[12.5px] font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Selected Project: Live Scope Brief + Recent Chats */}
                {proj.isActive ? (
                  <div className="mt-3 space-y-2.5 border-t border-[var(--border)]/70 pt-2.5">
                    <button
                      type="button"
                      onClick={onOpenLiveBrief}
                      className="flex h-9 w-full items-center justify-between gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--brand-soft)]/55 px-2.5 text-left font-sans text-[12.5px] font-medium text-[var(--brand)] transition-colors hover:bg-[var(--brand-soft)]"
                    >
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">Live Scope Brief</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10.5px]">v{activeProject.version}</span>
                    </button>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between px-1 pb-0.5">
                        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-muted)]">
                          Recent Chats ({activeProject.chats.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setNewChatMode((v) => !v)}
                          className="inline-flex items-center gap-0.5 font-sans text-[11.5px] font-medium text-[var(--brand)] hover:underline"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          New
                        </button>
                      </div>

                      {newChatMode ? (
                        <div className="flex gap-1.5 pb-1">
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
                            className="h-8 flex-1 rounded-[7px] border border-[var(--brand)] bg-[var(--bg-canvas)] px-2 font-sans text-[12px]"
                            autoFocus
                          />
                          <Button
                            size="sm"
                            isLoading={isCreatingChat}
                            onClick={() => void handleAddChat()}
                            className="h-8 px-2.5 text-xs"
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
                            className={`flex h-8 w-full items-center gap-2 rounded-[7px] px-2.5 text-left font-sans text-[12.5px] transition-colors ${
                              selected
                                ? 'bg-[var(--bg-subtle)] font-semibold text-[var(--text-primary)]'
                                : 'font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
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
        </section>

        {/* Collapsible Drafts Section (Groups Empty Drafts Cleanly Without Deleting Data) */}
        {draftProjects.length > 0 ? (
          <section aria-label="Drafts" className="border-t border-[var(--border)] pt-3">
            <button
              type="button"
              aria-expanded={draftsOpen}
              onClick={() => setDraftsOpen((v) => !v)}
              className="flex h-9 w-full items-center justify-between gap-2 rounded-[8px] px-2 text-left font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              <span className="inline-flex items-center gap-2">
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
                    className="group flex h-10 items-center justify-between gap-2 rounded-[8px] px-2.5 hover:bg-[var(--bg-surface)]/80"
                  >
                    <button
                      type="button"
                      title={draft.title}
                      onClick={() => onSelectProject(draft.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate font-sans text-[12.5px] font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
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
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}
      </div>

      {/* Bottom Utility Navigation: Overview + Scope Atlas */}
      <nav
        aria-label="Workspace destinations"
        className="grid grid-cols-2 gap-1.5 border-t border-[var(--border)] bg-[var(--bg-surface)]/60 p-3"
      >
        <Link
          href="/workspace"
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[8px] font-sans text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
          Overview
        </Link>
        <Link
          href={`/workflow-3d?projectId=${activeProject.id}`}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[8px] font-sans text-[12.5px] font-medium text-[var(--brand)] transition-colors hover:bg-[var(--brand-soft)]"
        >
          <Box className="h-3.5 w-3.5" aria-hidden="true" />
          Scope Atlas
        </Link>
      </nav>
    </aside>
  );
}
