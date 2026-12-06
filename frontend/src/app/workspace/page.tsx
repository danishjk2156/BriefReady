'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { loadPreferences } from '@/lib/preferences';

export default function WorkspaceEntryPage() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    const enter = async () => {
      try {
        const projects = await apiClient.listProjects();
        if (cancelled) return;
        if (projects.length > 0) {
          router.replace(`/workspace/${projects[0]!.id}`);
          return;
        }
        const prefs = loadPreferences();
        const outLang =
          prefs.outputLanguage === 'ta' || prefs.outputLanguage === 'hi'
            ? prefs.outputLanguage
            : 'en';
        const created = await apiClient.createProject({
          title: 'Untitled Scope Brief',
          outputLanguage: outLang,
        });
        if (cancelled) return;
        router.replace(`/workspace/${created.id}`);
      } catch {
        const prefs = loadPreferences();
        const outLang =
          prefs.outputLanguage === 'ta' || prefs.outputLanguage === 'hi'
            ? prefs.outputLanguage
            : 'en';
        try {
          const created = await apiClient.createProject({
            title: 'Untitled Scope Brief',
            outputLanguage: outLang,
          });
          if (!cancelled) router.replace(`/workspace/${created.id}`);
        } catch {
          if (!cancelled) router.replace('/');
        }
      }
    };

    void enter();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)] text-sm text-[var(--text-secondary)]">
      <Loader2 className="h-6 w-6 animate-spin text-[var(--brand)]" aria-hidden="true" />
      <span>Opening BriefReady Workspace…</span>
    </div>
  );
}
