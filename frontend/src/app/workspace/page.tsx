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
  Layers,
  Loader2,
  Lock,
  MessageSquareWarning,
  Plus,
} from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { apiClient } from '@/lib/apiClient';
import { loadPreferences } from '@/lib/preferences';
import type { ClarityLanguage, ProjectSummary } from '@/types/brief';

const STARTER_EXAMPLES = [
  {
    id: 'portfolio',
    title: 'Portfolio Website Brief',
    category: 'Website',
    prompt:
      'Need a modern portfolio website ASAP with five pages and a contact form.',
  },
  {
    id: 'ecommerce',
    title: 'Handmade Candle Store',
    category: 'E-Commerce',
    prompt:
      'We want an online shop for our handmade candles. It needs a cart, card payments and maybe discount codes. Should feel premium. Launch before the holiday season.',
  },
  {
    id: 'booking-app',
    title: 'Gym Class Booking App',
    category: 'Mobile App',
    prompt:
      'Build a mobile app for our gym where members can book classes. iOS first, Android later if it goes well. Make it simple and fast.',
  },
] as const;

const PREVIEW_CLUSTERS = [
  { name: 'Deliverables', count: 'Core pages & build', dot: '#D8DC79' },
  { name: 'Features', count: 'Interactive forms & flows', dot: '#D8DC79' },
  { name: 'Design', count: 'Visual references needed', dot: '#D5B46A' },
  { name: 'Timeline', count: 'Anchor target launch date', dot: '#D5B46A' },
  { name: 'Responsibilities', count: 'Copy & media ownership', dot: '#827871' },
  { name: 'Constraints', count: 'Budget & revision limits', dot: '#F05A36' },
] as const;

