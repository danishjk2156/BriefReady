'use client';

import React from 'react';
import { CheckCircle2, Copy } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { copyToClipboard } from '@/lib/clipboard';

export function SavedIndicator({ briefId }: { briefId: string }) {
  const { showToast } = useToast();

  const copyUrl = async () => {
    const ok = await copyToClipboard(`${window.location.origin}/brief/${briefId}`);
    showToast(ok ? 'Brief URL copied.' : 'Could not copy the URL.', ok ? 'success' : 'error');
  };

  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]"
      title="Stored by this BriefReady server. There are no accounts and no cloud sync."
    >
      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
      <span className="font-medium text-[var(--text-secondary)]">Saved</span>
      <span className="font-mono">{briefId}</span>
      <button
        type="button"
        onClick={() => void copyUrl()}
        className="inline-flex min-h-8 items-center gap-1 rounded-[6px] px-1.5 hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
      >
        <Copy className="h-3 w-3" aria-hidden="true" />
        Copy URL
      </button>
    </span>
  );
}
