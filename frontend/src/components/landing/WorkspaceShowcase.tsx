'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Copy, Link2, Lock, Plus } from 'lucide-react';
import {
  CANONICAL_DEMO_PROJECT_ID,
  CANONICAL_DEMO_TITLE,
  DEMO_EXAMPLES,
} from '@/components/landing/demoData';
import { EvidenceText, type EvidenceMark } from '@/components/landing/EvidenceText';
import { ScrollDepthStage } from '@/components/ui/ScrollDepthStage';
import { useToast } from '@/components/ui/Toast';
import { copyToClipboard } from '@/lib/clipboard';
import { summarizeReadiness } from '@/lib/readiness';

type DemoLang = 'en' | 'ta' | 'hi';

const EXAMPLE = DEMO_EXAMPLES[0];

const CLARITY_COPY: Record<
  DemoLang,
  { q1: string; q2: string; choices: string[]; cta: string }
> = {
  en: {
    q1: EXAMPLE.questions[0].question,
    q2: EXAMPLE.questions[1].question,
    choices: EXAMPLE.questions[1].options ?? ['Client supplies all', 'Freelancer writes copy', 'We split it'],
    cta: 'Confirm & Lock Receipt',
  },
  ta: {
    q1: 'போர்ட்ஃபோலியோ இணையதளம் எந்த தேதியில் வெளியாக வேண்டும்?',
    q2: 'ஐந்து பக்கங்களுக்கான உரை மற்றும் படங்களை யார் வழங்குவார்?',
    choices: ['வாடிக்கையாளர்', 'ஃப்ரீலான்சர்', 'இருவரும்'],
    cta: 'உறுதிப்படுத்தி பூட்டுக',
  },
  hi: {
    q1: 'पोर्टफोलियो वेबसाइट किस तारीख तक लाइव होनी चाहिए?',
    q2: 'पांच पेजों का कंटेंट और इमेज कौन देगा?',
    choices: ['क्लाइंट देगा', 'फ्रीलांसर लिखेगा', 'दोनों मिलकर'],
    cta: 'पुष्टि करें और लॉक करें',
  },
};

