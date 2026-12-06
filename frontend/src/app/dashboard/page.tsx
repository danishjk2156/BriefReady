'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  Clock,
  FolderKanban,
  HelpCircle,
  Lock,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { AttachmentUploader } from '@/components/intake/AttachmentUploader';
import { VoiceInputButton } from '@/components/intake/VoiceInputButton';
import { Button } from '@/components/ui/Button';
import { CardBody, CardContainer, CardItem } from '@/components/ui/ThreeDCard';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/apiClient';
import { buildHistory } from '@/lib/journey/history';
import { loadPreferences } from '@/lib/preferences';
import type { BackendHealthResponse, BriefDetail } from '@/types/brief';

/**
 * DecisionOS-inspired Operational Command Center for BriefReady:
 * - Workspace Greeting & Overall Scope Operating Score (derived from real briefs)
 * - Quick Natural-Language / Voice Capture bar -> live 3D Scope Atlas
 * - 4 Aceternity 3D KPI Cards
 * - Active Projects + Dark Operational Panel (Pending Decision Queue & Provenance Feed)
 */
export default function CommandCenterPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [briefs, setBriefs] = useState<BriefDetail[]>([]);
  const [health, setHealth] = useState<BackendHealthResponse | null>(null);
  const [healthChecked, setHealthChecked] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [quickPrompt, setQuickPrompt] = useState('');
  const [quickInputMethod, setQuickInputMethod] = useState<'paste' | 'voice' | 'attachment'>('paste');
  const [showUploader, setShowUploader] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [roleLabel, setRoleLabel] = useState<string | null>(null);

  useEffect(() => {
    const prefs = loadPreferences();
    if (prefs.role) setRoleLabel(prefs.role);

    let active = true;
    apiClient
      .checkHealth()
      .then((res) => {
        if (active) {
          setHealth(res);
          setHealthChecked(true);
        }
      })
      .catch(() => {
        if (active) setHealthChecked(true);
      });

    apiClient
      .listBriefs()
      .then((res) => {
        if (active) setBriefs(res.briefs);
      })
      .catch(() => {
        if (active) showToast('Could not load saved briefs from backend.', 'error');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [showToast]);

  const stats = useMemo(() => {
    const totalBriefs = briefs.length;
    const confirmedItems = briefs.reduce(
      (sum, b) => sum + b.items.filter((i) => i.tier === 'CONFIRMED').length,
      0
    );
    const openQuestions = briefs.reduce((sum, b) => sum + b.questions.length, 0);
    const lockedCount = briefs.filter((b) => b.isLocked).length;
    const avgReadiness =
      totalBriefs > 0
        ? Math.round(briefs.reduce((sum, b) => sum + b.readinessScore, 0) / totalBriefs)
        : 0;
    const scopeAlerts = briefs.reduce(
      (sum, b) =>
        sum +
        (b.scopeChecks ?? []).reduce(
          (s, chk) => s + chk.summary.outOfScopeCount + chk.summary.greyAreaCount,
          0
        ),
      0
    );
    return { totalBriefs, confirmedItems, openQuestions, lockedCount, avgReadiness, scopeAlerts };
  }, [briefs]);

  const decisionQueue = useMemo(() => {
    return briefs
      .filter((b) => !b.isLocked && b.questions.length > 0)
      .flatMap((b) =>
        b.questions.slice(0, 2).map((q) => ({
          briefId: b.id,
          briefTitle: b.title,
          question: q,
        }))
      )
      .sort((a, b) => {
        const rank = { HIGH: 0, MEDIUM: 1, LOW: 2 };
        return rank[a.question.priority] - rank[b.question.priority];
      })
      .slice(0, 6);
  }, [briefs]);

  const recentEvents = useMemo(() => {
    return briefs
      .flatMap((b) =>
        buildHistory(b)
          .slice(0, 3)
          .map((ev) => ({ ...ev, briefId: b.id, briefTitle: b.title }))
      )
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, 8);
  }, [briefs]);

  const handleQuickAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickPrompt.trim();
    if (trimmed.length < 10) {
      showToast('Enter at least 10 characters from a client message.', 'error');
      return;
    }
    setIsCreating(true);
    try {
      const created = await apiClient.createAuditStream({
        rawMessage: trimmed,
        sourceLanguage: 'auto',
        outputLanguage: 'en',
        inputMethod: quickInputMethod,
      });
      router.push(`/brief/${created.id}?view=atlas`);
    } catch (err) {
      setIsCreating(false);
      showToast(err instanceof Error ? err.message : 'Audit failed.', 'error');
    }
  };

  const kpis = [
    {
      label: 'Active Projects',
      value: stats.totalBriefs,
      sub: `${stats.lockedCount} baseline locked`,
      icon: FolderKanban,
      tone: 'text-[var(--brand)]',
    },
    {
      label: 'Verified Requirements',
      value: stats.confirmedItems,
      sub: 'Quote-matched or client-signed',
      icon: CheckCircle2,
      tone: 'text-[var(--tier-confirmed-text)]',
    },
    {
      label: 'Open Decisions',
      value: stats.openQuestions,
      sub: 'Awaiting clarification / Clarity Link',
      icon: HelpCircle,
      tone: 'text-[var(--tier-unclear-text)]',
    },
    {
      label: 'ScopeGuard Flags',
      value: stats.scopeAlerts,
      sub: 'Out-of-scope & grey-area alerts',
      icon: ShieldAlert,
      tone: 'text-[var(--tier-danger-text)]',
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* DecisionOS-style Dark Command Header + Quick Natural-Language / Voice Capture */}
      <section className="dark rounded-[20px] border border-[#293235] bg-[#141819] p-5 text-[#F1F2EE] shadow-[0_18px_42px_rgba(20,24,25,0.22)] sm:p-7">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#2BC0AE]">
                BriefReady Command Center{roleLabel ? ` · ${roleLabel}` : ''}
              </p>
              {healthChecked ? (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                    health
                      ? 'border-[#26845D]/40 bg-[#26845D]/20 text-[#A5DDB4]'
                      : 'border-[#E9A9A1]/40 bg-[#B84B48]/20 text-[#F4A39A]'
                  }`}
                >
                  <Activity className="h-3 w-3" aria-hidden="true" />
                  {health
                    ? `${health.service} · Phase ${health.phase} Live`
                    : `Backend offline (${apiClient.apiBaseUrl})`}
                </span>
              ) : null}
            </div>
            <h1 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              Every project scope, open decision and locked baseline in one view.
            </h1>
          </div>

          <div className="flex items-center gap-3 rounded-[14px] border border-[#2C3639] bg-[#1B2224] px-4 py-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#9DA8A5]">
                Operating Scope Score
              </p>
              <p className="font-display text-2xl font-extrabold text-[#2BC0AE]">
                {stats.totalBriefs > 0 ? `${stats.avgReadiness}%` : '—'}
              </p>
            </div>
            <div className="h-9 w-px bg-[#2E383B]" aria-hidden="true" />
            <div className="text-xs text-[#A7AFAB]">
              <p className="font-semibold text-[#F1F2EE]">{stats.lockedCount} locked</p>
              <p>{stats.openQuestions} open items</p>
            </div>
          </div>
        </div>

        {/* Quick Voice / Text Capture Bar */}
        <form onSubmit={handleQuickAudit} className="mt-6 space-y-2.5">
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              dir="auto"
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder='Paste or dictate a new client message — e.g., "Need a modern portfolio website ASAP with five pages and a contact form."'
              aria-label="Quick client request capture"
              className="h-12 flex-1 rounded-[12px] border border-[#2F3A3D] bg-[#1C2325] px-4 text-sm text-[#F1F2EE] placeholder:text-[#7E8986] focus:border-[#2BC0AE] focus:outline-none"
            />
            <Button
              type="submit"
              isLoading={isCreating}
              className="h-12 rounded-[12px] bg-[var(--brand)] px-5 font-semibold text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
              leftIcon={<Sparkles className="h-4 w-4" />}
            >
              Build 3D Scope Atlas
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <VoiceInputButton
                languageCode="en-IN"
                maxDurationSec={60}
                onTranscript={(text, isFinal) => {
                  if (!isFinal) return;
                  setQuickPrompt((prev) => `${prev}${prev.trim() ? ' ' : ''}${text}`);
                  setQuickInputMethod('voice');
                }}
                onError={(msg) => showToast(msg, 'error')}
              />
              <button
                type="button"
                onClick={() => setShowUploader((v) => !v)}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#2F3A3D] bg-[#1C2325] px-3 text-xs font-medium text-[#E5EAE8] hover:border-[#2BC0AE]"
              >
                {showUploader ? 'Hide PDF / OCR Upload' : 'Upload PDF / DOCX / Screenshot (OCR)'}
              </button>
            </div>
            <Link
              href="/new"
              className="font-mono text-xs text-[#A7AFAB] hover:text-[#2BC0AE]"
            >
              Full streaming intake &amp; 3-language output →
            </Link>
          </div>
          {showUploader ? (
            <div className="pt-2 text-[var(--text-primary)]">
              <AttachmentUploader
                onExtracted={(res) => {
                  setQuickPrompt((prev) =>
                    prev.trim() ? `${prev.trim()}\n\n${res.extractedText}` : res.extractedText
                  );
                  setQuickInputMethod('attachment');
                  setShowUploader(false);
                  showToast(
                    `Extracted text from ${res.sourceType.toUpperCase()} — ready to audit.`,
                    'success'
                  );
                }}
                onError={(msg) => showToast(msg, 'error')}
              />
            </div>
          ) : null}
        </form>
      </section>

      {/* 4 Aceternity 3D KPI Cards */}
      <section aria-label="Workspace metrics" className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <CardContainer key={kpi.label} tiltDivisor={20}>
              <CardBody className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] p-4 shadow-sm transition-colors hover:border-[var(--brand)]">
                <CardItem translateZ={20} className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {kpi.label}
                  </span>
                  <Icon className={`h-4 w-4 ${kpi.tone}`} aria-hidden="true" />
                </CardItem>
                <CardItem
                  as="p"
                  translateZ={36}
                  className="mt-2 font-display text-3xl font-extrabold text-[var(--text-primary)]"
                >
                  {kpi.value}
                </CardItem>
                <CardItem as="p" translateZ={16} className="mt-1 text-xs text-[var(--text-secondary)]">
                  {kpi.sub}
                </CardItem>
              </CardBody>
            </CardContainer>
          );
        })}
      </section>

      {/* Main Split: Left Active Projects, Right Dark Operational Decision & Activity Panel */}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        {/* Active Projects List */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
              Active Project Scopes ({briefs.length})
            </h2>
            <Link
              href="/new"
              className="text-xs font-semibold text-[var(--brand)] hover:underline"
            >
              + New Project
            </Link>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              <div className="skeleton-shimmer h-28 rounded-[14px]" />
              <div className="skeleton-shimmer h-28 rounded-[14px]" />
            </div>
          ) : briefs.length === 0 ? (
            <div className="rounded-[16px] border border-dashed border-[var(--border)] bg-[var(--bg-surface)] p-8 text-center">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                No project briefs saved yet.
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Paste a client message above to generate your first 3D Scope Atlas.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {briefs.map((brief) => (
                <article
                  key={brief.id}
                  className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] p-4 transition-colors hover:border-[var(--brand)]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                          {brief.title}
                        </h3>
                        {brief.isLocked ? (
                          <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tier-confirmed">
                            <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                            LOCKED
                          </span>
                        ) : (
                          <span className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tier-unclear">
                            {brief.questions.length} OPEN
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 font-mono text-xs text-[var(--text-secondary)]">
                        &ldquo;{brief.rawMessage}&rdquo;
                      </p>
                    </div>
                    <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-xs font-bold text-[var(--text-primary)]">
                      {brief.readinessScore}% ready
                    </span>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                    <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[var(--text-muted)]">
                      <span>{brief.items.length} items</span>
                      <span>·</span>
                      <span>{brief.vagueTerms.length} vague flags</span>
                      <span>·</span>
                      <span>{(brief.scopeChecks ?? []).length} ScopeGuard checks</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/brief/${brief.id}?view=atlas`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-[var(--brand)] px-3 text-xs font-semibold text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
                      >
                        <Box className="h-3.5 w-3.5" aria-hidden="true" />
                        3D Atlas
                      </Link>
                      <Link
                        href={`/brief/${brief.id}/guard`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--border)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                      >
                        <ShieldAlert className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                        Guard
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* DecisionOS-Style Dark Operational Panel: Pending Decision Queue + Activity Trail */}
        <aside className="space-y-5">
          <div className="rounded-[18px] border border-[#293235] bg-[#141819] p-5 text-[#F1F2EE]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-base font-bold">
                <AlertTriangle className="h-4 w-4 text-[var(--amber)]" aria-hidden="true" />
                Pending Decision Queue
              </h2>
              <span className="font-mono text-[11px] text-[#9DA8A5]">
                {decisionQueue.length} priority items
              </span>
            </div>

            {decisionQueue.length === 0 ? (
              <p className="mt-3 text-xs text-[#9DA8A5]">
                No pending clarification decisions across your active briefs.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {decisionQueue.map(({ briefId, briefTitle, question }) => (
                  <li
                    key={question.id}
                    className="rounded-[12px] border border-[#2A3336] bg-[#1B2224] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-[10px] uppercase tracking-wider text-[var(--amber)]">
                        {briefTitle}
                      </span>
                      <span className="rounded-full border border-[#3B474A] px-2 py-0.5 font-mono text-[9.5px] text-[#E5EAE8]">
                        {question.priority}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#F1F2EE]">
                      {question.question}
                    </p>
                    <Link
                      href={`/brief/${briefId}?view=atlas#interview`}
                      className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#2BC0AE] hover:underline"
                    >
                      Resolve in 3D workspace
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-[18px] border border-[#293235] bg-[#141819] p-5 text-[#F1F2EE]">
            <h2 className="flex items-center gap-2 font-display text-base font-bold">
              <Clock className="h-4 w-4 text-[#2BC0AE]" aria-hidden="true" />
              Operational Provenance Stream
            </h2>

            {recentEvents.length === 0 ? (
              <p className="mt-3 text-xs text-[#9DA8A5]">No recorded events yet.</p>
            ) : (
              <ol className="mt-4 space-y-2.5">
                {recentEvents.map((ev) => (
                  <li
                    key={`${ev.briefId}:${ev.id}`}
                    className="border-s-2 border-[#2C3A3D] ps-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#8F9B98]">
                      <span className="text-[#9BB9E4]">{ev.source}</span>
                      <span>·</span>
                      <Link href={`/brief/${ev.briefId}`} className="hover:text-[#F1F2EE] hover:underline">
                        {ev.briefTitle}
                      </Link>
                    </div>
                    <p className="mt-0.5 font-medium text-[#E6ECEA]">{ev.title}</p>
                    {ev.detail ? (
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-[#9AA6A3]">{ev.detail}</p>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
