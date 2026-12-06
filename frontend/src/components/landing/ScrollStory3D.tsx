'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowDown, ArrowRight, Lock, ShieldAlert } from 'lucide-react';
import {
  CANONICAL_DEMO_PROJECT_ID,
  CANONICAL_DEMO_TITLE,
  DEMO_EXAMPLES,
  SCOPE_GUARD_DEMO,
} from '@/components/landing/demoData';
import { WebGLErrorBoundary } from '@/components/ui/WebGLErrorBoundary';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { hasWebGL } from '@/lib/atlas/webgl';
import { summarizeReadiness } from '@/lib/readiness';

const ScrollStory3DScene = dynamic(
  () => import('./ScrollStory3DScene').then((m) => m.ScrollStory3DScene),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#101517] font-mono text-xs text-[#9AA6A3]">
        Initializing 3D Scope Flow…
      </div>
    ),
  }
);

interface Chapter {
  id: string;
  number: string;
  shortLabel: string;
  eyebrow: string;
  title: string;
  body: string;
  quote: string;
  statusTag: string;
  toneClass: string;
  scrollTarget: number;
}

const DEMO = DEMO_EXAMPLES[0];
const DEMO_READINESS = summarizeReadiness(DEMO.items);

const CHAPTERS: readonly Chapter[] = [
  {
    id: 'raw-request',
    number: '01',
    shortLabel: 'Raw client request',
    eyebrow: `01 · RAW CLIENT REQUEST · ${CANONICAL_DEMO_PROJECT_ID}`,
    title: 'Every project starts as an informal conversation.',
    body: 'A single message carries concrete deliverables alongside subjective words and unspoken responsibilities.',
    quote: `“${DEMO.message}”`,
    statusTag: `${DEMO.items.length} signals detected`,
    toneClass: 'border-[#E5C27F]/40 bg-[#D6A15B]/15 text-[#EBC98F]',
    scrollTarget: 0.04,
  },
  {
    id: 'extraction',
    number: '02',
    shortLabel: 'Requirement extraction',
    eyebrow: '02 · REQUIREMENT EXTRACTION',
    title: 'Scattered sentences snap into structured clusters.',
    body: 'Requirements organize deterministically around one Project Hub across Deliverables, Features, Constraints, Dates, and Responsibilities.',
    quote: `${DEMO_READINESS.confirmedCount} Confirmed · ${DEMO_READINESS.unclearCount} Unclear · ${DEMO_READINESS.missingCount} Missing (${CANONICAL_DEMO_TITLE})`,
    statusTag: 'Deterministic layout',
    toneClass: 'border-[#14A392]/40 bg-[#14A392]/15 text-[#7DE3D4]',
    scrollTarget: 0.28,
  },
  {
    id: 'verification',
    number: '03',
    shortLabel: 'Evidence verification',
    eyebrow: '03 · EVIDENCE VERIFICATION',
    title: 'Every requirement beams back to exact source offsets.',
    body: 'The server verifies character positions for every quoted claim. Unverified defaults are downgraded or marked Missing.',
    quote: `Verified: “${DEMO.items[0].verbatimQuote}” [${DEMO.items[0].verifiedOffset?.start}..${DEMO.items[0].verifiedOffset?.end}] · Flagged: “${DEMO.items[3].verbatimQuote}” [${DEMO.items[3].verifiedOffset?.start}..${DEMO.items[3].verifiedOffset?.end}]`,
    statusTag: 'Offset-verified quotes',
    toneClass: 'border-[#26845D]/40 bg-[#26845D]/20 text-[#A5DDB4]',
    scrollTarget: 0.52,
  },
  {
    id: 'clarification',
    number: '04',
    shortLabel: 'Client clarification',
    eyebrow: '04 · CLIENT CLARIFICATION',
    title: 'Open decisions resolve before work begins.',
    body: 'Clients answer only the remaining gaps via a no-login Clarity Link. Freelancer drafts stay distinct from client confirmations.',
    quote: `${DEMO.questions.length} targeted questions · e.g. “${DEMO.questions[0].question}”`,
    statusTag: 'Clarity Link provenance',
    toneClass: 'border-[#6D94CC]/45 bg-[#6D94CC]/15 text-[#BDD3F2]',
    scrollTarget: 0.74,
  },
  {
    id: 'approved-scope',
    number: '05',
    shortLabel: 'Approved project scope',
    eyebrow: '05 · APPROVED PROJECT SCOPE',
    title: 'Baseline locks explicitly. ScopeGuard protects it.',
    body: 'Once approved and locked, later client messages are checked against the agreed baseline with clear verdicts and calm change-order replies.',
    quote: `“${SCOPE_GUARD_DEMO.diffs[2].newMessageQuote}” → Out-of-Scope · ${SCOPE_GUARD_DEMO.diffs[2].suggestedImpact}`,
    statusTag: 'Baseline locked · Protected',
    toneClass: 'border-[#E9A9A1]/45 bg-[#B84B48]/20 text-[#F4A39A]',
    scrollTarget: 0.94,
  },
];

