'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Hand,
  Lock,
  Quote,
  RotateCcw,
  X,
} from 'lucide-react';
import { DEMO_EXAMPLES } from '@/components/landing/demoData';
import type { ProjectedCardPoint } from '@/components/landing/ScrollStory3DScene';
import {
  buildStoryMasterTimeline,
  ClarificationCard3D,
  createInitialStoryState,
  RequirementCard3D,
  sceneIndexForProgress,
  STORY_CLUSTERS,
  STORY_SCENES,
  type StoryClusterSpec,
  type StoryTimelineState,
} from '@/components/story3d';
import { WebGLErrorBoundary } from '@/components/ui/WebGLErrorBoundary';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { hasWebGL } from '@/lib/atlas/webgl';

const ScrollStory3DScene = dynamic(
  () => import('./ScrollStory3DScene').then((m) => m.ScrollStory3DScene),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#15221F] font-mono text-xs text-[#A4B3AC]">
        Preparing Architectural 3D Blueprint…
      </div>
    ),
  }
);

const DEMO_MESSAGE = DEMO_EXAMPLES[0].message;

/**
 * Accessible static editorial fallback for `prefers-reduced-motion: reduce` OR non-WebGL browsers.
 * Never forces reduced-motion visitors through a long pinned scroll track.
 */
