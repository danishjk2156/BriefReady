'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Loader2, Trash2, UserPlus, Users } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/apiClient';
import { copyToClipboard } from '@/lib/clipboard';
import type { ProjectCollaborator } from '@/types/brief';

export interface CollaboratorsPopoverProps {
  projectId: string;
  currentUserId?: string | null;
  collaboratorsRevision?: number;
  onOpenAuthModal?: () => void;
  compact?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function CollaboratorsPopover({
  projectId,
  currentUserId,
  collaboratorsRevision = 0,
  onOpenAuthModal,
  compact = false,
}: CollaboratorsPopoverProps) {
  const { showToast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [collaborators, setCollaborators] = useState<ProjectCollaborator[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [isGuestProject, setIsGuestProject] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('editor');
  const [isGeneratingInvite, setIsGeneratingInvite] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  const fetchCollaborators = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await apiClient.listProjectCollaborators(projectId);
      setCollaborators(res.collaborators);
      setCanManage(res.canManage);
      setIsGuestProject(res.isGuestProject);
    } catch {
      // ignore transient errors
    } finally {
      setIsLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void fetchCollaborators();
  }, [fetchCollaborators, collaboratorsRevision, currentUserId]);

  useEffect(() => {
    if (isOpen) {
      void fetchCollaborators();
    } else {
      setConfirmRemoveId(null);
    }
  }, [isOpen, fetchCollaborators]);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [isOpen]);

  const handleGenerateInvite = async () => {
    setIsGeneratingInvite(true);
    try {
      const inv = await apiClient.createCollaboratorInvite(projectId, inviteRole);
      setInviteUrl(inv.url);
      if (await copyToClipboard(inv.url)) {
        setCopiedInvite(true);
        window.setTimeout(() => setCopiedInvite(false), 1800);
      }
      showToast('7-day collaborator invite link copied!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create invite link.', 'error');
    } finally {
      setIsGeneratingInvite(false);
    }
  };

  const handleRemove = async (userId: string) => {
    const previous = collaborators;
    setRemovingId(userId);
    setCollaborators((prev) => prev.filter((c) => c.userId !== userId));
    setConfirmRemoveId(null);
    try {
      await apiClient.removeProjectCollaborator(projectId, userId);
      showToast('Collaborator removed.', 'success');
    } catch (err) {
      setCollaborators(previous);
      showToast(err instanceof Error ? err.message : 'Could not remove collaborator.', 'error');
    } finally {
      setRemovingId(null);
    }
  };

  const memberCount = isGuestProject ? 1 : Math.max(1, collaborators.length);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-label={`Collaborators and invite (${memberCount})`}
        title={`Team (${memberCount})`}
        onClick={() => setIsOpen((v) => !v)}
        className={`inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 font-sans text-xs font-medium transition-colors ${
          isOpen
            ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--brand)]'
        }`}
      >
        <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {!compact ? <span>Team</span> : null}
        <span className="rounded-full bg-[var(--bg-subtle)] px-1.5 py-0.2 font-mono text-[10px] text-[var(--text-primary)]">
          {memberCount}
        </span>
      </button>

      {isOpen ? (
        <div
          role="dialog"
          aria-label="Project collaborators"
          className="absolute right-0 top-9 z-50 w-72 max-w-[calc(100vw-24px)] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3.5 shadow-xl sm:w-80"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="font-sans text-xs font-semibold text-[var(--text-primary)]">
              Workspace Collaborators
            </h3>
            {isLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--text-muted)]" />
            ) : null}
          </div>

          {isGuestProject ? (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)] p-3 text-xs">
              <p className="font-medium text-[var(--text-primary)]">Guest session (Only you)</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                Sign in first to sync this workspace to your account and invite teammates across devices.
              </p>
              {onOpenAuthModal ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenAuthModal();
                  }}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-2.5 py-1 text-[11px] font-semibold text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
                >
                  Sign in to invite teammates
                </button>
              ) : null}
            </div>
          ) : (
            <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
              {collaborators.map((member) => {
                const isSelf = Boolean(currentUserId && member.userId === currentUserId);
                const isConfirming = confirmRemoveId === member.userId;

                return (
                  <div
                    key={member.userId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)] px-2.5 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] font-mono text-[10px] font-semibold text-[var(--brand)]">
                        {getInitials(member.name)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-sans text-xs font-medium text-[var(--text-primary)]">
                            {member.name}
                            {isSelf ? ' (You)' : ''}
                          </span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase ${
                              member.role === 'owner'
                                ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                                : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {member.role}
                          </span>
                        </div>
                        {member.email ? (
                          <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                            {member.email}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {canManage && (member.role === 'editor' || member.role === 'viewer') ? (
                      isConfirming ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={removingId === member.userId}
                            onClick={() => void handleRemove(member.userId)}
                            className="rounded bg-[var(--danger)] px-1.5 py-0.5 text-[10px] font-semibold text-white"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(null)}
                            className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(member.userId)}
                          aria-label={`Remove ${member.name}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-1 text-[10px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--danger)]"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      )
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}

          {/* Invite Link Footer */}
          <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
            {inviteUrl ? (
              <div className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)] px-2 py-1.5">
                <code className="flex-1 truncate font-mono text-[10px] text-[var(--text-primary)]">
                  {inviteUrl}
                </code>
                <button
                  type="button"
                  onClick={async () => {
                    if (await copyToClipboard(inviteUrl)) {
                      setCopiedInvite(true);
                      window.setTimeout(() => setCopiedInvite(false), 1800);
                    }
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-primary)]"
                >
                  {copiedInvite ? (
                    <Check className="h-3 w-3 text-emerald-500" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  {copiedInvite ? 'Copied' : 'Copy'}
                </button>
              </div>
            ) : null}

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Invite role"
                value={inviteRole}
                disabled={!canManage}
                onChange={(e) => setInviteRole(e.target.value === 'viewer' ? 'viewer' : 'editor')}
                className="h-7 rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)] px-2 font-sans text-xs text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-none disabled:opacity-50"
              >
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </select>
              <button
                type="button"
                disabled={isGeneratingInvite || (!isGuestProject && !canManage)}
                title={!isGuestProject && !canManage ? 'Only the project owner can perform this action' : undefined}
                onClick={() => void handleGenerateInvite()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] disabled:opacity-50"
              >
                {isGeneratingInvite ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5 text-[var(--brand)]" />
                )}
                <span>Generate 7-day Invite Link</span>
              </button>
            </div>

            <p className="text-[10px] leading-snug text-[var(--text-muted)]">
              Teammates sign in to edit this workspace. For clients, use Clarity Link.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
