'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { loadPreferences, savePreferences } from '@/lib/preferences';
import type { ClarityLanguage } from '@/types/brief';

export interface WelcomeSetupModalProps {
  isOpen: boolean;
  initialLanguage?: ClarityLanguage;
  onSkip: () => void;
  onStartDemo: (prefs: { language: ClarityLanguage; projectType: string }) => void;
  onStartOwnProject: (prefs: { language: ClarityLanguage; projectType: string }) => void;
}

const LANGUAGES: Array<{ id: ClarityLanguage; shortLabel: string }> = [
  { id: 'en', shortLabel: 'EN' },
  { id: 'ta', shortLabel: 'தமிழ்' },
  { id: 'hi', shortLabel: 'हिन्दी' },
];

const STORY_TABS = [
  {
    id: 'intake',
    label: '1. Messy Intake',
    copy: "Don't prompt BriefReady to invent a brief. Drop raw client chats, URLs, screenshots (Ctrl+V), or voice notes.",
  },
  {
    id: 'brief',
    label: '2. Zero-Fabrication Brief',
    copy: 'Only verified client words enter Confirmed Scope. Vague terms and date traps stay quarantined.',
  },
  {
    id: 'clarity',
    label: '3. Client Clarity Link',
    copy: 'Turn open gaps into a zero-login link your client answers in 30 seconds — no sign-up, no WhatsApp chasing.',
  },
  {
    id: 'guard',
    label: '4. Lock & Scope Guard',
    copy: 'Lock the signed .docx baseline and paste future client asks here to catch unpaid scope creep automatically.',
  },
] as const;

