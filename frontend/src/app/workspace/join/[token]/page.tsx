'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Loader2, UserPlus } from 'lucide-react';
import { AuthModal } from '@/components/auth/AuthModal';
import { useToast } from '@/components/ui/Toast';
import { ApiError, apiClient } from '@/lib/apiClient';

export default function JoinWorkspaceInvitePage() {
  const params = useParams<{ token: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { showToast } = useToast();
  const token = params?.token;
  const chatParam = searchParams?.get('chat');

  const [status, setStatus] = useState<'checking' | 'auth_required' | 'joining' | 'error'>('checking');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  const acceptInvite = useCallback(async () => {
    if (!token) return;
    setStatus('joining');
    setErrorMsg(null);
    try {
      const me = await apiClient.getMe().catch(() => null);
      if (!me) {
        setStatus('auth_required');
        setIsAuthOpen(true);
        return;
      }
      const project = await apiClient.joinProjectByInviteToken(token);
      showToast(`Joined "${project.title}" as a collaborator.`, 'success');
      const target = chatParam
        ? `/workspace/${project.id}?chat=${encodeURIComponent(chatParam)}`
        : `/workspace/${project.id}`;
      router.replace(target);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setStatus('auth_required');
        setIsAuthOpen(true);
        return;
      }
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Could not accept collaborator invite.');
    }
  }, [chatParam, router, showToast, token]);

  useEffect(() => {
    void acceptInvite();
  }, [acceptInvite]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--bg-canvas)] p-6 text-center">
      {status === 'checking' || status === 'joining' ? (
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--brand)]" />
          <p className="text-sm text-[var(--text-secondary)]">Joining shared workspace…</p>
        </div>
      ) : status === 'auth_required' ? (
        <div className="max-w-md space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-6">
          <UserPlus className="mx-auto h-6 w-6 text-[var(--brand)]" />
          <h1 className="font-serif text-xl font-medium text-[var(--text-primary)]">
            Sign in to join this project
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Collaborator access requires a BriefReady account so shared chats and edits sync safely.
          </p>
          <button
            type="button"
            onClick={() => setIsAuthOpen(true)}
            className="rounded-xl bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
          >
            Sign in or Create Account
          </button>
        </div>
      ) : (
        <div className="max-w-md space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-6">
          <p className="text-sm font-medium text-[var(--danger)]">
            {errorMsg ?? 'Invite link is invalid or expired.'}
          </p>
          <button
            type="button"
            onClick={() => router.replace('/workspace')}
            className="rounded-xl bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-[var(--on-brand)]"
          >
            Go to Workspace
          </button>
        </div>
      )}

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onAuthenticated={async () => {
          setIsAuthOpen(false);
          await acceptInvite();
        }}
      />
    </div>
  );
}
