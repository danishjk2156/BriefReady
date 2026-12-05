import { Link } from 'react-router-dom'
import {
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
  AlertOctagon,
} from 'lucide-react'
import { Navbar } from '../components/layout/Navbar'

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Paste the Raw Client Message',
    description:
      'Drop messy emails, Slack threads, or discovery notes into BriefReady. The original message stays pinned side-by-side for verification.',
    icon: FileText,
  },
  {
    step: '02',
    title: 'Run the Three-Tier Audit',
    description:
      'Requirements are separated into Confirmed, Unclear, and Missing — each anchored to direct quotations instead of AI guesswork.',
    icon: Sparkles,
  },
  {
    step: '03',
    title: 'Clarify, Lock & Defend Scope',
    description:
      'Send a no-login Clarity Link to your client, lock the approved baseline snapshot, and run Scope Creep Guard on every new ask.',
    icon: Lock,
  },
]

const CORE_FEATURES = [
  {
    title: 'Zero-Fabrication Three-Tier Audit',
    description:
      'Never let AI invent hidden assumptions. Every requirement is strictly audited into Confirmed, Unclear, or Missing with verbatim evidence quotes.',
    icon: ShieldCheck,
    accent: 'text-[#00D9FF] border-[#00D9FF]/30 bg-[#00D9FF]/10',
  },
  {
    title: 'Interactive Clarity Link (/c/:token)',
    description:
      'Turn open questions into a clean, mobile-first client form with segmented choices, toggles, and date pickers — no client account required.',
    icon: Link2,
    accent: 'text-[#386BFF] border-[#386BFF]/35 bg-[#386BFF]/15',
  },
  {
    title: 'Baseline Lock & Scope Creep Guard',
    description:
      'Freeze approved requirements with full provenance, then classify later client requests as In-Scope, Grey Area, or Out-of-Scope with ready change-order replies.',
    icon: ShieldAlert,
    accent: 'text-amber-300 border-amber-400/30 bg-amber-500/10',
  },
]

const BENEFITS = [
  'Eliminates unspoken assumptions before coding starts',
  'Tracks requirement provenance across Original Request, Clarity Link, Change Order, and Manual Edits',
  'Computes live Scope Readiness: Confirmed / (Confirmed + Unclear + Missing) × 100',
  'Generates evidence-backed Change-Order replies in seconds',
]

