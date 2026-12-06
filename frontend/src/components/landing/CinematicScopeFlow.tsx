'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ChevronLeft, ChevronRight, MessageSquareQuote } from 'lucide-react';
import { ButtonLink, getButtonClasses } from '@/components/ui/Button';
import {
  ARCHITECTURAL_FLOW_MEDIA,
  CINEMATIC_CHAPTERS,
  chapterIndexForProgress,
  chapterMidpointProgress,
  progressToVideoTime,
} from './cinematicScopeFlow';

gsap.registerPlugin(ScrollTrigger);

const PIN_MIN_WIDTH = 768;
const RAIL_ROW_HEIGHT = 40;
const RAIL_ROW_GAP = 4;
const RAIL_ROW_STRIDE = RAIL_ROW_HEIGHT + RAIL_ROW_GAP;

function formatStageTitle(label: string): string {
  return label
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function CinematicScopeFlow() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const railFillRef = useRef<HTMLDivElement | null>(null);
  const scrollTriggerRef = useRef<ScrollTrigger | null>(null);

  const metadataReadyRef = useRef(false);
  const durationRef = useRef<number>(ARCHITECTURAL_FLOW_MEDIA.fallbackDurationSeconds);
  const desiredTimeRef = useRef(0);
  const lastProgressRef = useRef(0);
  const inViewportRef = useRef(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [shouldLoadVideo, setShouldLoadVideo] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [isCompactOrReduced, setIsCompactOrReduced] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Detect mobile viewport (<768px) and prefers-reduced-motion cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const widthMq = window.matchMedia(`(min-width: ${PIN_MIN_WIDTH}px)`);

    const syncMode = () => {
      setReducedMotion(motionMq.matches);
      setIsCompactOrReduced(motionMq.matches || !widthMq.matches);
    };

    syncMode();
    motionMq.addEventListener('change', syncMode);
    widthMq.addEventListener('change', syncMode);
    return () => {
      motionMq.removeEventListener('change', syncMode);
      widthMq.removeEventListener('change', syncMode);
    };
  }, []);

  // Lazy-load the architectural MP4 shortly before the visitor reaches #flow
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || isCompactOrReduced) return;

    const loadObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoadVideo(true);
          loadObserver.disconnect();
        }
      },
      { rootMargin: '600px 0px' }
    );
    loadObserver.observe(el);

    const activeObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        inViewportRef.current = visible;
        const video = videoRef.current;
        if (!visible && video && !video.paused) {
          video.pause();
        }
      },
      { rootMargin: '200px 0px' }
    );
    activeObserver.observe(el);

    return () => {
      loadObserver.disconnect();
      activeObserver.disconnect();
    };
  }, [isCompactOrReduced]);

  // Apply desired timestamp smoothly in both scroll directions without flooding the decoder
  const syncVideoToDesiredTime = useCallback(() => {
    const video = videoRef.current;
    if (!video || !metadataReadyRef.current) return;
    if (!video.paused) {
      video.pause();
    }
    if (video.readyState < 1 || video.seeking) return;

    const target = desiredTimeRef.current;
    if (Math.abs(video.currentTime - target) > 0.014) {
      try {
        video.currentTime = target;
      } catch {
        // Ignore transient seek errors while range buffer initializes
      }
    }
  }, []);

  // Wire video metadata + seeked continuation listeners (one single <video> element)
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldLoadVideo || isCompactOrReduced) return;

    const handleLoadedMetadata = () => {
      video.pause();
      if (Number.isFinite(video.duration) && video.duration > 0) {
        durationRef.current = video.duration;
      }
      metadataReadyRef.current = true;
      desiredTimeRef.current = progressToVideoTime(lastProgressRef.current, durationRef.current);
      setVideoReady(true);
      syncVideoToDesiredTime();
    };

    const handleSeeked = () => {
      if (Math.abs(video.currentTime - desiredTimeRef.current) > 0.018) {
        syncVideoToDesiredTime();
      }
    };

    // Defense-in-depth: never allow independent autoplay or play loops
    const handlePlayAttempt = () => {
      video.pause();
    };

    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('seeked', handleSeeked);
    video.addEventListener('play', handlePlayAttempt);

    if (video.readyState >= 1) {
      handleLoadedMetadata();
    }

    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('seeked', handleSeeked);
      video.removeEventListener('play', handlePlayAttempt);
    };
  }, [shouldLoadVideo, isCompactOrReduced, syncVideoToDesiredTime]);

  // Connect GSAP ScrollTrigger directly to document scroll & video.currentTime
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || isCompactOrReduced) {
      scrollTriggerRef.current = null;
      return;
    }

    const mm = gsap.matchMedia();

    const setupPinnedScroll = (scrollMultiplier: number) => {
      const playhead = { progress: 0 };

      const applyProgress = (p: number) => {
        lastProgressRef.current = p;

        if (progressBarRef.current) {
          progressBarRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
        }
        if (railFillRef.current) {
          railFillRef.current.style.transform = `scaleY(${p.toFixed(4)})`;
        }

        const nextChapter = chapterIndexForProgress(p);
        setActiveIndex((prev) => (prev === nextChapter ? prev : nextChapter));

        desiredTimeRef.current = progressToVideoTime(p, durationRef.current);
        syncVideoToDesiredTime();
      };

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: stage,
          start: 'top top',
          end: () => `+=${Math.round(window.innerHeight * scrollMultiplier)}`,
          pin: true,
          pinSpacing: true,
          scrub: 0.45,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onRefresh: (self) => {
            scrollTriggerRef.current = self;
            applyProgress(self.progress);
          },
        },
      });

      tl.to(playhead, {
        progress: 1,
        duration: 1,
        ease: 'none',
        onUpdate: () => {
          applyProgress(playhead.progress);
        },
      });

      scrollTriggerRef.current = tl.scrollTrigger ?? null;
      applyProgress(tl.scrollTrigger?.progress ?? 0);

      return () => {
        scrollTriggerRef.current = null;
        tl.scrollTrigger?.kill();
        tl.kill();
      };
    };

    // Desktop: ~350vh total (100vh pinned stage + 250vh scroll travel)
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () =>
      setupPinnedScroll(2.5)
    );

    // Tablet: ~250vh total (100vh pinned stage + 150vh scroll travel)
    mm.add(
      '(min-width: 768px) and (max-width: 1023px) and (prefers-reduced-motion: no-preference)',
      () => setupPinnedScroll(1.5)
    );

    const handleResize = () => {
      ScrollTrigger.refresh();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      scrollTriggerRef.current = null;
      mm.revert();
    };
  }, [isCompactOrReduced, syncVideoToDesiredTime]);

  const jumpToChapter = (index: number) => {
    const safeIdx = Math.min(CINEMATIC_CHAPTERS.length - 1, Math.max(0, index));
    const st = scrollTriggerRef.current;
    if (!st) {
      setActiveIndex(safeIdx);
      return;
    }
    const targetProgress = chapterMidpointProgress(safeIdx);
    const targetScrollY = st.start + (st.end - st.start) * targetProgress;
    window.scrollTo({ top: Math.round(targetScrollY), behavior: 'smooth' });
  };

  // Mobile (<768px) & prefers-reduced-motion: non-pinned architectural flow
  if (isCompactOrReduced) {
    return (
      <StaticArchitecturalFlow
        sectionRef={sectionRef}
        reducedMotion={reducedMotion}
      />
    );
  }

  const chapter = CINEMATIC_CHAPTERS[activeIndex];
  const isFinalChapter = activeIndex === CINEMATIC_CHAPTERS.length - 1;

  return (
    <section
      id="flow"
      ref={sectionRef}
      aria-label="BriefReady Architectural Visual Flow"
      className="relative overflow-x-clip bg-[#171311] text-[#F4EFE8]"
    >
      {/* Single Pinned Cinematic Stage (Desktop ~350vh / Tablet ~250vh via GSAP ScrollTrigger) */}
      <div
        ref={stageRef}
        data-cinematic-stage="pinned"
        className="relative z-0 isolate h-screen w-full overflow-hidden bg-[#171311]"
      >
        {/* Continuous Hairline Progress Bar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[2px] bg-[#3B2C26]"
        >
          <div
            ref={progressBarRef}
            className="h-full origin-left bg-[#F05A36]"
            style={{ transform: 'scaleX(0)' }}
          />
        </div>

        {/* Architectural Poster Underlay (visible immediately until metadata/frame paints) */}
        <Image
          src={ARCHITECTURAL_FLOW_MEDIA.posterSrc}
          alt=""
          aria-hidden="true"
          fill
          sizes="100vw"
          className={`pointer-events-none object-cover object-center transition-opacity duration-300 ${
            videoReady ? 'opacity-0' : 'opacity-100'
          }`}
        />

        {/* Single Persistent Scroll-Scrubbed HTML5 Video Element (Never Autoplays) */}
        <video
          ref={videoRef}
          src={shouldLoadVideo ? ARCHITECTURAL_FLOW_MEDIA.videoSrc : undefined}
          poster={ARCHITECTURAL_FLOW_MEDIA.posterSrc}
          muted
          playsInline
          preload={shouldLoadVideo ? 'auto' : 'none'}
          disablePictureInPicture
          controlsList="nodownload noplaybackrate"
          aria-hidden="true"
          data-scroll-scrub-video="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />

        {/* Controlled Architectural Edge Scrim for Reading Contrast (No Glassmorphism) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(23,19,17,0.94) 0%, rgba(23,19,17,0.78) 30%, rgba(23,19,17,0.22) 56%, rgba(23,19,17,0.42) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28"
          style={{
            background:
              'linear-gradient(180deg, rgba(23,19,17,0.82) 0%, rgba(23,19,17,0) 100%)',
          }}
        />

        {/* Top Orientation Strip */}
        <div className="pointer-events-none absolute inset-x-0 top-24 z-20 mx-auto flex max-w-[1320px] items-center justify-between gap-4 px-6 lg:px-10">
          <div className="inline-flex items-center gap-2.5 rounded-full border border-[#3B2C26] bg-[#171311]/95 px-3.5 py-1.5 backdrop-blur-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F05A36]" aria-hidden="true" />
            <span className="font-mono text-[11px] font-medium tabular-nums tracking-[0.08em] text-[#E5A18D]">
              {chapter.number} / 05
            </span>
            <span className="h-3 w-px bg-[#3B2C26]" aria-hidden="true" />
            <span className="font-sans text-[12.5px] font-medium tracking-[-0.01em] text-[#F4EFE8]">
              {formatStageTitle(chapter.label)}
            </span>
          </div>

          <div className="hidden items-center gap-2 rounded-full border border-[#3B2C26] bg-[#171311]/95 px-3.5 py-1.5 font-sans text-[12px] font-medium text-[#BFB0A6] backdrop-blur-sm md:inline-flex">
            <span>Scroll to direct sequence</span>
          </div>
        </div>

        {/* Editorial Side Overlay (Positioned in Left Architectural Negative Space) */}
        <div className="relative z-20 mx-auto flex h-full max-w-[1320px] items-center justify-between px-6 pb-10 pt-20 lg:px-10">
          <div className="w-full max-w-[400px] lg:max-w-[460px]">
            <div
              key={chapter.id}
              className="chapter-flow-in rounded-r-[12px] border-l-2 border-[#B8422B] bg-[#171311]/95 px-6 py-6 shadow-[0_24px_56px_rgba(0,0,0,0.46)] lg:px-7 lg:py-7"
            >
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#D5B46A]">
                {chapter.metaTag}
              </p>

              <h2 className="mt-3 font-editorial text-[34px] font-medium leading-[1.04] tracking-[-0.02em] text-[#F4EFE8] lg:text-[44px]">
                {chapter.headline}
              </h2>

              <p className="mt-4 text-[15px] leading-[1.65] text-[#CBBDB3] lg:text-[16px]">
                {chapter.description}
              </p>

              {/* Chapter 02: Structured Modules Strip */}
              {chapter.modules ? (
                <ul
                  aria-label="Structured requirement categories"
                  className="mt-5 flex flex-wrap gap-2 border-t border-[#3B2C26] pt-4"
                >
                  {chapter.modules.map((mod) => (
                    <li
                      key={mod}
                      className="border border-[#42312A] bg-[#271C18] px-2.5 py-1 font-mono text-[11px] tracking-[0.04em] text-[#E5A18D]"
                    >
                      {mod}
                    </li>
                  ))}
                </ul>
              ) : null}

              {/* Chapter 01, 03, 05: Grounded Illustrative Footnote */}
              {chapter.illustrativeNote ? (
                <div className="mt-5 border-t border-[#3B2C26] pt-4">
                  <p className="font-mono text-[12px] leading-[1.6] text-[#BFB0A6]">
                    {chapter.illustrativeNote}
                  </p>
                </div>
              ) : null}

              {/* Chapter 04: Real HTML Question Overlay (Illustrative) */}
              {chapter.clarificationPreview ? (
                <div
                  data-clarify-overlay="true"
                  className="mt-5 border border-[#B8422B]/55 bg-[#271C18] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#D5B46A]">
                      <MessageSquareQuote className="h-3.5 w-3.5 text-[#F05A36]" aria-hidden="true" />
                      Illustrative Clarification
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#E5A18D]">
                      Open Decision
                    </span>
                  </div>

                  <p className="mt-2.5 text-[14.5px] font-medium leading-[1.45] text-[#F4EFE8]">
                    {chapter.clarificationPreview.question}
                  </p>

                  <p className="mt-1.5 font-mono text-[11px] text-[#BFB0A6]">
                    {chapter.clarificationPreview.sourceQuote}
                  </p>

                  <ul className="mt-3 space-y-1.5">
                    {chapter.clarificationPreview.options.map((option, idx) => (
                      <li
                        key={option}
                        className="flex items-start gap-2 border border-[#3B2C26] bg-[#171311] px-3 py-2 text-[12.5px] leading-[1.4] text-[#E6DDD4]"
                      >
                        <span className="font-mono text-[10.5px] text-[#D5B46A]">
                          0{idx + 1}
                        </span>
                        <span>{option}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {/* Controls & Final CTA */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#3B2C26] pt-5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous chapter"
                    disabled={activeIndex === 0}
                    onClick={() => jumpToChapter(activeIndex - 1)}
                    className={getButtonClasses({ variant: 'icon', size: 'sm', surface: 'dark' })}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next chapter"
                    disabled={isFinalChapter}
                    onClick={() => jumpToChapter(activeIndex + 1)}
                    className={getButtonClasses({ variant: 'icon', size: 'sm', surface: 'dark' })}
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {isFinalChapter ? (
                  <ButtonLink href="/workspace/new" variant="marketingPrimary" size="sm">
                    Build Your Scope Atlas
                  </ButtonLink>
                ) : (
                  <ButtonLink href="/workspace/new" variant="secondary" surface="dark" size="sm">
                    Open Workspace
                  </ButtonLink>
                )}
              </div>
            </div>
          </div>

          {/* Right Chapter Index Rail — Editorial Sans Labels + Scroll-Synced Flow Track & Gliding Active Pill */}
          <nav
            aria-label="Architectural flow chapters"
            className="hidden min-w-[204px] self-end rounded-[14px] border border-[#3B2C26] bg-[#171311]/95 p-2.5 shadow-[0_20px_48px_rgba(0,0,0,0.46)] backdrop-blur-sm lg:block"
          >
            <div className="relative pl-3">
              {/* Continuous Scroll-Synced Vertical Flow Spine */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2 left-[3px] top-2 w-[2px] overflow-hidden rounded-full bg-[#2E221D]"
              >
                <div
                  ref={railFillRef}
                  className="h-full w-full origin-top rounded-full bg-gradient-to-b from-[#D5B46A] via-[#F05A36] to-[#B8422B]"
                  style={{ transform: 'scaleY(0)' }}
                />
              </div>

              {/* Smoothly Gliding Burnt Vermilion Active Pill */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-3 right-0 top-0 h-10 rounded-[9px] bg-[#B8422B] shadow-[0_8px_22px_rgba(184,66,43,0.34)] transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ transform: `translate3d(0, ${activeIndex * RAIL_ROW_STRIDE}px, 0)` }}
              />

              <ol className="relative z-10 flex flex-col gap-1">
                {CINEMATIC_CHAPTERS.map((item, idx) => {
                  const isActive = idx === activeIndex;
                  const isCompleted = idx < activeIndex;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => jumpToChapter(idx)}
                        aria-current={isActive ? 'step' : undefined}
                        className={`group flex h-10 w-full items-center justify-between gap-3 rounded-[9px] px-3 text-left transition-colors duration-300 ${
                          isActive
                            ? 'text-[#F4EFE8]'
                            : isCompleted
                            ? 'text-[#D8CCC2] hover:bg-[#271C18]/75 hover:text-[#F4EFE8]'
                            : 'text-[#9D8D82] hover:bg-[#271C18]/75 hover:text-[#F4EFE8]'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <span
                            className={`font-mono text-[10.5px] font-medium tabular-nums tracking-[0.06em] transition-colors duration-300 ${
                              isActive
                                ? 'text-[#F4EFE8]'
                                : isCompleted
                                ? 'text-[#D5B46A]'
                                : 'text-[#7A685E] group-hover:text-[#E5A18D]'
                            }`}
                          >
                            {item.number}
                          </span>
                          <span
                            className={`font-sans text-[13.5px] tracking-[-0.01em] transition-all duration-300 ${
                              isActive
                                ? 'translate-x-0.5 font-semibold text-[#F4EFE8]'
                                : 'font-medium'
                            }`}
                          >
                            {formatStageTitle(item.label)}
                          </span>
                        </span>
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full transition-all duration-300 ${
                            isActive
                              ? 'scale-100 bg-[#F4EFE8] opacity-100'
                              : isCompleted
                              ? 'scale-75 bg-[#D5B46A]/80 opacity-80'
                              : 'scale-50 bg-[#5C4940] opacity-0 group-hover:opacity-60'
                          }`}
                        />
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          </nav>
        </div>
      </div>
    </section>
  );
}

/**
 * Non-pinned architectural presentation for Mobile (<768px) and prefers-reduced-motion users.
 * Preserves the full 16:9 architectural composition without cropping, normal page scroll,
 * keyboard accessibility, all five chapters, and the Build Your Scope Atlas CTA.
 */
function StaticArchitecturalFlow({
  sectionRef,
  reducedMotion,
}: {
  sectionRef: React.RefObject<HTMLElement | null>;
  reducedMotion: boolean;
}) {
  return (
    <section
      id="flow"
      ref={sectionRef}
      aria-label="BriefReady Architectural Visual Flow"
      data-cinematic-stage="static"
      className="bg-[#171311] py-16 text-[#F4EFE8] sm:py-20"
    >
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#D5B46A]">
            {reducedMotion
              ? 'Architectural Flow · Reduced-Motion View'
              : 'Architectural Flow · Five-Stage Workflow'}
          </p>
          <h2 className="mt-3 font-editorial text-[36px] font-medium leading-[1.06] tracking-[-0.02em] text-[#F4EFE8] sm:text-[48px]">
            From scattered conversation to protected scope baseline.
          </h2>
        </div>

        {/* Full 16:9 Uncropped Architectural Frame */}
        <figure className="mt-8 overflow-hidden border border-[#3B2C26] bg-[#271C18]">
          <div className="relative aspect-video w-full bg-[#171311]">
            <Image
              src={ARCHITECTURAL_FLOW_MEDIA.completePosterSrc}
              alt="BriefReady architectural scope modules connected by evidence channels"
              fill
              sizes="(max-width: 1160px) 100vw, 1160px"
              className="object-contain"
            />
          </div>
          <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-[#3B2C26] px-4 py-2.5 font-mono text-[11px] text-[#BFB0A6]">
            <span>ILLUSTRATIVE ARCHITECTURAL OVERVIEW · CAPTURE → PROTECT</span>
            <span>NO SCROLL LOCK</span>
          </figcaption>
        </figure>

        {/* Five Sequential Chapters in Normal Document Scroll */}
        <ol className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {CINEMATIC_CHAPTERS.map((chapter) => (
            <li
              key={chapter.id}
              className="flex flex-col justify-between border border-[#3B2C26] bg-[#271C18] p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#D5B46A]">
                    {chapter.number} · {chapter.label}
                  </span>
                  <span className="h-1.5 w-1.5 rounded-full bg-[#F05A36]" aria-hidden="true" />
                </div>

                <h3 className="mt-3 font-editorial text-[24px] font-medium leading-[1.16] text-[#F4EFE8]">
                  {chapter.headline}
                </h3>

                <p className="mt-2.5 text-[14.5px] leading-[1.6] text-[#CBBDB3]">
                  {chapter.description}
                </p>

                {chapter.modules ? (
                  <p className="mt-3 border-t border-[#3B2C26] pt-3 font-mono text-[11px] text-[#E5A18D]">
                    {chapter.modules.join(' · ')}
                  </p>
                ) : null}

                {chapter.clarificationPreview ? (
                  <div className="mt-4 border border-[#B8422B]/50 bg-[#171311] p-3.5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#D5B46A]">
                      Illustrative Clarification
                    </p>
                    <p className="mt-1.5 text-[13.5px] font-medium text-[#F4EFE8]">
                      {chapter.clarificationPreview.question}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[#BFB0A6]">
                      {chapter.clarificationPreview.sourceQuote}
                    </p>
                  </div>
                ) : null}

                {chapter.illustrativeNote ? (
                  <p className="mt-3 border-t border-[#3B2C26] pt-3 font-mono text-[11.5px] leading-[1.55] text-[#BFB0A6]">
                    {chapter.illustrativeNote}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#3B2C26] pt-6">
          <p className="font-mono text-[12px] text-[#BFB0A6]">
            Ready to map your real project requirements with verified evidence?
          </p>
          <ButtonLink href="/workspace/new" variant="marketingPrimary" size="md">
            Build Your Scope Atlas
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
