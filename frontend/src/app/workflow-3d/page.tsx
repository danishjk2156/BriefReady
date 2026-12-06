'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Box, Loader2 } from 'lucide-react';
import { LazyAtlas } from '@/components/atlas/LazyAtlas';
import { apiClient, workspaceProjectToBriefDetail } from '@/lib/apiClient';
import { briefToAtlas } from '@/lib/atlas/briefToAtlas';
import { buildSampleAtlas } from '@/lib/atlas/sampleAtlas';
import type { ProjectSummary, WorkspaceProject } from '@/types/brief';

function Workflow3DContent() {
  const searchParams = useSearchParams();
  const requestedId = searchParams?.get('projectId');

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [activeProject, setActiveProject] = useState<WorkspaceProject | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      try {
        const list = await apiClient.listProjects();
        if (cancelled) return;
        setProjects(list);
        const targetId =
          requestedId && list.some((p) => p.id === requestedId)
            ? requestedId
            : list[0]?.id;
        if (targetId) {
          const full = await apiClient.getProject(targetId);
          if (!cancelled) setActiveProject(full);
        }
      } catch {
        // Fallback to sample atlas when offline or no projects exist
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [requestedId]);

  const handleSelectProject = async (projectId: string) => {
    setSelectedNodeId(null);
    try {
      const full = await apiClient.getProject(projectId);
      setActiveProject(full);
    } catch {
      // Ignore transient error
    }
  };

  const graph = useMemo(() => {
    if (activeProject && activeProject.briefData.items.length > 0) {
      return briefToAtlas(workspaceProjectToBriefDetail(activeProject));
    }
    return buildSampleAtlas();
  }, [activeProject]);

  const isSample = !activeProject || activeProject.briefData.items.length === 0;

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--brand)]">
            <Box className="h-3.5 w-3.5" aria-hidden="true" />
            3D Scope Atlas
          </p>
          <h1 className="mt-1 font-display text-xl font-semibold text-[var(--text-primary)] sm:text-2xl">
            {isSample ? 'Sample Scope Atlas' : activeProject.title}
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {isSample
              ? 'Showing a sample project graph. Create or populate a brief in Main to inspect live scope nodes.'
              : `Live 3D node map synced from v${activeProject.version} · ${activeProject.briefData.items.length} scope items`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {projects.length > 0 ? (
            <select
              aria-label="Select project for 3D Workflow"
              value={activeProject?.id ?? ''}
              onChange={(e) => void handleSelectProject(e.target.value)}
              className="h-9 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          ) : null}

          <Link
            href={activeProject ? `/workspace/${activeProject.id}` : '/workspace'}
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[var(--brand)] px-3.5 text-xs font-semibold text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)]"
          >
            <span>Open in Main</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)]">
        {isLoading ? (
          <div className="flex h-[540px] items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--brand)]" aria-hidden="true" />
            <span>Loading 3D Scope Atlas…</span>
          </div>
        ) : (
          <LazyAtlas
            eager
            graph={graph}
            variant="workspace"
            badge={selectedNodeId ? `Selected: ${selectedNodeId}` : undefined}
            onSelectNode={(node) => setSelectedNodeId(node?.id ?? null)}
          />
        )}
      </div>
    </div>
  );
}

export default function Workflow3DPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[420px] items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--brand)]" aria-hidden="true" />
          <span>Loading 3D Workflow…</span>
        </div>
      }
    >
      <Workflow3DContent />
    </Suspense>
  );
}