/**
 * Genuine GPU CSS 3D Perspective Stage fallback when WebGL is unavailable or errors.
 * Uses preserve-3d + rotateX/rotateY/translateZ driven live by scroll progress so
 * EVERY browser sees dramatic 3D morphing scroll motion!
 */
function ScrollStoryCss3D({ activeIndex, progress }: { activeIndex: number; progress: number }) {
  const rotY = -28 + progress * 115;
  const rotX = 24 - Math.sin(progress * Math.PI) * 14;
  const organized = progress > 0.18;
  const locked = progress > 0.6;
  const guarded = progress > 0.78;
  const pillars = [
    { label: 'Deliverables', color: '#26845D', x: -170, y: -60, z: 70 },
    { label: 'Features', color: '#26845D', x: 170, y: -50, z: 60 },
    { label: 'Design', color: locked ? '#26845D' : '#C58B3B', x: -130, y: 75, z: 110 },
    { label: 'Timeline', color: locked ? '#26845D' : '#C58B3B', x: 135, y: 80, z: 95 },
    { label: 'Team & Roles', color: '#567CBA', x: 0, y: -120, z: -40 },
    { label: 'Constraints', color: locked ? '#26845D' : '#818A87', x: 0, y: 120, z: -30 },
  ];

  return (
    <div
      className="flex h-full w-full items-center justify-center overflow-hidden bg-[#101517]"
      style={{ perspective: '1100px' }}
    >
      <div
        className="relative h-[320px] w-[320px] transition-transform duration-150 ease-out"
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg)`,
        }}
      >
        {/* Perspective blueprint floor */}
        <div
          className="absolute left-1/2 top-1/2 h-[460px] w-[460px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#14A392]/30"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(43,192,174,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(43,192,174,0.12) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
            transform: 'translate3d(-50%, -50%, -90px) rotateX(90deg)',
          }}
        />
        {/* Baseline Lock Ring */}
        <div
          className="absolute left-1/2 top-1/2 h-[390px] w-[390px] rounded-full border-2 border-[#6D94CC] transition-all duration-500"
          style={{
            opacity: locked ? 0.85 : 0.15,
            transform: `translate3d(-50%, -50%, ${locked ? 10 : 140}px) rotateX(78deg)`,
          }}
        />
        {/* Central Project Hub Prism */}
        <div
          className="absolute left-1/2 top-1/2 flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[14px] border border-[#2BC0AE] bg-[#182427] font-mono text-[11px] font-bold text-[#F1F2EE]"
          style={{ transform: 'translate3d(-50%, -50%, 35px)' }}
        >
          HUB · 0{activeIndex + 1}
        </div>
        {/* 6 Morphing 3D Category Monoliths */}
        {pillars.map((p, idx) => (
          <div
            key={p.label}
            className="absolute left-1/2 top-1/2 rounded-[10px] border bg-[#1F2C30]/95 px-3 py-2 font-mono text-[11px] font-semibold text-[#F1F2EE] shadow-[0_12px_28px_rgba(0,0,0,0.45)] transition-all duration-500"
            style={{
              borderColor: p.color,
              boxShadow: `0 0 18px ${p.color}44`,
              transform: organized
                ? `translate3d(calc(-50% + ${p.x}px), calc(-50% + ${p.y}px), ${p.z}px)`
                : `translate3d(calc(-50% + ${(idx - 2.5) * 95}px), calc(-50% + ${(idx % 2 ? -1 : 1) * 110}px), ${(idx - 3) * 40}px) rotateZ(${(idx - 2) * 18}deg)`,
            }}
          >
            {p.label}
          </div>
        ))}
        {/* ScopeGuard Deflected Out-of-Scope Shard */}
        <div
          className="absolute left-1/2 top-1/2 rounded-[10px] border-2 border-[#E26456] bg-[#B84B48]/90 px-3 py-1.5 font-mono text-[11px] font-bold text-white shadow-[0_0_26px_rgba(226,100,86,0.6)] transition-all duration-500"
          style={{
            opacity: guarded ? 1 : 0,
            transform: guarded
              ? 'translate3d(175px, -110px, 120px) rotateZ(12deg)'
              : 'translate3d(320px, -160px, -40px)',
          }}
        >
          OUT-OF-SCOPE ✕
        </div>
      </div>
    </div>
  );
}

/**
 * Igloo Inc / Why Zero inspired full-bleed scroll-choreographed 3D storytelling flow.
 * Outer track drives normalized progress (0..1) into the sticky WebGL canvas at 60fps
 * without React re-renders during scroll, with a full GPU CSS 3D fallback if WebGL is off.
 */
export function ScrollStory3D() {
  const reducedMotion = usePrefersReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<number>(0);
  const progressBarRef = useRef<HTMLDivElement>(null);

  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [inView, setInView] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [cssProgress, setCssProgress] = useState(0);

  useEffect(() => {
    setWebgl(hasWebGL());
  }, []);

  // Mount WebGL canvas only while near `#flow` so the browser never juggles competing GPU contexts.
  useEffect(() => {
    const el = trackRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin: '360px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Controlled GSAP ScrollTrigger chapter choreography (no scroll hijacking).
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    gsap.registerPlugin(ScrollTrigger);

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: el,
        start: 'top top',
        end: 'bottom bottom',
        scrub: reducedMotion ? false : 0.45,
        onUpdate: (self) => {
          const raw = Math.min(1, Math.max(0, self.progress));
          progressRef.current = raw;

          if (progressBarRef.current) {
            progressBarRef.current.style.transform = `scaleX(${raw})`;
          }

          if (webgl === false) {
            setCssProgress(raw);
          }

          const nextChapter = Math.min(CHAPTERS.length - 1, Math.floor(raw * CHAPTERS.length));
          setActiveIndex((prev) => (prev === nextChapter ? prev : nextChapter));
        },
      });
    }, trackRef);

    return () => ctx.revert();
  }, [webgl, reducedMotion]);

  const jumpToChapter = (idx: number) => {
    const el = trackRef.current;
    if (!el) return;
    const chapter = CHAPTERS[idx];
    const topOfTrack = el.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const targetY = topOfTrack + scrollable * chapter.scrollTarget;
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  };

  const chapter = CHAPTERS[activeIndex];

  return (
    <section
      id="flow"
      ref={trackRef}
      aria-label="Interactive 3D Scope Lifecycle Scroll Experience"
      className="relative h-[260vh] bg-[#101517] text-[#F1F2EE]"
    >
      {/* Sticky Full-Viewport 3D WebGL Stage */}
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        {/* Continuous Hairline Scroll Progress Bar */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[2px] bg-white/10">
          <div
            ref={progressBarRef}
            className="h-full origin-left bg-gradient-to-r from-[#0F766E] via-[#2BC0AE] to-[#6D94CC]"
            style={{ transform: 'scaleX(0)' }}
          />
        </div>

        {/* Full-Bleed 3D WebGL Canvas (mounts only when near viewport to keep GPU silky smooth) */}
        <div className="absolute inset-0">
          {!inView ? (
            <div className="h-full w-full bg-[#101517]" />
          ) : webgl === false ? (
            <ScrollStoryCss3D activeIndex={activeIndex} progress={cssProgress} />
          ) : (
            <WebGLErrorBoundary
              onError={() => setWebgl(false)}
              fallback={<ScrollStoryCss3D activeIndex={activeIndex} progress={cssProgress} />}
            >
              <ScrollStory3DScene progressRef={progressRef} reducedMotion={reducedMotion} />
            </WebGLErrorBoundary>
          )}
        </div>

        {/* Subtle Edge Vignette for Editorial Contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_62%_48%,transparent_28%,rgba(16,21,23,0.72)_100%)]"
        />

        {/* Top Bar Overlay (below floating LandingNav) */}
        <div className="pointer-events-none absolute inset-x-0 top-20 z-20 mx-auto flex max-w-6xl items-center justify-between px-4 sm:top-24 sm:px-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#2B3538] bg-[#14191B] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#B6C1BE]">
            <span>3D Scope Narrative · {chapter.number} / 05 · Illustrative Sample</span>
          </div>

          <div className="hidden items-center gap-2 rounded-full border border-[#2B3538] bg-[#14191B] px-3.5 py-1.5 text-[11.5px] font-medium text-[#A3AEAB] sm:inline-flex">
            <ArrowDown className="h-3 w-3 text-[#35CCB8]" aria-hidden="true" />
            <span>Scroll or select a chapter</span>
          </div>
        </div>

        {/* Bottom-Left Editorial Story Card synchronized to scroll chapter */}
        <div className="pointer-events-none absolute inset-x-0 bottom-6 z-20 mx-auto flex max-w-6xl items-end justify-between gap-6 px-4 sm:bottom-10 sm:px-6">
          <article
            key={chapter.id}
            aria-live="polite"
            className="pointer-events-auto w-full max-w-lg rounded-[16px] border border-[#2D383B] bg-[#14191B] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.45)] sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#35CCB8]">
                {chapter.eyebrow}
              </p>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${chapter.toneClass}`}
              >
                {activeIndex === 3 ? (
                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                ) : activeIndex === 4 ? (
                  <ShieldAlert className="h-2.5 w-2.5" aria-hidden="true" />
                ) : null}
                {chapter.statusTag}
              </span>
            </div>

            <h2 className="mt-2.5 font-display text-[22px] font-extrabold leading-[1.15] tracking-tight text-[#F1F2EE] sm:text-[26px]">
              {chapter.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#B1BCB9]">{chapter.body}</p>

            <p className="mt-3.5 rounded-[10px] border border-[#2A3437] bg-[#1B2224]/90 px-3.5 py-2.5 text-[13px] leading-relaxed text-[#E7ECEA]">
              {chapter.quote}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <a
                href="#scope-atlas"
                className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#9BB9E4] hover:underline"
              >
                Try live Prompt-to-3D below
                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              <Link
                href="/new"
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--brand)] px-3.5 py-1.5 text-xs font-semibold text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
              >
                Start Your Own Brief
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          </article>

          {/* Right-Side Clickable 5-Chapter Vertical Rail (Desktop) */}
          <nav
            aria-label="3D Flow Chapters"
            className="pointer-events-auto hidden flex-col gap-1.5 rounded-[14px] border border-[#2B3538] bg-[#14191B]/82 p-2 backdrop-blur-md lg:flex"
          >
            {CHAPTERS.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'step' : undefined}
                  onClick={() => jumpToChapter(idx)}
                  className={`flex items-center gap-2.5 rounded-[9px] px-3 py-2 text-left transition-colors ${
                    active
                      ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                      : 'text-[#A6B1AE] hover:bg-white/[0.06] hover:text-[#F1F2EE]'
                  }`}
                >
                  <span className="font-mono text-[10px] font-bold">{item.number}</span>
                  <span className="text-xs font-semibold">{item.shortLabel}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </section>
  );
}