export function WelcomeSetupModal({
  isOpen,
  initialLanguage = 'en',
  onSkip,
  onStartDemo,
  onStartOwnProject,
}: WelcomeSetupModalProps) {
  const [activeTab, setActiveTab] = useState<number>(0);
  const [language, setLanguage] = useState<ClarityLanguage>(initialLanguage);

  useEffect(() => {
    setLanguage(initialLanguage);
  }, [initialLanguage]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        const existing = loadPreferences();
        savePreferences({ ...existing, outputLanguage: language, skipped: true, completedAt: null });
        onSkip();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveTab((prev) => (prev + 1) % STORY_TABS.length);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveTab((prev) => (prev - 1 + STORY_TABS.length) % STORY_TABS.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, language, onSkip]);

  if (!isOpen) return null;

  const currentTab = STORY_TABS[activeTab] ?? STORY_TABS[0];

  const persistCompletion = () => {
    const existing = loadPreferences();
    savePreferences({
      ...existing,
      outputLanguage: language,
      skipped: false,
      completedAt: new Date().toISOString(),
    });
  };

  const handleSkip = () => {
    const existing = loadPreferences();
    savePreferences({
      ...existing,
      outputLanguage: language,
      skipped: true,
      completedAt: null,
    });
    onSkip();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-setup-title"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
    >
      <div className="onboarding-card-in relative w-full max-w-[760px] rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-float)] sm:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="welcome-setup-title"
              className="font-editorial text-[26px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]"
            >
              How BriefReady works
            </h2>
            <p className="mt-1 font-sans text-xs text-[var(--text-secondary)]">
              Not another AI prompt box — a zero-fabrication scoping firewall.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 font-sans text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <span>Skip</span>
            <kbd className="rounded border border-[var(--border)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
              Esc
            </kbd>
          </button>
        </div>

        {/* Interactive 4-Tab Story Bar */}
        <div
          role="tablist"
          aria-label="How BriefReady works steps"
          className="mt-5 grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-canvas)] p-1 sm:grid-cols-4"
        >
          {STORY_TABS.map((tab, idx) => {
            const isActive = idx === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(idx)}
                className={`rounded-lg px-2.5 py-2 text-left font-sans text-[11.5px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[var(--bg-surface)] text-[var(--brand)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Story Visual Card + Copy */}
        <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg-canvas)] p-4 sm:p-5">
          {activeTab === 0 ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-3">
                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  <MessageSquare className="h-3 w-3 text-[var(--brand)]" aria-hidden="true" />
                  <span>Raw WhatsApp Thread</span>
                </div>
                <p className="mt-1.5 font-sans text-xs leading-relaxed text-[var(--text-primary)]">
                  &ldquo;Need a modern bakery store by Dec 20. 12 product pages + fast checkout. Photographer sends photos Dec 28.&rdquo;
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-1 font-sans text-[11px] font-medium text-[var(--text-secondary)]">
                  <Mic className="h-3 w-3 text-[var(--brand)]" aria-hidden="true" />
                  Voice note · EN / தமிழ் / हिन्दी
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-1 font-sans text-[11px] font-medium text-[var(--text-secondary)]">
                  <ImageIcon className="h-3 w-3 text-[var(--brand)]" aria-hidden="true" />
                  Screenshot paste (Ctrl+V)
                </span>
              </div>
            </div>
          ) : null}

          {activeTab === 1 ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="rounded-lg border border-[var(--tier-confirmed-border)] bg-[var(--tier-confirmed-bg)] p-2.5">
                <div className="flex items-center gap-1 font-sans text-[11px] font-semibold text-[var(--tier-confirmed-text)]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Confirmed Scope</span>
                </div>
                <p className="mt-1 font-sans text-xs font-medium text-[var(--text-primary)]">
                  12 product pages
                </p>
                <p className="mt-1 font-mono text-[10px] text-[var(--text-secondary)]">
                  &ldquo;12 product pages&rdquo;
                </p>
              </div>
              <div className="rounded-lg border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] p-2.5">
                <div className="flex items-center gap-1 font-sans text-[11px] font-semibold text-[var(--tier-unclear-text)]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Open Decision</span>
                </div>
                <p className="mt-1 font-sans text-xs font-medium text-[var(--text-primary)]">
                  Vague: &ldquo;modern&rdquo;
                </p>
                <p className="mt-1 font-mono text-[10px] text-[var(--text-secondary)]">
                  Quarantined for client
                </p>
              </div>
              <div className="rounded-lg border border-[var(--tier-danger-border)] bg-[var(--tier-danger-bg)] p-2.5">
                <div className="flex items-center gap-1 font-sans text-[11px] font-semibold text-[var(--tier-danger-text)]">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>CRITICAL Paradox</span>
                </div>
                <p className="mt-1 font-sans text-xs font-medium text-[var(--text-primary)]">
                  Photos Dec 28 &gt; Launch Dec 20
                </p>
                <p className="mt-1 font-mono text-[10px] text-[var(--text-secondary)]">
                  Blocks lock until resolved
                </p>
              </div>
            </div>
          ) : null}

          {activeTab === 2 ? (
            <div className="mx-auto max-w-[340px] rounded-2xl border-2 border-[var(--ink-border)] bg-[var(--bg-surface)] p-3 shadow-sm">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                <span className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-[var(--text-primary)]">
                  <Smartphone className="h-3 w-3 text-[var(--brand)]" aria-hidden="true" />
                  Zero-Login Client Link
                </span>
                <span className="rounded-full border border-[var(--border)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                  EN · தமிழ் · हिन्दी
                </span>
              </div>
              <p className="mt-2 font-sans text-[11.5px] font-medium text-[var(--text-primary)]">
                Photos arrive Dec 28, after Dec 20 launch. Which date moves?
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="rounded-lg border border-[var(--brand)] bg-[var(--brand-soft)] px-2 py-1 font-sans text-[10.5px] font-semibold text-[var(--brand)]">
                  ✓ Shift launch to Jan 5
                </span>
                <span className="rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)] px-2 py-1 font-sans text-[10.5px] text-[var(--text-secondary)]">
                  Use placeholder photos
                </span>
              </div>
            </div>
          ) : null}

          {activeTab === 3 ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between rounded-lg border border-[var(--tier-confirmed-border)] bg-[var(--tier-confirmed-bg)] px-3 py-2">
                <span className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-[var(--tier-confirmed-text)]">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Locked .docx Baseline v1
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[var(--tier-confirmed-text)]">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  PROTECTED
                </span>
              </div>
              <div className="rounded-lg border border-[var(--tier-danger-border)] bg-[var(--tier-danger-bg)] p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[11px] font-semibold text-[var(--tier-danger-text)]">
                    &ldquo;Can we also add a loyalty portal?&rdquo;
                  </span>
                  <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--tier-danger-text)]">
                    OUT OF SCOPE
                  </span>
                </div>
                <p className="mt-1 font-sans text-[11px] text-[var(--text-secondary)]">
                  Auto-drafts a 3-option polite Change-Order reply (Phase 2 · Trade-off Swap · Paid CO).
                </p>
              </div>
            </div>
          ) : null}

          <p className="mt-3.5 border-t border-[var(--border)]/60 pt-2.5 font-sans text-xs leading-relaxed text-[var(--text-secondary)]">
            {currentTab.copy}
          </p>
        </div>

        {/* Footer */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Left: Default Clarity Link language toggle */}
          <div className="flex items-center gap-2">
            <span className="font-sans text-[11px] font-medium text-[var(--text-muted)]">
              Clarity language:
            </span>
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)] p-0.5">
              {LANGUAGES.map((lang) => {
                const active = language === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => {
                      setLanguage(lang.id);
                      const existing = loadPreferences();
                      savePreferences({ ...existing, outputLanguage: lang.id });
                    }}
                    className={`rounded-md px-2 py-1 font-mono text-[10.5px] font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {lang.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: CTAs */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                persistCompletion();
                onStartOwnProject({ language, projectType: 'websites' });
              }}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-[var(--border)] bg-transparent px-3.5 font-sans text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              Skip to blank workspace
            </button>
            <button
              type="button"
              onClick={() => {
                persistCompletion();
                onStartDemo({ language, projectType: 'websites' });
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 font-sans text-xs font-semibold text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Start 60-Second Guided Tour</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
