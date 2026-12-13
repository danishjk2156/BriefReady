'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { AuthModal } from '@/components/auth/AuthModal';
import { BriefSlideOverPanel, type SlideOverTab } from '@/components/claude-workspace/BriefSlideOverPanel';
import { ChatCanvas } from '@/components/claude-workspace/ChatCanvas';
import { ProjectSidebar } from '@/components/claude-workspace/ProjectSidebar';
import { WorkspaceHeader } from '@/components/claude-workspace/WorkspaceHeader';
import { LockBaselineDialog } from '@/components/journey/LockBaselineDialog';
import { useToast } from '@/components/ui/Toast';
import { useProjectSync } from '@/hooks/useProjectSync';
import { ApiError, apiClient } from '@/lib/apiClient';
import { loadPreferences } from '@/lib/preferences';
import { isEmptyUntitledDraft } from '@/lib/workspaceMetrics';
import type {
  AcceptanceCriterion,
  AuthUser,
  ClarityLanguage,
  ClientQuestion,
  ExplicitExclusion,
  MessageAttachmentMeta,
  MessageSourceType,
  ProjectSummary,
  ProjectType,
  WorkspaceMessage,
  WorkspaceProject,
} from '@/types/brief';

export default function ProjectWorkspacePage() {
  const params = useParams<{ projectId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { showToast } = useToast();
  const routeProjectId = params?.projectId;

  const pendingDraftPromiseRef = useRef<Promise<string> | null>(null);
  const creatingProjectRef = useRef(false);

  // Support `/workspace/new` cleanly: share one in-flight promise across Strict Mode remounts
  // so navigation never stalls on cleanup and existing empty drafts are reused without duplicates.
  useEffect(() => {
    if (routeProjectId !== 'new') return;
    let cancelled = false;
    const prefs = loadPreferences();
    const outLang: ClarityLanguage =
      prefs.outputLanguage === 'ta' || prefs.outputLanguage === 'hi'
        ? prefs.outputLanguage
        : 'en';

    if (!pendingDraftPromiseRef.current) {
      pendingDraftPromiseRef.current = (async () => {
        const existing = await apiClient.listProjects();
        const reusableDraft = existing.find((p) => isEmptyUntitledDraft(p));
        if (reusableDraft) return reusableDraft.id;
        const proj = await apiClient.createProject({
          title: 'Untitled Scope Brief',
          outputLanguage: outLang,
        });
        return proj.id;
      })();
    }

    pendingDraftPromiseRef.current
      .then((targetId) => {
        if (!cancelled) {
          pendingDraftPromiseRef.current = null;
          router.replace(`/workspace/${targetId}`);
        }
      })
      .catch(() => {
        if (!cancelled) {
          pendingDraftPromiseRef.current = null;
          router.replace('/workspace');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [routeProjectId, router]);

  const {
    project,
    error,
    isLoading,
    mutate,
    collaboratorsRevision,
    messagesRevision,
    lastSseEvent,
  } = useProjectSync(routeProjectId);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>('');
  const [messages, setMessages] = useState<WorkspaceMessage[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isBriefOpen, setIsBriefOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<SlideOverTab>('brief');
  const [changedIds, setChangedIds] = useState<Set<string>>(new Set());
  const [isSending, setIsSending] = useState(false);
  const [isDownloadingDocx, setIsDownloadingDocx] = useState(false);
  const [isPublishingClarity, setIsPublishingClarity] = useState(false);
  const [isLockDialogOpen, setIsLockDialogOpen] = useState(false);
  const [isLocking, setIsLocking] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [versionConflict, setVersionConflict] = useState<{
    latestVersion: number;
    latestProject?: WorkspaceProject;
  } | null>(null);
  const lastKnownVersionRef = useRef<number | null>(null);
  const prevItemCountRef = useRef<{ projectId: string; count: number } | null>(null);
  const autoOpenedProjectRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    apiClient
      .getMe()
      .then((u) => setAuthUser(u))
      .catch(() => {
        // ignore unauthenticated / offline checks
      });
  }, []);

  const flashChanged = useCallback((ids: string[]) => {
    if (!ids || ids.length === 0) return;
    setChangedIds(new Set(ids));
    window.setTimeout(() => setChangedIds(new Set()), 2200);
  }, []);

  // Honor ?panel=clarify, ?panel=brief, or ?panel=atlas query params
  useEffect(() => {
    const panel = searchParams?.get('panel');
    if (panel === 'clarify' || panel === 'brief' || panel === 'atlas') {
      setPanelTab(panel);
      setIsBriefOpen(true);
    }
  }, [searchParams]);

  // Escape closes slide-over smoothly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isBriefOpen) {
        setIsBriefOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isBriefOpen]);

  // Load sidebar project list
  const refreshProjectsList = useCallback(async () => {
    try {
      const list = await apiClient.listProjects();
      setProjects(list);
    } catch {
      // ignore background list failures
    }
  }, []);

  useEffect(() => {
    void refreshProjectsList();
  }, [refreshProjectsList, project?.version, project?.status]);

  // Set default active chat when project loads (respecting ?chat=<chatId> deep link)
  const requestedChatId = searchParams?.get('chat') ?? '';
  useEffect(() => {
    if (!project) return;
    if (requestedChatId && project.chats.some((c) => c.id === requestedChatId)) {
      if (activeChatId !== requestedChatId) {
        setActiveChatId(requestedChatId);
      }
      return;
    }
    if (!activeChatId || !project.chats.some((c) => c.id === activeChatId)) {
      const firstChat = project.chats[0]?.id ?? '';
      setActiveChatId(firstChat);
    }
  }, [project, activeChatId, requestedChatId]);

  // Load messages for selected chat AND refresh whenever SSE / Clarity sync increments version or messagesRevision
  useEffect(() => {
    if (!project?.id || !activeChatId) return;
    let cancelled = false;
    apiClient
      .listChatMessages(project.id, activeChatId)
      .then((msgs) => {
        if (!cancelled) {
          setMessages((prev) => {
            const seenIds = new Set(msgs.map((m) => m.id));
            const stillOptimistic = prev.filter(
              (m) =>
                m.id.startsWith('optimistic_') &&
                !seenIds.has(m.id) &&
                !msgs.some((srv) => srv.role === 'user' && srv.content === m.content)
            );
            return [...msgs, ...stillOptimistic];
          });
        }
      })
      .catch(() => {
        // ignore transient chat fetch errors
      });
    return () => {
      cancelled = true;
    };
  }, [project?.id, activeChatId, project?.version, messagesRevision]);

  // Notify cleanly when teammate SSE update or Clarity Link arrives
  const lastToastEventRef = useRef<string>('');
  useEffect(() => {
    if (!project || !lastSseEvent) return;
    const key = `${lastSseEvent.event}:${lastSseEvent.version ?? ''}:${lastSseEvent.actorName ?? ''}`;
    if (lastToastEventRef.current === key) return;
    lastToastEventRef.current = key;
    if (
      lastSseEvent.event === 'brief_updated' &&
      lastSseEvent.actorName &&
      lastSseEvent.actorName !== authUser?.name
    ) {
      showToast(
        `Brief updated to v${lastSseEvent.version ?? project.version} by ${lastSseEvent.actorName}`,
        'info'
      );
    }
  }, [lastSseEvent, project, authUser?.name, showToast]);

  // Auto-open BriefSlideOverPanel once on desktop when project transitions 0 -> >=1 items after initial load settles
  useEffect(() => {
    if (isLoading || !project) return;
    const count = project.briefData.items.length;
    const prev = prevItemCountRef.current;
    if (!prev || prev.projectId !== project.id) {
      prevItemCountRef.current = { projectId: project.id, count };
      return;
    }
    if (
      prev.count === 0 &&
      count > 0 &&
      !autoOpenedProjectRef.current.has(project.id) &&
      typeof window !== 'undefined' &&
      window.innerWidth >= 1024
    ) {
      autoOpenedProjectRef.current.add(project.id);
      setPanelTab('brief');
      setIsBriefOpen(true);
    }
    prevItemCountRef.current = { projectId: project.id, count };
  }, [project, isLoading]);

  // Notify cleanly when Clarity Link or teammate SSE update arrives
  useEffect(() => {
    if (!project) return;
    if (lastKnownVersionRef.current !== null && project.version > lastKnownVersionRef.current) {
      if (project.activeClarityLink?.status === 'SUBMITTED') {
        showToast('Client Clarity Link answers synced to Live Brief!', 'success');
        setIsBriefOpen(true);
        setPanelTab('brief');
      } else {
        showToast(`Brief updated to v${project.version}.`, 'info');
      }
    }
    lastKnownVersionRef.current = project.version;
  }, [project, showToast]);

  const handleSendMessage = async (payload: {
    content: string;
    sourceType: MessageSourceType;
    applyChangeOrder?: boolean;
    attachments?: MessageAttachmentMeta[];
  }): Promise<boolean> => {
    if (!project || !activeChatId) return false;
    const optimisticId = `optimistic_${Date.now()}`;
    const optimisticUserMsg: WorkspaceMessage = {
      id: optimisticId,
      chatId: activeChatId,
      role: 'user',
      content: payload.content,
      sourceType: payload.sourceType,
      artifactMeta: payload.attachments?.length ? { attachments: payload.attachments } : null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    setIsSending(true);
    try {
      const res = await apiClient.sendProjectChatMessage(project.id, activeChatId, {
        content: payload.content,
        sourceType: payload.sourceType,
        applyChangeOrder: payload.applyChangeOrder,
        attachments: payload.attachments,
      });
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticId),
        res.userMessage,
        res.assistantMessage,
      ]);
      await mutate(res.project, { revalidate: false });
      lastKnownVersionRef.current = res.project.version;

      const shouldOpenBrief =
        res.didUpdateBrief === true ||
        (res.intent !== 'chat_qa' && res.changedIds.length > 0) ||
        (project.briefData.items.length === 0 && res.project.briefData.items.length > 0);
      if (shouldOpenBrief) {
        setPanelTab('brief');
        setIsBriefOpen(true);
        if (res.changedIds.length > 0) flashChanged(res.changedIds);
      }
      return true;
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      showToast(err instanceof Error ? err.message : 'Failed to process message.', 'error');
      return false;
    } finally {
      setIsSending(false);
    }
  };

  const applyInlinePatch = async (
    patch: Parameters<typeof apiClient.patchProject>[1],
    successToast: string,
    highlightId?: string
  ) => {
    if (!project) return;
    try {
      const updated = await apiClient.patchProject(project.id, {
        expectedVersion: project.version,
        ...patch,
      });
      await mutate(updated, { revalidate: false });
      lastKnownVersionRef.current = updated.version;
      if (highlightId) flashChanged([highlightId]);
      showToast(successToast, 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const d = err.details as {
          latestProject?: WorkspaceProject;
          error?: { details?: { latestProject?: WorkspaceProject } };
        };
        const latest = d?.latestProject ?? d?.error?.details?.latestProject;
        if (latest) {
          setVersionConflict({ latestVersion: latest.version, latestProject: latest });
          return;
        }
      }
      showToast(err instanceof Error ? err.message : 'Could not save edit.', 'error');
    }
  };

  const handleCreateProject = async () => {
    if (creatingProjectRef.current) return;
    creatingProjectRef.current = true;
    try {
      const prefs = loadPreferences();
      const outLang: ClarityLanguage =
        prefs.outputLanguage === 'ta' || prefs.outputLanguage === 'hi'
          ? prefs.outputLanguage
          : 'en';
      const created = await apiClient.createProject({
        title: 'Untitled Scope Brief',
        outputLanguage: outLang,
      });
      router.push(`/workspace/${created.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create project.', 'error');
    } finally {
      creatingProjectRef.current = false;
    }
  };

  const handleCreateChat = async (title: string) => {
    if (!project) return;
    try {
      const chat = await apiClient.createProjectChat(project.id, title);
      const updatedProject: WorkspaceProject = {
        ...project,
        chats: [...project.chats, chat],
      };
      await mutate(updatedProject, { revalidate: false });
      setActiveChatId(chat.id);
      setMessages([]);
      showToast(`Started chat "${chat.title}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create chat.', 'error');
    }
  };

  const handleLockConfirm = async (options?: { waiveCritical?: boolean; waiverReason?: string }) => {
    if (!project) return;
    setIsLocking(true);
    try {
      const locked = await apiClient.lockProject(project.id, options);
      await mutate(locked, { revalidate: false });
      lastKnownVersionRef.current = locked.version;
      setIsLockDialogOpen(false);
      showToast(
        options?.waiveCritical
          ? 'Critical collision waived & Baseline locked.'
          : 'Baseline locked — Scope Creep Guard is active in chat.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not lock baseline.', 'error');
    } finally {
      setIsLocking(false);
    }
  };

  const handlePublishClarity = async (questions: ClientQuestion[]) => {
    if (!project) return null;
    setIsPublishingClarity(true);
    try {
      const link = await apiClient.publishProjectClarityLink(project.id, questions);
      await mutate({ ...project, activeClarityLink: link }, { revalidate: false });
      showToast('Clarity Link published! 5-second live sync is active.', 'success');
      return link;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not publish Clarity Link.', 'error');
      return null;
    } finally {
      setIsPublishingClarity(false);
    }
  };

  const handleDownloadDocx = async () => {
    if (!project) return;
    setIsDownloadingDocx(true);
    try {
      await apiClient.downloadProjectDocx(project.id);
      showToast('Downloaded real Word .docx brief.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Download failed.', 'error');
    } finally {
      setIsDownloadingDocx(false);
    }
  };

  const handleSelectChat = useCallback(
    (cid: string) => {
      setActiveChatId(cid);
      if (project?.id) {
        router.replace(`/workspace/${project.id}?chat=${encodeURIComponent(cid)}`);
      }
    },
    [project?.id, router]
  );

  const handleCopyChatLink = useCallback(
    async (targetChatId: string) => {
      if (!project) return;
      if (!project.userId) {
        showToast('Sign in first so teammates can access your shared chat link.', 'info');
        setIsAuthModalOpen(true);
        return;
      }
      const url = `${window.location.origin}/workspace/${project.id}?chat=${encodeURIComponent(targetChatId)}`;
      try {
        await navigator.clipboard?.writeText(url);
        showToast('Chat link copied — teammates must sign in to open.', 'success');
      } catch {
        showToast(url, 'info');
      }
    },
    [project, showToast]
  );

  if (routeProjectId === 'new' || isLoading || (!project && !error)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)] text-sm text-[var(--text-secondary)]">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--brand)]" aria-hidden="true" />
        <span>Loading BriefReady Workspace…</span>
      </div>
    );
  }

  if (error || !project) {
    const isAuthRequired =
      error instanceof ApiError && (error.status === 401 || error.code === 'AUTH_REQUIRED');
    const isForbiddenCollab =
      error instanceof ApiError && error.code === 'FORBIDDEN_COLLABORATOR';
    const isForbiddenSession =
      error instanceof ApiError && (error.status === 403 || error.code === 'FORBIDDEN_SESSION');
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)] p-6 text-center">
        {isAuthRequired ? (
          <div className="max-w-md space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-6">
            <h1 className="font-serif text-xl font-medium text-[var(--text-primary)]">
              Sign in to open this shared workspace
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              This project is protected. Sign in or create an account to view its shared chat threads and live brief.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                className="rounded-[8px] bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
              >
                Sign In / Create Account
              </button>
              <button
                type="button"
                onClick={() => void handleCreateProject()}
                className="rounded-[8px] border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Start a New Project
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="max-w-md text-sm font-semibold text-[var(--danger)]">
              {isForbiddenCollab
                ? `You're signed in as ${authUser?.email ?? 'your account'}, but you don't have access to this workspace. Ask the project owner for an Invite link.`
                : isForbiddenSession
                  ? 'This private workspace belongs to another browser session. Sign in to your BriefReady account to access your synced projects across devices, or ask for the Clarity Link.'
                  : error instanceof Error
                    ? error.message
                    : 'Project not found or session expired.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {isForbiddenSession && !isForbiddenCollab ? (
                <button
                  type="button"
                  onClick={() => setIsAuthModalOpen(true)}
                  className="rounded-[8px] border border-[var(--brand)] bg-[var(--brand-soft)] px-4 py-2 text-xs font-semibold text-[var(--brand)] transition-colors hover:bg-[var(--brand)] hover:text-[var(--on-brand)]"
                >
                  Sign in across devices
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void handleCreateProject()}
                className="rounded-[8px] bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-[var(--on-brand)]"
              >
                Start a New Project
              </button>
            </div>
          </>
        )}
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          onAuthenticated={async (user) => {
            setAuthUser(user);
            await mutate();
            await refreshProjectsList();
          }}
        />
      </div>
    );
  }

  const openCriticalCount = (project.briefData.collisions ?? []).filter(
    (c) => c.status === 'open' && c.severity === 'CRITICAL'
  ).length;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-canvas)]">
      <WorkspaceHeader
        project={project}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen((v) => !v)}
        isBriefOpen={isBriefOpen}
        onToggleBrief={() => setIsBriefOpen((v) => !v)}
        onRenameProject={(title) => applyInlinePatch({ title }, 'Project renamed.')}
      />

      {versionConflict ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 border-b border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-2 text-xs text-[var(--text-primary)]"
        >
          <span>
            A teammate updated this brief to <strong>v{versionConflict.latestVersion}</strong>.
          </span>
          <button
            type="button"
            onClick={async () => {
              if (versionConflict.latestProject) {
                await mutate(versionConflict.latestProject, { revalidate: true });
                lastKnownVersionRef.current = versionConflict.latestProject.version;
              } else {
                await mutate();
              }
              setVersionConflict(null);
              showToast(`Loaded v${versionConflict.latestVersion}.`, 'success');
            }}
            className="rounded-md bg-[var(--brand)] px-2.5 py-1 text-[11px] font-semibold text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
          >
            Load latest
          </button>
        </div>
      ) : null}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <ProjectSidebar
          isOpen={isSidebarOpen}
          projects={projects}
          activeProject={project}
          activeChatId={activeChatId}
          authUser={authUser}
          onOpenAuthModal={() => setIsAuthModalOpen(true)}
          onSignOut={async () => {
            await apiClient.logout();
            setAuthUser(null);
            showToast('Signed out.', 'success');
            await refreshProjectsList();
          }}
          onSelectChat={handleSelectChat}
          onCopyChatLink={(cid) => void handleCopyChatLink(cid)}
          onCreateChat={handleCreateChat}
          onCreateProject={handleCreateProject}
          onOpenLiveBrief={() => {
            setPanelTab('brief');
            setIsBriefOpen(true);
          }}
          onSelectProject={(pid) => router.push(`/workspace/${pid}`)}
          onRenameProject={async (pid, nextTitle) => {
            if (pid === project.id) {
              await applyInlinePatch({ title: nextTitle }, 'Project renamed.');
              setProjects((prev) =>
                prev.map((p) => (p.id === pid ? { ...p, title: nextTitle } : p))
              );
            } else {
              await apiClient.patchProject(pid, { title: nextTitle });
              setProjects((prev) =>
                prev.map((p) => (p.id === pid ? { ...p, title: nextTitle } : p))
              );
              showToast('Project renamed.', 'success');
            }
          }}
          onDeleteProject={async (pid) => {
            await apiClient.deleteProject(pid);
            const remaining = projects.filter((p) => p.id !== pid);
            setProjects(remaining);
            showToast('Project deleted.', 'success');
            if (pid === project.id) {
              if (remaining.length > 0) {
                router.replace(`/workspace/${remaining[0]!.id}`);
              } else {
                router.replace('/workspace');
              }
            }
          }}
        />

        <ChatCanvas
          project={project}
          activeChatId={activeChatId}
          currentUserId={authUser?.id ?? null}
          messages={messages}
          isSending={isSending}
          onSendMessage={handleSendMessage}
          onCopyChatLink={(cid) => void handleCopyChatLink(cid)}
          onOpenArtifactChip={(ids) => {
            setPanelTab('brief');
            setIsBriefOpen(true);
            if (ids && ids.length > 0) flashChanged(ids);
          }}
          onOpenTab={(tab) => {
            setPanelTab(tab);
            setIsBriefOpen(true);
          }}
        />

        <BriefSlideOverPanel
          project={project}
          isOpen={isBriefOpen}
          isUpdating={isSending}
          activeTab={panelTab}
          onTabChange={setPanelTab}
          onOpen={() => setIsBriefOpen(true)}
          onClose={() => setIsBriefOpen(false)}
          changedIds={changedIds}
          isDownloadingDocx={isDownloadingDocx}
          isPublishingClarity={isPublishingClarity}
          onDownloadDocx={handleDownloadDocx}
          onOpenLockDialog={() => setIsLockDialogOpen(true)}
          currentUserId={authUser?.id ?? null}
          collaboratorsRevision={collaboratorsRevision}
          onOpenAuthModal={() => setIsAuthModalOpen(true)}
          onVersionRestored={async (restored) => {
            await mutate(restored, { revalidate: true });
            lastKnownVersionRef.current = restored.version;
          }}
          onSaveItemEdit={async (
            itemId,
            newValue,
            confirmationState: 'CLIENT_CONFIRMED' | 'FREELANCER_ASSUMPTION' = 'CLIENT_CONFIRMED'
          ) => {
            const isDraft = confirmationState === 'FREELANCER_ASSUMPTION';
            const nextItems = project.briefData.items.map((it) =>
              it.id === itemId
                ? {
                    ...it,
                    tier: isDraft ? it.tier : ('CONFIRMED' as const),
                    confirmationState,
                    value: newValue,
                  }
                : it
            );
            await applyInlinePatch(
              { items: nextItems },
              isDraft
                ? 'Saved as Freelancer Draft (pending client approval).'
                : 'Requirement updated.',
              itemId
            );
          }}
          onDeleteItem={async (itemId) => {
            const deleted = project.briefData.items.find((item) => item.id === itemId);
            if (!deleted) return;
            const nextItems = project.briefData.items.filter((item) => item.id !== itemId);
            await applyInlinePatch({ items: nextItems }, `Removed “${deleted.label}” from the brief.`);
            setPanelTab('brief');
            setIsBriefOpen(true);
          }}
          onAddExclusion={async (text, origin: ExplicitExclusion['origin'] = 'Manual Edit') => {
            const nextExcl: ExplicitExclusion[] = [
              ...(project.briefData.explicitExclusions ?? []),
              { id: `exc_${Date.now()}`, text, origin, locked: false },
            ];
            await applyInlinePatch({ explicitExclusions: nextExcl }, 'Added explicit exclusion.');
          }}
          onRemoveExclusion={async (id) => {
            const nextExcl = (project.briefData.explicitExclusions ?? []).filter(
              (e) => e.id !== id
            );
            await applyInlinePatch({ explicitExclusions: nextExcl }, 'Exclusion removed.');
          }}
          onSaveAcceptance={async (criterion: AcceptanceCriterion) => {
            const prev = project.briefData.acceptanceCriteria ?? [];
            const idx = prev.findIndex((c) => c.deliverableId === criterion.deliverableId);
            const next =
              idx >= 0
                ? prev.map((c, i) => (i === idx ? criterion : c))
                : [...prev, criterion];
            await applyInlinePatch(
              { acceptanceCriteria: next },
              'Definition of Done saved.',
              criterion.deliverableId
            );
          }}
          onPublishClarity={handlePublishClarity}
          onChangeProjectType={async (projectType: ProjectType) => {
            await applyInlinePatch(
              { projectType },
              `Switched project type to ${projectType.replace(/_/g, ' ').toLowerCase()}.`
            );
          }}
        />
      </div>

      <LockBaselineDialog
        isOpen={isLockDialogOpen}
        isLocking={isLocking}
        hasActiveLink={project.activeClarityLink?.status === 'ACTIVE'}
        openCriticalCount={openCriticalCount}
        onClose={() => setIsLockDialogOpen(false)}
        onConfirm={(opts) => void handleLockConfirm(opts)}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthenticated={async (user) => {
          setAuthUser(user);
          await mutate();
          await refreshProjectsList();
        }}
      />
    </div>
  );
}
