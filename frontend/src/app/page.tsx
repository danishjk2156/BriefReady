'use client'

import React from 'react'
import Link from 'next/link'
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  HelpCircle,
  Link2,
  Lock,
  Quote,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { IntakeAuditForm } from '@/components/intake/IntakeAuditForm'
import { AppHeader } from '@/components/ui/AppHeader'
import { isApiConfigured } from '@/lib/apiClient'

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Paste or Dictate the Client Message',
    desc: 'Drop raw emails, chats, or voice-dictated notes (supports 8 languages + RTL). Original wording stays pinned side-by-side.',
    icon: FileText,
  },
  {
    step: '02',
    title: 'Run the Three-Tier Audit',
    desc: 'Extracts Deliverables, Features, Constraints, Dates, and Responsibilities into Confirmed, Unclear, and Missing with exact quotes.',
    icon: Sparkles,
  },
  {
    step: '03',
    title: 'Clarify, Lock & Defend Scope',
    desc: 'Send a 60-second no-login Clarity Link, lock an immutable Baseline Snapshot, and run Scope Creep Guard on new asks.',
    icon: Lock,
  },
]

const FEATURE_CARDS = [
  {
    title: 'Zero-Fabrication Three-Tier Audit',
    desc: 'Never let AI invent hidden assumptions. Hovering any Confirmed or Unclear card highlights its exact character offset in the source message.',
    icon: ShieldCheck,
  },
  {
    title: 'Interactive Clarity Link (/c/:token)',
    desc: 'Mobile-first, no-login micro-form with date pickers, option pills, binary toggles, and mandatory custom text fallback that updates your workspace live.',
    icon: Link2,
  },
  {
    title: 'Baseline Lock & Scope Creep Guard',
    desc: 'Freeze confirmed requirements with timestamped provenance, then diff new client requests into In-Scope, Grey Area, or Out-of-Scope.',
    icon: ShieldAlert,
  },
]

const BENEFITS = [
  'Eliminates unspoken assumptions before engineering or design starts',
  'Tracks immutable provenance tags: [Original Request], [Clarity Link], [Manual Edit], [Change Order]',
  'Computes live Scope Readiness: round(Confirmed / (Confirmed + Unclear + Missing) × 100)',
  'Drafts polite, evidence-backed Change-Order replies without auto-sending',
]