function StaticReducedMotionStory({
  designChoice,
  onDesignChoice,
}: {
  designChoice: string | null;
  onDesignChoice: (val: string | null) => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const scene = STORY_SCENES[activeIndex];

  return (
    <section
      id="flow"
      aria-label="Scope Architecture Story"
      className="bg-[#15221F] py-20 text-[#F3EFE5]"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-medium tracking-[0.08em] text-[#83B49B]">
            Five-Stage Scope Architecture · Illustrative Sample
          </p>
          <h2 className="mt-3 font-editorial text-4xl font-medium leading-[1.08] text-[#F3EFE5]">
            From raw conversation to protected project baseline.
          </h2>
        </div>

        <div
          role="tablist"
          aria-label="Scope story chapters"
          className="mt-8 flex flex-wrap gap-2"
        >
          {STORY_SCENES.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={idx === activeIndex}
              onClick={() => setActiveIndex(idx)}
              className={`inline-flex h-11 items-center gap-2 rounded-[9px] border px-4 text-xs font-semibold transition-colors ${
                idx === activeIndex
                  ? 'border-[#83B49B] bg-[#1B6B58] text-[#FFFCF6]'
                  : 'border-[#2B3E38] bg-[#1B2A25] text-[#B4C2BC] hover:text-[#F3EFE5]'
              }`}
            >
              <span className="font-mono text-[10px]">{item.number}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-[14px] border border-[#2B3E38] bg-[#1B2A25] p-6 lg:col-span-6">
            <p className="font-mono text-[11px] font-medium text-[#83B49B]">
              {scene.number} · {scene.label}
            </p>
            <h3 className="mt-2 font-editorial text-3xl font-medium leading-tight text-[#F3EFE5]">
              {scene.title}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-[#B4C2BC]">{scene.body}</p>
            <p className="mt-4 rounded-[10px] border border-[#2A3D37] bg-[#15221F] px-3.5 py-2.5 font-mono text-xs text-[#E6E2D8]">
              {scene.evidenceLine}
            </p>
            <div className="mt-6">
              <Link
                href="/workspace/new"
                className="inline-flex h-11 items-center gap-2 rounded-[9px] bg-[#1B6B58] px-5 text-sm font-semibold text-[#FFFCF6] hover:bg-[#145445]"
              >
                Build Your Scope Atlas
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-6">
            {scene.id === 'clarify' ? (
              <ClarificationCard3D
                selectedOption={designChoice}
                onChooseOption={onDesignChoice}
              />
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {STORY_CLUSTERS.map((cluster) => {
                  const resolved = cluster.category === 'DESIGN' && Boolean(designChoice);
                  return (
                    <div
                      key={cluster.id}
                      className="rounded-[10px] border border-[#2B3E38] bg-[#1B2A25] p-3.5"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#8FA099]">
                        <span>{cluster.label}</span>
                        <span className={resolved || cluster.status === 'CONFIRMED' ? 'text-[#83B49B]' : 'text-[#D2AD70]'}>
                          {resolved ? 'Confirmed' : cluster.status}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-[#F3EFE5]">
                        {resolved ? designChoice : cluster.requirementTitle}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-[#A4B3AC]">
                        {cluster.quote ? `“${cluster.quote}” ${cluster.offsetLabel ?? ''}` : 'Unstated · Needs decision'}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Igloo-inspired scroll-driven 3D storytelling experience.
 * - ONE continuous GSAP ScrollTrigger timeline with named scene labels (capture -> protect)
 * - ONE persistent React Three Fiber Canvas running on-demand (`frameloop="demand"`)
 * - Real HTML requirement cards, editorial narrative copy, and interactive Scene 04 clarification
 * - Full reduced-motion & non-WebGL static architectural fallback
 */
export function ScrollStory3D() {
  const reducedMotion = usePrefersReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const storyStateRef = useRef<StoryTimelineState>(createInitialStoryState());
  const dragOrbitRef = useRef<{ yaw: number; pitch: number }>({ yaw: 0, pitch: 0 });
  const dragAnchorRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const cardElsRef = useRef<Map<string, HTMLElement>>(new Map());
  const triggerRef = useRef<ScrollTrigger | null>(null);

  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [inView, setInView] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [hasDragged, setHasDragged] = useState(false);
  const [selectedCluster, setSelectedCluster] = useState<StoryClusterSpec | null>(null);
  const [designChoice, setDesignChoice] = useState<string | null>(null);

  useEffect(() => {
    setWebgl(hasWebGL());
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Mount / pause WebGL cleanly when far outside the viewport
  useEffect(() => {
    const el = trackRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin: '320px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [reducedMotion]);

  // ONE continuous GSAP ScrollTrigger master timeline (no competing scroll controllers)
  useEffect(() => {
    if (reducedMotion || webgl === false) return;
    const el = trackRef.current;
    if (!el) return;

    gsap.registerPlugin(ScrollTrigger);
    Object.assign(storyStateRef.current, createInitialStoryState());

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: el,
          start: 'top top',
          end: 'bottom bottom',
          scrub: isMobile ? 0.45 : 0.72,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const p = Math.min(1, Math.max(0, self.progress));
            storyStateRef.current.progress = p;
            if (progressBarRef.current) {
              progressBarRef.current.style.transform = `scaleX(${p})`;
            }
            const nextIdx = sceneIndexForProgress(p);
            setActiveIndex((prev) => (prev === nextIdx ? prev : nextIdx));
            requestRenderRef.current?.();
          },
        },
      });

      buildStoryMasterTimeline(tl, storyStateRef.current, isMobile);
      triggerRef.current = tl.scrollTrigger ?? null;
      requestRenderRef.current?.();
    }, trackRef);

    return () => {
      triggerRef.current = null;
      ctx.revert();
    };
  }, [reducedMotion, webgl, isMobile]);

  // Imperatively apply 3D -> 2D projections to real HTML requirement cards (0 React re-renders!)
  const registerCard = useCallback((id: string, el: HTMLElement | null) => {
    if (el) cardElsRef.current.set(id, el);
    else cardElsRef.current.delete(id);
  }, []);

  const handleProjectCards = useCallback((map: Record<string, ProjectedCardPoint>) => {
    cardElsRef.current.forEach((el, id) => {
      const pt = map[id];
      if (!pt) return;
      el.style.visibility = pt.visible ? 'visible' : 'hidden';
      el.style.opacity = pt.visible ? String(pt.opacity.toFixed(2)) : '0';
      el.style.zIndex = String(pt.zIndex);
      el.style.transform = `translate3d(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    });
  }, []);

  const jumpToScene = (idx: number) => {
    const el = trackRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(STORY_SCENES.length - 1, idx));
    const scene = STORY_SCENES[clamped];
    const topOfTrack = el.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const targetY = topOfTrack + scrollable * scene.progressAt;
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragAnchorRef.current = {
      x: e.clientX,
      y: e.clientY,
      yaw: dragOrbitRef.current.yaw,
      pitch: dragOrbitRef.current.pitch,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const anchor = dragAnchorRef.current;
    if (!anchor) return;
    const dx = e.clientX - anchor.x;
    const dy = e.clientY - anchor.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) setHasDragged(true);
    dragOrbitRef.current = {
      yaw: Math.max(-1.25, Math.min(1.25, anchor.yaw - dx * 0.005)),
      pitch: Math.max(-0.38, Math.min(0.38, anchor.pitch - dy * 0.0038)),
    };
    requestRenderRef.current?.();
  };

  const handlePointerUp = () => {
    dragAnchorRef.current = null;
  };

  const resetOrbit = () => {
    dragOrbitRef.current = { yaw: 0, pitch: 0 };
    setHasDragged(false);
    requestRenderRef.current?.();
  };

  const handleChooseDesign = (option: string | null) => {
    setDesignChoice(option);
    requestRenderRef.current?.();
  };

  if (reducedMotion || webgl === false) {
    return (
      <StaticReducedMotionStory
        designChoice={designChoice}
        onDesignChoice={handleChooseDesign}
      />
    );
  }

  const scene = STORY_SCENES[activeIndex];

  return (
    <section
      id="flow"
      ref={trackRef}
      aria-label="Scroll-Driven 3D Scope Architecture Experience"
      className="relative h-[280vh] bg-[#15221F] text-[#F3EFE5] md:h-[460vh]"
    >
      {/* Sticky Full-Viewport 3D Stage */}
      <div className="sticky top-0 z-0 isolate h-screen w-full overflow-hidden">
        {/* Continuous Hairline Scroll Progress */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[2px] bg-white/10">
          <div
            ref={progressBarRef}
            className="h-full origin-left bg-gradient-to-r from-[#1B6B58] via-[#83B49B] to-[#D2AD70]"
            style={{ transform: 'scaleX(0)' }}
          />
        </div>

        {/* One Persistent React Three Fiber Canvas */}
        <div
          className="absolute inset-0 select-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          {!inView ? (
            <div className="h-full w-full bg-[#15221F]" />
          ) : (
            <WebGLErrorBoundary
              onError={() => setWebgl(false)}
              fallback={
                <StaticReducedMotionStory
                  designChoice={designChoice}
                  onDesignChoice={handleChooseDesign}
                />
              }
            >
              <ScrollStory3DScene
                stateRef={storyStateRef}
                dragOrbitRef={dragOrbitRef}
                requestRenderRef={requestRenderRef}
                designResolved={Boolean(designChoice)}
                selectedClusterId={selectedCluster?.id ?? null}
                onSelectCluster={setSelectedCluster}
                onProjectCards={handleProjectCards}
              />
            </WebGLErrorBoundary>
          )}
        </div>

        {/* Projected Real HTML Requirement Cards (Visible Scenes 03–05 on Desktop) */}
        <div className="pointer-events-none absolute inset-0 z-10 isolate hidden overflow-hidden md:block">
          {STORY_CLUSTERS.map((cluster) => (
            <RequirementCard3D
              key={cluster.id}
              cluster={cluster}
              resolvedValue={cluster.category === 'DESIGN' ? designChoice : null}
              selected={selectedCluster?.id === cluster.id}
              register={registerCard}
              onSelect={(c) => setSelectedCluster((prev) => (prev?.id === c.id ? null : c))}
            />
          ))}
        </div>

        {/* Subtle Edge Vignette for Editorial Readability */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_58%_45%,transparent_34%,rgba(17,28,25,0.68)_100%)]"
        />

        {/* Top Scene Orientation Strip */}
        <div className="pointer-events-none absolute inset-x-0 top-24 z-20 mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#2B3E38] bg-[#1B2A25]/95 px-3.5 py-1.5 font-mono text-[11px] font-medium tracking-[0.08em] text-[#B4C2BC]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#83B49B]" aria-hidden="true" />
            <span>
              Scene {scene.number} / 05 · {scene.label}
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            {hasDragged ? (
              <button
                type="button"
                onClick={resetOrbit}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D2AD70]/50 bg-[#1B2A25]/95 px-3 py-1.5 font-mono text-[11px] font-medium text-[#E6CB9A] hover:border-[#D2AD70]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset angle
              </button>
            ) : null}
            <div className="hidden items-center gap-2 rounded-full border border-[#2B3E38] bg-[#1B2A25]/90 px-3.5 py-1.5 text-[11.5px] font-medium text-[#A4B3AC] sm:inline-flex">
              <Hand className="h-3.5 w-3.5 text-[#D2AD70]" aria-hidden="true" />
              <span>Scroll to direct · Drag 3D to inspect</span>
            </div>
          </div>
        </div>

        {/* Scene 01 — Original Client Message Floating Origin Card */}
        {activeIndex === 0 ? (
          <div className="pointer-events-none absolute inset-x-0 top-36 z-20 mx-auto flex max-w-[1280px] justify-center px-4 sm:top-40">
            <div className="max-w-xl rounded-[12px] border border-[#D2AD70]/45 bg-[#1B2A25]/95 px-5 py-3.5 text-center shadow-[0_18px_42px_rgba(0,0,0,0.42)]">
              <p className="font-mono text-[10px] font-medium tracking-[0.1em] text-[#D2AD70]">
                ORIGINAL CLIENT MESSAGE · ILLUSTRATIVE SAMPLE
              </p>
              <p className="mt-1.5 font-sans text-sm font-medium text-[#F3EFE5] sm:text-[15px]">
                &ldquo;{DEMO_MESSAGE}&rdquo;
              </p>
            </div>
          </div>
        ) : null}

        {/* Scene 04 — Contextual Interactive Clarification Card (Top-Right / Right Stage) */}
        {activeIndex === 3 ? (
          <div className="pointer-events-none absolute inset-x-4 top-36 z-30 flex justify-end sm:inset-x-auto sm:right-6 sm:top-36 lg:right-10">
            <ClarificationCard3D
              selectedOption={designChoice}
              onChooseOption={handleChooseDesign}
            />
          </div>
        ) : selectedCluster ? (
          /* Contextual Inspector when clicking any 3D Cluster or Requirement Card */
          <aside
            aria-label="Selected cluster evidence inspector"
            className="pointer-events-auto absolute right-4 top-36 z-30 w-72 rounded-[14px] border border-[#83B49B]/50 bg-[#1B2A25]/95 p-4 shadow-[0_18px_42px_rgba(0,0,0,0.45)] sm:right-6"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="font-mono text-[10px] font-medium tracking-[0.08em] text-[#83B49B]">
                {selectedCluster.label} ·{' '}
                {selectedCluster.category === 'DESIGN' && designChoice
                  ? 'Confirmed'
                  : selectedCluster.status}
              </span>
              <button
                type="button"
                aria-label="Close inspector"
                onClick={() => setSelectedCluster(null)}
                className="rounded p-0.5 text-[#A4B3AC] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1 font-sans text-sm font-semibold text-[#F3EFE5]">
              {selectedCluster.category === 'DESIGN' && designChoice
                ? designChoice
                : selectedCluster.requirementTitle}
            </p>
            <p className="mt-2 flex items-start gap-1.5 rounded-[8px] border border-[#2A3D37] bg-[#15221F] px-2.5 py-2 font-mono text-[11px] text-[#E6E2D8]">
              <Quote className="mt-0.5 h-3 w-3 shrink-0 text-[#D2AD70]" aria-hidden="true" />
              <span>
                {selectedCluster.quote
                  ? `“${selectedCluster.quote}” ${selectedCluster.offsetLabel ?? ''}`
                  : 'Omitted from original client message'}
              </span>
            </p>
          </aside>
        ) : null}

        {/* Asymmetric Editorial Narrative Card + 5-Scene Vertical Chapter Rail */}
        <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 mx-auto flex max-w-[1280px] items-end justify-between gap-6 px-4 sm:bottom-8 sm:px-6 lg:px-8">
          <article
            key={scene.id}
            aria-live="polite"
            className="pointer-events-auto w-full max-w-lg rounded-[14px] border border-[#2B3E38] bg-[#1B2A25]/95 p-5 shadow-[0_22px_54px_rgba(0,0,0,0.46)] sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[10.5px] font-medium tracking-[0.08em] text-[#83B49B]">
                Scene {scene.number} · {scene.label}
              </p>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium ${scene.toneClass}`}
              >
                {scene.id === 'protect' ? (
                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                ) : scene.id === 'clarify' && designChoice ? (
                  <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                ) : null}
                {scene.id === 'clarify' && designChoice
                  ? 'Design direction confirmed'
                  : scene.statusTag}
              </span>
            </div>

            <h2 className="mt-2 font-editorial text-[26px] font-medium leading-[1.1] tracking-[-0.015em] text-[#F3EFE5] sm:text-[32px]">
              {scene.title}
            </h2>
            <p className="mt-2 font-sans text-sm leading-relaxed text-[#B4C2BC]">{scene.body}</p>

            <p className="mt-3 rounded-[9px] border border-[#2A3D37] bg-[#15221F] px-3.5 py-2.5 font-mono text-[11.5px] leading-relaxed text-[#E6E2D8]">
              {scene.evidenceLine}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#283B35] pt-3.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous scene"
                  disabled={activeIndex === 0}
                  onClick={() => jumpToScene(activeIndex - 1)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#2B3E38] bg-[#15221F] text-[#E6E2D8] hover:border-[#83B49B] disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next scene"
                  disabled={activeIndex === STORY_SCENES.length - 1}
                  onClick={() => jumpToScene(activeIndex + 1)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#2B3E38] bg-[#15221F] text-[#E6E2D8] hover:border-[#83B49B] disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <Link
                href="/workspace/new"
                className="inline-flex h-11 items-center gap-2 rounded-[9px] bg-[#1B6B58] px-4 font-sans text-xs font-semibold text-[#FFFCF6] transition-colors hover:bg-[#145445] sm:text-sm"
              >
                <span>{scene.id === 'protect' ? 'Build Your Scope Atlas' : 'Open Workspace'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </article>

          {/* Right-Side 5-Scene Chapter Selector (Desktop) */}
          <nav
            aria-label="3D Story Scenes"
            className="pointer-events-auto hidden flex-col gap-1 rounded-[12px] border border-[#2B3E38] bg-[#1B2A25]/95 p-2 shadow-[0_16px_38px_rgba(0,0,0,0.4)] lg:flex"
          >
            {STORY_SCENES.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'step' : undefined}
                  onClick={() => jumpToScene(idx)}
                  className={`flex h-10 items-center gap-2.5 rounded-[8px] px-3 text-left transition-colors ${
                    active
                      ? 'bg-[#1B6B58] text-[#FFFCF6]'
                      : 'text-[#B4C2BC] hover:bg-white/[0.06] hover:text-[#F3EFE5]'
                  }`}
                >
                  <span className="font-mono text-[10px] font-semibold">{item.number}</span>
                  <span className="font-sans text-xs font-medium">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </section>
  );
}
