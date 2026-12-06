'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  FileText,
  Home,
  Lock,
  MessageSquare,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { ProjectSummary, WorkspaceProject } from '@/types/brief';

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
}: ProjectSidebarProps) {
  const [newChatMode, setNewChatMode] = useState(false);
  const [chatTitleDraft, setChatTitleDraft] = useState('');
  const [isCreatingChat, setIsCreatingChat] = useState(false);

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

  return (
    <aside
      aria-label="Projects and chats"
      className={`flex shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-subtle)]/35 transition-all duration-300 ease-in-out ${
        isOpen
          ? 'w-[232px] translate-x-0 opacity-100'
          : 'w-0 -translate-x-full overflow-hidden border-r-0 opacity-0 pointer-events-none'
      }`}
    >
      <div className="p-3">
        <Button
          size="sm"
          className="w-full"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => void onCreateProject()}
        >
          New Project
        </Button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-2.5 pb-4">
        {/* Active Project Section */}
        <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] p-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="truncate text-xs font-bold text-[var(--text-primary)]">
              {activeProject.title}
            </span>
            {activeProject.status === 'locked' ? (
              <Lock className="h-3 w-3 shrink-0 text-[var(--brand)]" aria-label="Locked" />
            ) : null}
          </div>

          {/* Pinned Single Live Brief */}
          <button
            type="button"
            onClick={onOpenLiveBrief}
            className="mt-2 flex w-full items-center justify-between gap-2 rounded-[7px] border border-[var(--border)] bg-[var(--brand-soft)]/50 px-2.5 py-1.5 text-left text-xs font-semibold text-[var(--brand)] transition-colors hover:bg-[var(--brand-soft)]"
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Live Brief (.docx)</span>
            </span>
            <span className="font-mono text-[10px]">v{activeProject.version}</span>
          </button>

          {/* Unlimited Chats inside this Project */}
          <div className="mt-2.5 space-y-1">
            <div className="flex items-center justify-between px-1">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Chats ({activeProject.chats.length})
              </span>
              <button
                type="button"
                onClick={() => setNewChatMode((v) => !v)}
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--brand)] hover:underline"
              >
                <Plus className="h-3 w-3" />
                New Chat
              </button>
            </div>

            {newChatMode ? (
              <div className="flex gap-1 pt-1">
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
                  className="h-7 flex-1 rounded-[6px] border border-[var(--brand)] bg-[var(--bg-surface)] px-2 text-xs"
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
                  className={`flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs transition-colors ${
                    selected
                      ? 'bg-[var(--bg-subtle)] font-semibold text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--text-primary)]'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-70" />
                  <span className="truncate">{chat.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Other Projects */}
        {projects.filter((p) => p.id !== activeProject.id).length > 0 ? (
          <div className="space-y-1 px-1">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Other Projects
            </p>
            {projects
              .filter((p) => p.id !== activeProject.id)
              .map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => onSelectProject(proj.id)}
                  className="flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                >
                  <span className="truncate font-medium">{proj.title}</span>
                  <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                    v{proj.version} · {proj.readinessScore}%
                  </span>
                </button>
              ))}
          </div>
        ) : null}
      </div>

      {/* Bottom Utility Link */}
      <div className="border-t border-[var(--border)] p-2.5 text-xs">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
        >
          <Home className="h-3.5 w-3.5" />
          Overview
        </Link>
      </div>
    </aside>
  );
}