export function WorkspaceShowcase() {
  const { showToast } = useToast();
  const [centerTab, setCenterTab] = useState<'audit' | 'questions'>('audit');
  const [lang, setLang] = useState<DemoLang>('en');
  const [selectedChoice, setSelectedChoice] = useState<number>(0);
  const [launchDate, setLaunchDate] = useState<string>('2026-12-20');
  const [locked, setLocked] = useState<boolean>(false);

  const readiness = useMemo(() => summarizeReadiness(EXAMPLE.items), []);
  const marks: EvidenceMark[] = useMemo(
    () =>
      EXAMPLE.items
        .filter((item) => item.verifiedOffset && item.tier !== 'MISSING')
        .map((item) => ({
          id: item.id,
          start: item.verifiedOffset!.start,
          end: item.verifiedOffset!.end,
          tone: item.tier === 'CONFIRMED' ? ('CONFIRMED' as const) : ('UNCLEAR' as const),
        })),
    []
  );

  const clarity = CLARITY_COPY[lang];

  const handleCopySlug = async () => {
    const ok = await copyToClipboard(`https://briefready.app/c/${CANONICAL_DEMO_PROJECT_ID}`);
    showToast(ok ? 'Sample Clarity Link copied.' : 'Could not copy link.', ok ? 'success' : 'error');
  };

  return (
    <section id="product" className="scroll-mt-24 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--brand)]">
            Raw Message → Project Requirement Audit
          </p>
          <h2 className="mt-3 font-editorial text-[36px] font-medium leading-[1.03] tracking-[-0.025em] text-[var(--text-primary)] sm:text-[48px] lg:text-[54px]">
            Every claim traced back to exact words in the client&apos;s request.
          </h2>
          <p className="mt-3 text-[16px] leading-[1.65] text-[var(--text-secondary)]">
            Illustrative sample using the same {CANONICAL_DEMO_TITLE} ({CANONICAL_DEMO_PROJECT_ID}):{' '}
            {readiness.confirmedCount} Confirmed, {readiness.unclearCount} Unclear, and{' '}
            {readiness.missingCount} Missing items — computed directly from verified offsets.
          </p>
        </div>

        <ScrollDepthStage className="mt-10">
          <div className="stage-shell dark overflow-hidden rounded-[18px] p-4 sm:p-6">
            {/* Clean Top Bar */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#3B2C26] pb-4">
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#F4EFE8]">
                <span className="font-sans text-sm font-semibold">{CANONICAL_DEMO_TITLE}</span>
                <span className="font-mono text-[11px] text-[#9D8D82]">{CANONICAL_DEMO_PROJECT_ID}</span>
                <span className="rounded-full border border-[#3D2D27] bg-[#271C18] px-2.5 py-0.5 font-mono text-[10px] text-[#CBBDB3]">
                  Illustrative sample · not live AI output
                </span>
              </div>
              <div className="flex items-center gap-3 font-mono text-[11px] text-[#BFB0A6]">
                <span className="text-[#D8DC79]">{readiness.confirmedCount} Confirmed</span>
                <span className="text-[#D5B46A]">{readiness.unclearCount} Unclear</span>
                <span>{readiness.missingCount} Missing</span>
                <span>Readiness {readiness.score}%</span>
              </div>
            </div>

            {/* 3-Pane Neat Layout */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)_280px]">
              {/* Left: Original Request with Exact Offset Highlights */}
              <div className="stage-pane flex flex-col justify-between rounded-[14px] p-4 text-[#F4EFE8]">
                <div>
                  <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#A8988E]">
                    Original Client Request
                  </p>
                  <div className="mt-3 rounded-[10px] border border-[#3B2C26] bg-[#171311] p-3.5 text-[13px] leading-[1.85] text-[#F4EFE8]">
                    <EvidenceText text={EXAMPLE.message} marks={marks} className="text-[13px]" />
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[#949E9B]">
                    Exact character offsets verify every quote. Unmentioned items are marked Missing
                    rather than invented.
                  </p>
                </div>

                <Link
                  href="/workspace/new"
                  className="mt-5 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-[10px] bg-[var(--brand)] text-xs font-semibold text-[var(--on-brand)] transition hover:bg-[var(--brand-hover)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Audit Your Own Brief
                </Link>
              </div>

              {/* Center: Structured Project Requirement Audit */}
              <div className="stage-pane rounded-[14px] p-4 text-[#F1F2EE]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252d2f] pb-3">
                  <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#DCE2DF]">
                    Project Requirement Audit ({EXAMPLE.items.length})
                  </p>
                  <div className="flex gap-1 text-[11px]">
                    {(
                      [
                        { id: 'audit', label: 'Audit Items' },
                        { id: 'questions', label: `Open Questions (${EXAMPLE.questions.length})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCenterTab(tab.id)}
                        className={`rounded-[6px] px-2.5 py-1 font-medium transition ${
                          centerTab === tab.id
                            ? 'bg-[#252D2F] text-[#F1F2EE]'
                            : 'text-[#848E8B] hover:text-[#D4DBD8]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {centerTab === 'audit' ? (
                  <div className="mt-3 space-y-3.5">
                    {(
                      [
                        {
                          tier: 'CONFIRMED' as const,
                          heading: 'Confirmed',
                          badgeClass: 'border-[#92AE9B]/45 bg-[#246B59]/20 text-[#BDD8C6]',
                        },
                        {
                          tier: 'UNCLEAR' as const,
                          heading: 'Unclear',
                          badgeClass: 'border-[#D0B17C]/45 bg-[#D0B17C]/15 text-[#E6CFA3]',
                        },
                        {
                          tier: 'MISSING' as const,
                          heading: 'Missing',
                          badgeClass: 'border-dashed border-[#4A5552] bg-[#1B2A25] text-[#B7C4BE]',
                        },
                      ] as const
                    ).map((section) => {
                      const group = EXAMPLE.items.filter((i) => i.tier === section.tier);
                      return (
                        <div key={section.tier} className="space-y-1.5">
                          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9EB0A8]">
                            {section.heading} ({group.length})
                          </p>
                          <ul className="space-y-1.5">
                            {group.map((item) => (
                              <li
                                key={item.id}
                                className="stage-card flex flex-wrap items-center justify-between gap-2 rounded-[10px] px-3 py-2"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-[#F1F2EE]">
                                    {item.label}:{' '}
                                    <span className="font-normal text-[#C6CFCC]">{item.value}</span>
                                  </p>
                                  <p className="mt-0.5 font-mono text-[10.5px] text-[#8FA099]">
                                    {item.verbatimQuote
                                      ? `Quote [${item.verifiedOffset?.start}..${item.verifiedOffset?.end}]: "${item.verbatimQuote}"`
                                      : 'Not stated in source · To be confirmed'}
                                  </p>
                                </div>
                                <span
                                  className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${section.badgeClass}`}
                                >
                                  {section.heading}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {EXAMPLE.questions.map((q, idx) => (
                      <li key={q.id} className="stage-card rounded-[10px] px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-semibold text-[#9BB9E4]">
                            Q{idx + 1} · {q.priority} PRIORITY
                          </span>
                          {q.quotedContext ? (
                            <span className="font-mono text-[10px] text-[#8E9895]">
                              From &ldquo;{q.quotedContext}&rdquo;
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs font-medium text-[#F1F2EE]">{q.question}</p>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-4 flex items-center justify-between border-t border-[#252d2f] pt-3">
                  <span className="font-mono text-[10.5px] text-[#8A9491]">
                    Provenance: [Original Request]
                  </span>
                  <a
                    href="#scope-atlas"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-highlight)] hover:underline"
                  >
                    Inspect in 3D Scope Atlas
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>

              {/* Right: 3-Language Clarity Link Preview */}
              <div className="stage-pane flex flex-col justify-between rounded-[14px] p-4 text-[#F4EFE8]">
                <div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#D5B46A]">
                        Clarity Link
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-[#BFB0A6]">
                        2 selected questions (of {EXAMPLE.questions.length} open)
                      </p>
                    </div>
                    <Link2 className="h-4 w-4 text-[#E5A18D]" aria-hidden="true" />
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-1 rounded-[8px] border border-[#3B2C26] bg-[#171311] p-1">
                    {(
                      [
                        { id: 'en', label: 'English' },
                        { id: 'ta', label: 'தமிழ்' },
                        { id: 'hi', label: 'हिन्दी' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setLang(item.id)}
                        className={`rounded-[6px] py-1 text-[11px] font-semibold transition ${
                          lang === item.id
                            ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                            : 'text-[#A8988E] hover:text-[#F4EFE8]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 rounded-[8px] border border-[#42312A] bg-[#171311] px-3 py-2">
                    <span className="truncate font-mono text-[10.5px] text-[#E5A18D]">
                      /c/{CANONICAL_DEMO_PROJECT_ID}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopySlug()}
                      className="inline-flex items-center gap-1 rounded-[6px] bg-[#2D211D] px-2 py-1 text-[10.5px] font-medium text-[#F4EFE8] hover:bg-[#3B2C26]"
                    >
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copy
                    </button>
                  </div>

                  <div className="stage-card mt-3 rounded-[10px] p-3">
                    <p className="text-xs font-semibold text-[#F4EFE8]">1. {clarity.q1}</p>
                    <input
                      type="date"
                      value={launchDate}
                      onChange={(e) => setLaunchDate(e.target.value)}
                      aria-label={clarity.q1}
                      className="mt-2 w-full rounded-[7px] border border-[#3B2C26] bg-[#171311] px-2.5 py-1.5 font-mono text-[11px] text-[#F4EFE8] focus:border-[#F05A36] focus:outline-none"
                    />
                  </div>

                  <div className="stage-card mt-2.5 rounded-[10px] p-3">
                    <p className="text-xs font-semibold text-[#F4EFE8]">2. {clarity.q2}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {clarity.choices.map((choice, idx) => (
                        <button
                          key={choice}
                          type="button"
                          onClick={() => setSelectedChoice(idx)}
                          className={`rounded-[7px] px-2.5 py-1 text-[10.5px] font-medium transition ${
                            selectedChoice === idx
                              ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                              : 'bg-[#2D211D] text-[#CBBDB3] hover:bg-[#3B2C26]'
                          }`}
                        >
                          {choice}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setLocked((v) => !v);
                    showToast(
                      locked
                        ? 'Sample receipt unlocked.'
                        : 'Sample baseline locked. ScopeGuard now compares against this agreement.',
                      'success'
                    );
                  }}
                  className={`mt-4 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-[10px] text-xs font-semibold transition ${
                    locked
                      ? 'bg-[#3B7A57] text-[#FBF8F3] hover:bg-[#306647]'
                      : 'bg-[var(--brand)] text-[var(--on-brand)] hover:bg-[var(--brand-hover)]'
                  }`}
                >
                  {locked ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Baseline Locked
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      {clarity.cta}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </ScrollDepthStage>
      </div>
    </section>
  );
}