export function LandingPage() {
  return (
    <div className="br-grid-bg min-h-screen bg-[#080B1E] text-[#F5F7FF]">
      <Navbar variant="landing" />

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden px-4 pt-16 pb-20 sm:px-6 lg:px-8 lg:pt-24 lg:pb-28">
          <div className="mx-auto max-w-7xl">
            <div className="grid items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#00D9FF]/30 bg-[#111B38]/85 px-3.5 py-1.5 text-xs font-medium text-[#00D9FF]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Zero-Fabrication Scoping Firewall
                </div>

                <h1 className="mt-6 text-4xl leading-[1.1] font-extrabold tracking-tight text-[#F5F7FF] sm:text-5xl lg:text-6xl">
                  Turn vague client messages into{' '}
                  <span className="bg-gradient-to-r from-[#00D9FF] to-[#386BFF] bg-clip-text text-transparent">
                    evidence-backed
                  </span>{' '}
                  project briefs.
                </h1>

                <p className="mt-5 max-w-xl text-base leading-relaxed text-[#94A3C8] sm:text-lg">
                  BriefReady audits raw client requests into Confirmed, Unclear, and Missing
                  requirements anchored to exact quotations — then locks your baseline and guards
                  against silent scope creep.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <Link
                    to="/workspace"
                    className="br-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm"
                  >
                    Get Started
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <a
                    href="#features"
                    className="br-btn-secondary inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold"
                  >
                    Explore Features
                  </a>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-6 border-t border-[#386BFF]/20 pt-6 text-xs text-[#94A3C8]">
                  <span className="inline-flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#00D9FF]" />
                    Source-quoted evidence
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#00D9FF]" />
                    No-login client clarity links
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#00D9FF]" />
                    Immutable baseline snapshots
                  </span>
                </div>
              </div>

              {/* Product Preview / Dashboard Illustration */}
              <div className="lg:col-span-6">
                <div className="br-glass-card-glow relative rounded-2xl p-5 sm:p-6">
                  <div className="flex items-center justify-between border-b border-[#386BFF]/20 pb-4">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#00D9FF]" />
                      <span className="ml-2 font-mono text-xs text-[#94A3C8]">
                        BriefReady Audit Preview
                      </span>
                    </div>
                    <span className="rounded-full border border-[#00D9FF]/35 bg-[#00D9FF]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#00D9FF]">
                      Three-Tier Audit
                    </span>
                  </div>

                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#386BFF]/25 bg-[#080B1E]/80 p-4">
                      <p className="text-[11px] font-semibold tracking-wider text-[#94A3C8] uppercase">
                        Original Request Snippet
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-[#CBD5F5]">
                        “We need an admin portal with Stripe billing before the trade show, plus
                        maybe mobile push alerts later.”
                      </p>
                      <div className="mt-3 flex items-center gap-1.5 text-[11px] text-[#00D9FF]">
                        <Quote className="h-3.5 w-3.5" />
                        <span>Evidence pinned for audit comparison</span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#00D9FF]/30 bg-[#0D1330]/90 p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold tracking-wider text-[#94A3C8] uppercase">
                          Scope Readiness
                        </span>
                        <span className="font-mono text-sm font-bold text-[#00D9FF]">
                          Formula-Driven
                        </span>
                      </div>
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#080B1E]">
                        <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#386BFF] to-[#00D9FF]" />
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-2 text-center font-mono text-[11px]">
                        <div className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 py-1 text-emerald-300">
                          Confirmed
                        </div>
                        <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 py-1 text-amber-300">
                          Unclear
                        </div>
                        <div className="rounded-lg border border-rose-400/25 bg-rose-500/10 py-1 text-rose-300">
                          Missing
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    <div className="flex items-center justify-between rounded-xl border border-emerald-400/25 bg-[#080B1E]/75 px-3.5 py-2.5 text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-[#F5F7FF]">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        Stripe Billing Integration
                      </span>
                      <span className="rounded-full border border-[#386BFF]/35 bg-[#386BFF]/15 px-2 py-0.5 text-[10px] text-[#9EC0FF]">
                        Original Request
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-amber-400/25 bg-[#080B1E]/75 px-3.5 py-2.5 text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-[#F5F7FF]">
                        <HelpCircle className="h-4 w-4 text-amber-400" />
                        Exact Trade Show Launch Date
                      </span>
                      <span className="rounded-full border border-[#00D9FF]/35 bg-[#00D9FF]/10 px-2 py-0.5 text-[10px] text-[#7AEFFF]">
                        Queued for Clarity Link
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-rose-400/25 bg-[#080B1E]/75 px-3.5 py-2.5 text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-[#F5F7FF]">
                        <AlertOctagon className="h-4 w-4 text-rose-400" />
                        Push Notification Platform & SLA
                      </span>
                      <span className="rounded-full border border-rose-400/30 bg-rose-500/10 px-2 py-0.5 text-[10px] text-rose-200">
                        Missing Spec
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-t border-[#386BFF]/15 bg-[#0D1330]/55 px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="max-w-2xl">
              <p className="font-mono text-xs font-semibold tracking-wider text-[#00D9FF] uppercase">
                How It Works
              </p>
              <h2 className="mt-2 text-3xl font-bold text-[#F5F7FF] sm:text-4xl">
                From ambiguous message to locked contract baseline
              </h2>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {HOW_IT_WORKS_STEPS.map(({ step, title, description, icon: Icon }) => (
                <div key={step} className="br-glass-card rounded-2xl p-6 transition-transform hover:-translate-y-1">
                  <div className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#00D9FF]/30 bg-[#00D9FF]/10 text-[#00D9FF]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="font-mono text-sm font-bold text-[#386BFF]">{step}</span>
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-[#F5F7FF]">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#94A3C8]">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Three Main Feature Cards */}
        <section id="features" className="px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="max-w-2xl">
              <p className="font-mono text-xs font-semibold tracking-wider text-[#00D9FF] uppercase">
                Core Capabilities
              </p>
              <h2 className="mt-2 text-3xl font-bold text-[#F5F7FF] sm:text-4xl">
                Built to enforce scoping discipline at every handoff
              </h2>
            </div>

            <div className="mt-12 grid gap-6 lg:grid-cols-3">
              {CORE_FEATURES.map(({ title, description, icon: Icon, accent }) => (
                <article
                  key={title}
                  className="br-glass-card-glow flex flex-col justify-between rounded-2xl p-7 transition-all hover:border-[#00D9FF]/45"
                >
                  <div>
                    <div className={`inline-flex h-12 w-12 items-center justify-center rounded-xl border ${accent}`}>
                      <Icon className="h-6 w-6" />
                    </div>
                    <h3 className="mt-5 text-xl font-bold text-[#F5F7FF]">{title}</h3>
                    <p className="mt-3 text-sm leading-relaxed text-[#94A3C8]">{description}</p>
                  </div>
                  <Link
                    to="/workspace"
                    className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#00D9FF] hover:underline"
                  >
                    Open in Workspace
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Benefits Section */}
        <section id="benefits" className="border-t border-[#386BFF]/15 bg-[#0D1330]/55 px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="br-glass-card-glow grid items-center gap-8 rounded-3xl p-8 sm:p-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <p className="font-mono text-xs font-semibold tracking-wider text-[#00D9FF] uppercase">
                  Why BriefReady
                </p>
                <h2 className="mt-2 text-2xl font-bold text-[#F5F7FF] sm:text-3xl">
                  Stop absorbing unquoted work as “included”
                </h2>
                <ul className="mt-6 space-y-3.5">
                  {BENEFITS.map((benefit) => (
                    <li key={benefit} className="flex items-start gap-3 text-sm text-[#CBD5F5]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00D9FF]" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-col items-start gap-4 lg:col-span-5 lg:items-end">
                <Link
                  to="/workspace"
                  className="br-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-4 text-sm sm:w-auto"
                >
                  Launch BriefReady Workspace
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/clarity-link"
                  className="br-btn-secondary inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-medium sm:w-auto"
                >
                  Manage Clarity Links
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#386BFF]/20 bg-[#080B1E] px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 text-xs text-[#94A3C8] sm:flex-row">
          <p>
            <span className="font-semibold text-[#F5F7FF]">BriefReady</span> — Zero-Fabrication
            Scoping Firewall
          </p>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/workspace" className="hover:text-[#00D9FF]">
              Workspace
            </Link>
            <Link to="/clarity-link" className="hover:text-[#00D9FF]">
              Clarity Link
            </Link>
            <Link to="/baseline" className="hover:text-[#00D9FF]">
              Baseline Lock
            </Link>
            <Link to="/scope-guard" className="hover:text-[#00D9FF]">
              Scope Guard
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