function ScopeAtlasMiniIllustration() {
  return (
    <svg
      viewBox="0 0 360 154"
      fill="none"
      className="h-auto w-full"
      role="img"
      aria-label="Scope Atlas architectural diagram showing one central Project Hub connected to six requirement clusters"
    >
      <rect x="0.5" y="0.5" width="359" height="153" rx="10" fill="#171311" stroke="#3B2C26" />
      {/* Architectural perspective grid */}
      <path d="M24 128H336M44 106H316M64 84H296" stroke="#2D211D" strokeWidth="1" />
      {/* Ember & Brass structural connectors from central hub */}
      <path d="M180 77L76 42" stroke="#D8DC79" strokeOpacity="0.8" strokeWidth="1.25" />
      <path d="M180 77L180 28" stroke="#D8DC79" strokeOpacity="0.8" strokeWidth="1.25" />
      <path d="M180 77L284 42" stroke="#D5B46A" strokeWidth="1.25" />
      <path d="M180 77L284 112" stroke="#D5B46A" strokeWidth="1.25" />
      <path d="M180 77L180 126" stroke="#827871" strokeDasharray="3 3" strokeWidth="1.2" />
      <path d="M180 77L76 112" stroke="#F05A36" strokeWidth="1.25" />

      {/* Central Project Hub */}
      <rect x="136" y="61" width="88" height="32" rx="6" fill="#271C18" stroke="#D5B46A" strokeWidth="1.4" />
      <text x="180" y="75" textAnchor="middle" fill="#D5B46A" fontSize="8" fontFamily="monospace">
        PROJECT HUB
      </text>
      <text x="180" y="86" textAnchor="middle" fill="#F4EFE8" fontSize="9.5" fontWeight="600">
        Scope Atlas
      </text>

      {/* Six deterministic category nodes */}
      {[
        { x: 24, y: 28, label: 'Deliverables', color: '#3B7A57' },
        { x: 140, y: 12, label: 'Features', color: '#3B7A57' },
        { x: 256, y: 28, label: 'Design', color: '#D5B46A' },
        { x: 256, y: 98, label: 'Timeline', color: '#D5B46A' },
        { x: 132, y: 118, label: 'Responsibilities', color: '#827871' },
        { x: 24, y: 98, label: 'Constraints', color: '#B8422B' },
      ].map((n) => (
        <g key={n.label}>
          <rect
            x={n.x}
            y={n.y}
            width={n.label === 'Responsibilities' ? 96 : 80}
            height="24"
            rx="5"
            fill="#FBF8F3"
            stroke={n.color}
            strokeWidth="1.2"
          />
          <circle cx={n.x + 10} cy={n.y + 12} r="3" fill={n.color} />
          <text x={n.x + 18} y={n.y + 15} fill="#171311" fontSize="9" fontWeight="600">
            {n.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

export default function WorkspaceDashboardPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading, openAuthModal, logout } = useAuth();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthLoading) return;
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
  }, [user?.id, isAuthLoading]);

  const handleCreateProject = async (title = 'Untitled Scope Brief', starterPrompt?: string) => {
    setIsCreating(true);
    try {
      const prefs = loadPreferences();
      const outLang: ClarityLanguage =
        prefs.outputLanguage === 'ta' || prefs.outputLanguage === 'hi'
          ? prefs.outputLanguage
          : 'en';
      if (starterPrompt && typeof window !== 'undefined') {
        try {
          window.sessionStorage.setItem('briefready_starter_draft', starterPrompt);
        } catch {
          // ignore storage errors
        }
      }
      const created = await apiClient.createProject({
        title,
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
            {user ? (
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  setProjects([]);
                }}
                title={`Signed in as ${user.email}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-canvas)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand)] hover:text-[var(--text-primary)]"
              >
                <span>{user.name} · Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login', () => router.refresh())}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-canvas)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand)] hover:text-[var(--text-primary)]"
              >
                <span>Sign in</span>
              </button>
            )}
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
          /* First-Time User State — Guided Onboarding, Zero Empty KPI Cards, Example Starting Points */
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <section className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] p-6 sm:p-8">
                <p className="inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--brand)]">
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  Welcome to BriefReady
                </p>
                <h1 className="mt-3 font-editorial text-[36px] font-medium leading-[1.06] tracking-[-0.02em] text-[var(--text-primary)] sm:text-[42px]">
                  Turn your first client message into an evidence-backed scope brief.
                </h1>
                <p className="mt-3 max-w-xl text-[15px] leading-[1.65] text-[var(--text-secondary)]">
                  <strong>First step:</strong> paste an informal email, WhatsApp thread, or voice
                  note into the workspace composer. BriefReady extracts confirmed requirements with
                  exact source quotes, flags vague words, and builds your editable Scope Atlas.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <Button
                    size="lg"
                    isLoading={isCreating}
                    leftIcon={<Plus className="h-4 w-4" />}
                    onClick={() => void handleCreateProject()}
                  >
                    New Project
                  </Button>
                  <Link
                    href="/workflow-3d"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 transition-colors hover:text-[var(--brand)]"
                  >
                    Explore interactive sample atlas
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </section>

              {/* Example Project Starting Points */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-[15px] font-semibold text-[var(--text-primary)]">
                    Or start from an illustrative client message
                  </h2>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    Pre-fills composer · Never auto-sends
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {STARTER_EXAMPLES.map((starter) => (
                    <button
                      key={starter.id}
                      type="button"
                      disabled={isCreating}
                      onClick={() => void handleCreateProject(starter.title, starter.prompt)}
                      className="group flex flex-col justify-between rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-4 text-left transition-colors hover:border-[var(--brand)] disabled:opacity-60"
                    >
                      <div>
                        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--brand)]">
                          {starter.category}
                        </span>
                        <p className="mt-1.5 text-[14px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand)]">
                          {starter.title}
                        </p>
                        <p className="mt-1.5 line-clamp-3 text-[12.5px] leading-[1.55] text-[var(--text-secondary)]">
                          &ldquo;{starter.prompt}&rdquo;
                        </p>
                      </div>
                      <span className="mt-3 inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[var(--brand)]">
                        Load into composer
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </div>

            {/* Small Scope Atlas Architectural Illustration */}
            <aside className="rounded-[16px] border border-[#3B2C26] bg-[#171311] p-6 text-[#F4EFE8] lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#E5A18D]">
                  Scope Atlas Architecture
                </span>
                <span className="rounded-full border border-[#3B2C26] bg-[#271C18] px-2.5 py-0.5 font-mono text-[10px] text-[#D5B46A]">
                  Illustrative Preview
                </span>
              </div>

              <h2 className="mt-3 font-editorial text-[26px] font-medium leading-[1.12] text-[#F4EFE8]">
                Six structured clusters around one central hub.
              </h2>
              <p className="mt-2 text-[13.5px] leading-[1.6] text-[#CBBDB3]">
                Every real project you audit is deterministically mapped across six clusters with
                verbatim source offsets and linked clarification questions.
              </p>

              <div className="mt-5">
                <ScopeAtlasMiniIllustration />
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2">
                {PREVIEW_CLUSTERS.map((cluster) => (
                  <div
                    key={cluster.name}
                    className="rounded-[9px] border border-[#382923] bg-[#271C18] px-3 py-2.5"
                  >
                    <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#F4EFE8]">
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: cluster.dot }}
                        aria-hidden="true"
                      />
                      {cluster.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#A8988E]">{cluster.count}</p>
                  </div>
                ))}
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
                <h1 className="mt-1 font-sans text-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] sm:text-[36px]">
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