export default function LandingAndIntakePage() {
  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <AppHeader
        showLandingNav
        rightSlot={
          <div className="hidden items-center gap-2 sm:flex">
            <Link
              href="/scope-guard"
              className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--brand)]"
            >
              Scope Guard
            </Link>
            <a
              href="#intake"
              className="rounded-[8px] bg-[var(--brand)] px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-95 dark:bg-gradient-to-r dark:from-[#00D9FF] dark:to-[#386BFF] dark:text-[#060919]"
            >
              Get Started
            </a>
          </div>
        }
      />

      <main>
        {!isApiConfigured() && (
          <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6">
            <div className="flex items-start gap-3 rounded-[12px] border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] px-4 py-3 text-xs text-[var(--tier-unclear-text)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <strong>Backend API not configured:</strong> Set{' '}
                <code className="font-mono font-semibold">NEXT_PUBLIC_API_BASE_URL</code> in{' '}
                <code className="font-mono font-semibold">frontend/.env.local</code> once your
                backend server is running. Live API actions report unavailable routes cleanly without
                fake mocks.
              </div>
            </div>
          </div>
        )}

        {/* Hero + Live Intake */}
        <section className="px-4 pt-12 pb-16 sm:px-6 lg:pt-16 lg:pb-20">
          <div className="mx-auto grid max-w-7xl items-start gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--brand-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--brand)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Zero-Fabrication Scoping Firewall
              </div>

              <h1 className="text-3xl leading-[1.12] font-extrabold tracking-tight text-[var(--text-primary)] sm:text-5xl">
                Turn vague client messages into{' '}
                <span className="text-[var(--brand)] dark:bg-gradient-to-r dark:from-[#00D9FF] dark:to-[#386BFF] dark:bg-clip-text dark:text-transparent">
                  evidence-backed
                </span>{' '}
                project briefs.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
                BriefReady audits messy client requests into Confirmed, Unclear, and Missing
                requirements anchored to exact quotations — then collects 60-second client sign-offs
                and blocks mid-project scope creep.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="#intake"
                  className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--brand)] px-5 py-3 text-sm font-semibold text-white transition-all hover:opacity-95 dark:bg-gradient-to-r dark:from-[#00D9FF] dark:to-[#386BFF] dark:text-[#060919] dark:shadow-[0_8px_24px_-8px_rgba(0,217,255,0.5)]"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href="#features"
                  className="inline-flex items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] px-5 py-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand)]"
                >
                  Explore Features
                </a>
              </div>

              {/* Dashboard Preview Card */}
              <div className="br-glow-card p-5">
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                  <span className="font-mono text-xs text-[var(--text-muted)]">
                    Audit Workspace Preview
                  </span>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--brand-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--brand)]">
                    Three-Tier Audit
                  </span>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-3.5">
                    <p className="font-mono text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                      Pinned Source Snippet
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      “Need a modern portfolio site ASAP with Stripe billing and 5 pages.”
                    </p>
                    <p className="mt-2 flex items-center gap-1 text-[11px] text-[var(--brand)]">
                      <Quote className="h-3 w-3" />
                      Character-offset verified
                    </p>
                  </div>

                  <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-3.5">
                    <p className="font-mono text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                      Scope Readiness Formula
                    </p>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div className="h-full w-2/3 rounded-full bg-[var(--brand)]" />
                    </div>
                    <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center font-mono text-[10px]">
                      <span className="rounded border border-[var(--tier-confirmed-border)] bg-[var(--tier-confirmed-bg)] py-1 text-[var(--tier-confirmed-text)]">
                        Confirmed
                      </span>
                      <span className="rounded border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] py-1 text-[var(--tier-unclear-text)]">
                        Unclear
                      </span>
                      <span className="rounded border border-[var(--tier-missing-border)] bg-[var(--tier-missing-bg)] py-1 text-[var(--tier-missing-text)]">
                        Missing
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between rounded-[8px] border border-[var(--tier-confirmed-border)] bg-[var(--bg-app)] px-3 py-2">
                    <span className="inline-flex items-center gap-2 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      5-Page Portfolio + Stripe Billing
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      [Original Request]
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-[8px] border border-[var(--tier-unclear-border)] bg-[var(--bg-app)] px-3 py-2">
                    <span className="inline-flex items-center gap-2 font-medium">
                      <HelpCircle className="h-3.5 w-3.5 text-amber-500" />
                      Flagged Vague: “modern”, “ASAP”
                    </span>
                    <span className="font-mono text-[10px] text-[var(--brand)]">Clarity Link</span>
                  </div>
                  <div className="flex items-center justify-between rounded-[8px] border border-[var(--tier-missing-border)] bg-[var(--bg-app)] px-3 py-2">
                    <span className="inline-flex items-center gap-2 font-medium">
                      <AlertOctagon className="h-3.5 w-3.5 text-rose-500" />
                      Hosting Ownership & Copy Deadline
                    </span>
                    <span className="font-mono text-[10px] text-[var(--tier-missing-text)]">
                      To be confirmed
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <IntakeAuditForm id="intake" />
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-t border-[var(--border)] bg-[var(--bg-subtle)]/50 px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-7xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--brand)]">
              How It Works
            </p>
            <h2 className="mt-2 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
              From ambiguous message to locked contract baseline
            </h2>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {HOW_IT_WORKS.map(({ step, title, desc, icon: Icon }) => (
                <div key={step} className="br-surface-card p-6">
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--brand)]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="font-mono text-sm font-bold text-[var(--brand)]">{step}</span>
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-[var(--text-primary)]">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Three Main Feature Cards */}
        <section id="features" className="px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-7xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--brand)]">
              Core Capabilities
            </p>
            <h2 className="mt-2 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
              Built to enforce scoping discipline at every handoff
            </h2>

            <div className="mt-10 grid gap-6 lg:grid-cols-3">
              {FEATURE_CARDS.map(({ title, desc, icon: Icon }) => (
                <article key={title} className="br-glow-card flex flex-col justify-between p-6">
                  <div>
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--brand)]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="mt-4 text-lg font-bold text-[var(--text-primary)]">{title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{desc}</p>
                  </div>
                  <a
                    href="#intake"
                    className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand)] hover:underline"
                  >
                    Try in BriefReady
                    <ArrowRight className="h-4 w-4" />
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Benefits */}
        <section id="benefits" className="border-t border-[var(--border)] bg-[var(--bg-subtle)]/50 px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-7xl">
            <div className="br-glow-card grid items-center gap-8 p-8 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--brand)]">
                  Why BriefReady
                </p>
                <h2 className="mt-2 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
                  Stop absorbing unquoted work as “included”
                </h2>
                <ul className="mt-5 space-y-3">
                  {BENEFITS.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-[var(--text-secondary)]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-col gap-3 lg:col-span-5 lg:items-end">
                <a
                  href="#intake"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-[10px] bg-[var(--brand)] px-6 py-3.5 text-sm font-semibold text-white transition-opacity hover:opacity-95 dark:bg-gradient-to-r dark:from-[#00D9FF] dark:to-[#386BFF] dark:text-[#060919] sm:w-auto"
                >
                  Run Free Scoping Audit
                  <ArrowRight className="h-4 w-4" />
                </a>
                <Link
                  href="/workspace"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] px-6 py-3 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand)] sm:w-auto"
                >
                  Open Workspace Hub
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--bg-app)] px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 text-xs text-[var(--text-muted)] sm:flex-row">
          <p>
            <strong className="text-[var(--text-primary)]">BriefReady</strong> — Zero-Fabrication
            Scoping Firewall
          </p>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#intake" className="hover:text-[var(--brand)]">
              Intake
            </a>
            <Link href="/workspace" className="hover:text-[var(--brand)]">
              Workspace
            </Link>
            <Link href="/scope-guard" className="hover:text-[var(--brand)]">
              Scope Guard
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
