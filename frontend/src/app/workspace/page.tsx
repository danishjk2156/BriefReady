'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  Loader2,
  Lock,
  MessageSquareWarning,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { apiClient } from '@/lib/apiClient';
import { loadPreferences } from '@/lib/preferences';
import type { ClarityLanguage, ProjectSummary } from '@/types/brief';

const PREVIEW_CLUSTERS = [
  { name: 'Deliverables', count: 'Core pages & build', tone: 'tier-confirmed' },
  { name: 'Features', count: 'Interactive forms & flows', tone: 'tier-confirmed' },
  { name: 'Design', count: 'Visual references needed', tone: 'tier-unclear' },
  { name: 'Timeline', count: 'Anchor target launch date', tone: 'tier-unclear' },
  { name: 'Responsibilities', count: 'Copy & media ownership', tone: 'tier-missing' },
  { name: 'Constraints', count: 'Budget & revision limits', tone: 'tier-missing' },
] as const;

export default function WorkspaceDashboardPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    apiClient
      .listProjects()
      .then((list) => {
        if (!cancelled) setProjects(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load workspace projects.');
          setProjects([]);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCreateProject = async () => {
    setIsCreating(true);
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
      setLoadError(err instanceof Error ? err.message : 'Could not create project.');
      setIsCreating(false);
    }
  };

  const lockedProjects = projects.filter((p) => p.status === 'locked');
  const openDraftProjects = projects.filter((p) => p.status !== 'locked');
  const openDecisionProjects = openDraftProjects.filter((p) => p.readinessScore < 100);
  const attentionAlerts = projects.filter((p) => p.status !== 'locked' && p.readinessScore < 60);
  const avgReadiness =
    projects.length > 0
      ? Math.round(projects.reduce((sum, p) => sum + p.readinessScore, 0) / projects.length)
      : null;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Compact Architectural Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandMark href="/" ariaLabel="BriefReady Home" />
            <span className="hidden text-[var(--border-strong)] sm:inline">/</span>
            <span className="hidden font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] sm:inline">
              Dashboard
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/workflow-3d"
              className="hidden h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-canvas)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand)] hover:text-[var(--text-primary)] sm:inline-flex"
            >
              <Box className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
              3D Scope Atlas
            </Link>
            <ThemeToggle />
            <Button
              size="sm"
              isLoading={isCreating}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => void handleCreateProject()}
            >
              New Project
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {loadError ? (
          <div className="mb-6 flex items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-xs tier-danger">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="font-semibold underline"
            >
              Retry
            </button>
          </div>
        ) : null}

        {isLoading ? (
          <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)]">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--brand)]" aria-hidden="true" />
            <p className="text-sm text-[var(--text-secondary)]">Loading workspace projects…</p>
          </div>
        ) : projects.length === 0 ? (
          /* Purposeful Empty State — Actual Data Only + Compact Illustrative Preview */
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <div className="space-y-6">
              <section className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] p-6 sm:p-8">
                <p className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--brand)]">
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  Zero-Fabrication Scoping Workspace
                </p>
                <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                  Start your first evidence-backed scope brief.
                </h1>
                <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
                  Paste an informal client email, WhatsApp thread, or voice note. BriefReady
                  extracts confirmed requirements with exact source quotes, flags vague phrases and
                  missing details, generates a no-login Clarity Link, and locks your baseline for
                  ScopeGuard.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Button
                    isLoading={isCreating}
                    leftIcon={<Plus className="h-4 w-4" />}
                    onClick={() => void handleCreateProject()}
                  >
                    Start First Project Audit
                  </Button>
                  <Link
                    href="/workflow-3d"
                    className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg-canvas)] px-4 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand)]"
                  >
                    <Box className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
                    Inspect Sample 3D Atlas
                  </Link>
                </div>
              </section>

              {/* Live Empty-State Operational Row (Actual Counts = 0) */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                    <span>Recent Projects</span>
                    <FileText className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold text-[var(--text-primary)]">0</p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Created briefs appear here with live readiness scores and .docx versions.
                  </p>
                </div>

                <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                    <span>Open Decisions</span>
                    <MessageSquareWarning className="h-4 w-4 text-[var(--brass)]" aria-hidden="true" />
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold text-[var(--text-primary)]">0</p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Unclear terms and missing owners queue here until confirmed by your client.
                  </p>
                </div>

                <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                    <span>Scope Alerts</span>
                    <ShieldAlert className="h-4 w-4 text-[var(--danger)]" aria-hidden="true" />
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold text-[var(--text-primary)]">0</p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Mid-project requests outside locked baselines surface here for change orders.
                  </p>
                </div>
              </div>
            </div>

            {/* Compact Product Preview Card (Clearly Labeled Illustrative Preview) */}
            <aside className="rounded-[16px] border border-[#263834] bg-[#101B19] p-6 text-[#EEF3F1]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#35C6A1]">
                  Scope Atlas Blueprint
                </span>
                <span className="rounded-full border border-[#324943] bg-[#172320] px-2.5 py-0.5 font-mono text-[10px] text-[#D3A15C]">
                  Product Preview
                </span>
              </div>

              <h2 className="mt-3 font-display text-lg font-bold text-[#EEF3F1]">
                Six structured clusters around one central hub
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#9BA9A4]">
                Every real project you audit is deterministically mapped into six architectural
                clusters with quote-verified evidence and linked clarification questions.
              </p>

              <div className="mt-5 grid grid-cols-2 gap-2.5">
                {PREVIEW_CLUSTERS.map((cluster) => (
                  <div
                    key={cluster.name}
                    className="rounded-[10px] border border-[#253632] bg-[#172320] p-3"
                  >
                    <p className="font-display text-xs font-semibold text-[#EEF3F1]">
                      {cluster.name}
                    </p>
                    <p className="mt-1 text-[11px] text-[#9BA9A4]">{cluster.count}</p>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#22332F] pt-4 text-[11px] text-[#A6B5AF]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#35C6A1]" aria-hidden="true" />
                  Confirmed
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#D3A15C]" aria-hidden="true" />
                  Unclear
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full border border-dashed border-[#8C9B95]" aria-hidden="true" />
                  Missing
                </span>
              </div>
            </aside>
          </div>
        ) : (
          /* Populated Dashboard — Strictly Actual Backend Data */
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--brand)]">
                  Live Workspace Overview
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                  Your Scope Projects
                </h1>
              </div>

              <Button
                isLoading={isCreating}
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => void handleCreateProject()}
              >
                New Scope Audit
              </Button>
            </div>

            {/* Real KPI Summary Strip */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
                <p className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)]">
                  Total Projects
                </p>
                <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-primary)]">
                  {projects.length}
                </p>
              </div>
              <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
                <p className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)]">
                  Open Decisions
                </p>
                <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--brass-text)] dark:text-[var(--brass)]">
                  {openDecisionProjects.length}
                </p>
              </div>
              <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
                <p className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)]">
                  Locked Baselines
                </p>
                <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--brand)]">
                  {lockedProjects.length}
                </p>
              </div>
              <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
                <p className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)]">
                  Avg Readiness
                </p>
                <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-primary)]">
                  {avgReadiness !== null ? `${avgReadiness}%` : '—'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,7.5fr)_minmax(0,4.5fr)]">
              {/* Recent Projects */}
              <section className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Recent Projects ({projects.length})
                  </h2>
                </div>

                <div className="divide-y divide-[var(--border)]">
                  {projects.map((proj) => {
                    const isLocked = proj.status === 'locked';
                    return (
                      <div
                        key={proj.id}
                        className="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/workspace/${proj.id}`}
                              className="truncate font-display text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--brand)]"
                            >
                              {proj.title}
                            </Link>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                isLocked ? 'tier-confirmed' : 'tier-unclear'
                              }`}
                            >
                              {isLocked ? (
                                <>
                                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                  Locked
                                </>
                              ) : (
                                `${proj.readinessScore}% ready`
                              )}
                            </span>
                            <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                              v{proj.version}
                            </span>
                          </div>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            Updated {new Date(proj.updatedAt).toLocaleDateString()}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Link
                            href={`/workflow-3d?projectId=${proj.id}`}
                            className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-[var(--border)] bg-[var(--bg-canvas)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--brand)] hover:text-[var(--text-primary)]"
                          >
                            <Box className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                            3D Atlas
                          </Link>
                          <Link
                            href={`/workspace/${proj.id}`}
                            className="inline-flex h-8 items-center gap-1 rounded-[7px] bg-[var(--brand)] px-3 text-xs font-semibold text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
                          >
                            Open
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Right Column: Open Decisions + Scope Alerts */}
              <div className="space-y-4">
                <section className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                      Open Decisions
                    </h2>
                    <MessageSquareWarning className="h-4 w-4 text-[var(--brass)]" aria-hidden="true" />
                  </div>
                  {openDecisionProjects.length === 0 ? (
                    <p className="mt-3 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <CheckCircle2 className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
                      All active projects are resolved or locked.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {openDecisionProjects.slice(0, 4).map((proj) => (
                        <li
                          key={proj.id}
                          className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg-canvas)] px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                              {proj.title}
                            </p>
                            <p className="font-mono text-[10.5px] text-[var(--text-secondary)]">
                              Readiness {proj.readinessScore}% · Needs clarification
                            </p>
                          </div>
                          <Link
                            href={`/workspace/${proj.id}?panel=clarify`}
                            className="shrink-0 text-xs font-semibold text-[var(--brand)] hover:underline"
                          >
                            Clarify →
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                      Scope Alerts
                    </h2>
                    <AlertTriangle className="h-4 w-4 text-[var(--danger)]" aria-hidden="true" />
                  </div>
                  {attentionAlerts.length === 0 && lockedProjects.length === 0 ? (
                    <p className="mt-3 text-xs text-[var(--text-secondary)]">
                      No critical scope alerts detected across your active projects.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2 text-xs">
                      {attentionAlerts.slice(0, 3).map((proj) => (
                        <Link
                          key={proj.id}
                          href={`/workspace/${proj.id}?panel=brief`}
                          className="block rounded-[10px] border px-3 py-2 tier-unclear"
                        >
                          <span className="font-semibold">{proj.title}</span> — low readiness (
                          {proj.readinessScore}%). Review gaps before quoting.
                        </Link>
                      ))}
                      {lockedProjects.slice(0, 2).map((proj) => (
                        <Link
                          key={proj.id}
                          href={`/workspace/${proj.id}`}
                          className="block rounded-[10px] border px-3 py-2 tier-confirmed"
                        >
                          <span className="font-semibold">{proj.title}</span> — Baseline locked ·
                          ScopeGuard active for new client messages.
                        </Link>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
