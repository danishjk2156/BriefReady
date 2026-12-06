'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, ChevronLeft, ChevronRight, MessageSquareQuote } from 'lucide-react';
import {
  ARCHITECTURAL_FLOW_MEDIA,
  CINEMATIC_CHAPTERS,
  chapterIndexForProgress,
  chapterMidpointProgress,
  progressToVideoTime,
} from './cinematicScopeFlow';

gsap.registerPlugin(ScrollTrigger);

const PIN_MIN_WIDTH = 768;

export function CinematicScopeFlow() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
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
      className="relative overflow-x-clip bg-[#15221F] text-[#F2EEE3]"
    >
      {/* Single Pinned Cinematic Stage (Desktop ~350vh / Tablet ~250vh via GSAP ScrollTrigger) */}
      <div
        ref={stageRef}
        data-cinematic-stage="pinned"
        className="relative z-0 isolate h-screen w-full overflow-hidden bg-[#15221F]"
      >
        {/* Continuous Hairline Progress Bar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[2px] bg-[#263832]"
        >
          <div
            ref={progressBarRef}
            className="h-full origin-left bg-[#D2AD70]"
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
              'linear-gradient(90deg, rgba(21,34,31,0.92) 0%, rgba(21,34,31,0.74) 28%, rgba(21,34,31,0.18) 54%, rgba(21,34,31,0.38) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28"
          style={{
            background:
              'linear-gradient(180deg, rgba(21,34,31,0.78) 0%, rgba(21,34,31,0) 100%)',
          }}
        />

        {/* Top Orientation Strip */}
        <div className="pointer-events-none absolute inset-x-0 top-24 z-20 mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-6 lg:px-8">
          <div className="inline-flex items-center gap-2.5 border border-[#2B3E38] bg-[#15221F] px-3.5 py-1.5 font-mono text-[11px] font-medium tracking-[0.12em] text-[#B7C4BE]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#BF7658]" aria-hidden="true" />
            <span>
              CHAPTER {chapter.number} / 05 · {chapter.label}
            </span>
          </div>

          <div className="hidden items-center gap-2 border border-[#2B3E38] bg-[#15221F] px-3.5 py-1.5 font-mono text-[11px] tracking-[0.08em] text-[#9EB0A8] md:inline-flex">
            <span>SCROLL TO DIRECT SEQUENCE</span>
          </div>
        </div>

        {/* Editorial Side Overlay (Positioned in Left Architectural Negative Space) */}
        <div className="relative z-20 mx-auto flex h-full max-w-[1280px] items-center justify-between px-6 pt-20 pb-10 lg:px-8">
          <div className="w-full max-w-[390px] lg:max-w-[445px]">
            <div
              key={chapter.id}
              className="border-l-2 border-[#C16A4A] bg-[#15221F]/95 px-6 py-6 shadow-[0_24px_56px_rgba(0,0,0,0.42)] transition-opacity duration-300 lg:px-7 lg:py-7"
            >
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#D2AD70]">
                {chapter.metaTag}
              </p>

              <h2 className="mt-3 font-editorial text-[34px] font-medium leading-[1.08] tracking-[-0.015em] text-[#F3EFE5] lg:text-[44px]">
                {chapter.headline}
              </h2>

              <p className="mt-4 text-[15px] leading-[1.65] text-[#C8D3CE] lg:text-[16px]">
                {chapter.description}
              </p>

              {/* Chapter 02: Structured Modules Strip */}
              {chapter.modules ? (
                <ul
                  aria-label="Structured requirement categories"
                  className="mt-5 flex flex-wrap gap-2 border-t border-[#263832] pt-4"
                >
                  {chapter.modules.map((mod) => (
                    <li
                      key={mod}
                      className="border border-[#2D433C] bg-[#1B2A25] px-2.5 py-1 font-mono text-[11px] tracking-[0.04em] text-[#83B49B]"
                    >
                      {mod}
                    </li>
                  ))}
                </ul>
              ) : null}

              {/* Chapter 01, 03, 05: Grounded Illustrative Footnote */}
              {chapter.illustrativeNote ? (
                <div className="mt-5 border-t border-[#263832] pt-4">
                  <p className="font-mono text-[12px] leading-[1.6] text-[#B4C2BC]">
                    {chapter.illustrativeNote}
                  </p>
                </div>
              ) : null}

              {/* Chapter 04: Real HTML Question Overlay (Illustrative) */}
              {chapter.clarificationPreview ? (
                <div
                  data-clarify-overlay="true"
                  className="mt-5 border border-[#C16A4A]/55 bg-[#1B2A25] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#D2AD70]">
                      <MessageSquareQuote className="h-3.5 w-3.5 text-[#C16A4A]" aria-hidden="true" />
                      Illustrative Clarification
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#83B49B]">
                      Open Decision
                    </span>
                  </div>

                  <p className="mt-2.5 text-[14.5px] font-medium leading-[1.45] text-[#F3EFE5]">
                    {chapter.clarificationPreview.question}
                  </p>

                  <p className="mt-1.5 font-mono text-[11px] text-[#9EB0A8]">
                    {chapter.clarificationPreview.sourceQuote}
                  </p>

                  <ul className="mt-3 space-y-1.5">
                    {chapter.clarificationPreview.options.map((option, idx) => (
                      <li
                        key={option}
                        className="flex items-start gap-2 border border-[#2B3E38] bg-[#15221F] px-3 py-2 text-[12.5px] leading-[1.4] text-[#D7E0DC]"
                      >
                        <span className="font-mono text-[10.5px] text-[#D2AD70]">
                          0{idx + 1}
                        </span>
                        <span>{option}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {/* Controls & Final CTA */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#263832] pt-5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Previous chapter"
                    disabled={activeIndex === 0}
                    onClick={() => jumpToChapter(activeIndex - 1)}
                    className="inline-flex h-9 w-9 items-center justify-center border border-[#2B3E38] bg-[#1B2A25] text-[#F3EFE5] transition-colors hover:border-[#83B49B] disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next chapter"
                    disabled={isFinalChapter}
                    onClick={() => jumpToChapter(activeIndex + 1)}
                    className="inline-flex h-9 w-9 items-center justify-center border border-[#2B3E38] bg-[#1B2A25] text-[#F3EFE5] transition-colors hover:border-[#83B49B] disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {isFinalChapter ? (
                  <Link
                    href="/workspace/new"
                    className="inline-flex h-10 items-center gap-2 bg-[#246B59] px-5 text-[13.5px] font-semibold text-[#FCFAF5] transition-colors hover:bg-[#1B5546]"
                  >
                    <span>Build Your Scope Atlas</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <Link
                    href="/workspace/new"
                    className="inline-flex h-9 items-center gap-1.5 border border-[#2B3E38] bg-[#1B2A25] px-3.5 text-[12.5px] font-medium text-[#D7E0DC] transition-colors hover:border-[#83B49B] hover:text-[#F3EFE5]"
                  >
                    <span>Open Workspace</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* Right Chapter Index Rail */}
          <nav
            aria-label="Architectural flow chapters"
            className="hidden self-end border border-[#2B3E38] bg-[#15221F] p-2 lg:block"
          >
            <ol className="space-y-1">
              {CINEMATIC_CHAPTERS.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => jumpToChapter(idx)}
                      aria-current={isActive ? 'step' : undefined}
                      className={`flex w-full items-center gap-3 px-3 py-2 text-left font-mono text-[11px] tracking-[0.1em] transition-colors ${
                        isActive
                          ? 'bg-[#1B6B58] font-semibold text-[#F3EFE5]'
                          : 'text-[#9EB0A8] hover:bg-[#1B2A25] hover:text-[#F3EFE5]'
                      }`}
                    >
                      <span className={isActive ? 'text-[#D2AD70]' : 'text-[#6D8079]'}>
                        {item.number}
                      </span>
                      <span>{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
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
      className="bg-[#15221F] py-16 text-[#F3EFE5] sm:py-20"
    >
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#D2AD70]">
            {reducedMotion
              ? 'Architectural Flow · Reduced-Motion View'
              : 'Architectural Flow · Five-Stage Workflow'}
          </p>
          <h2 className="mt-3 font-editorial text-[34px] font-medium leading-[1.1] tracking-[-0.015em] text-[#F3EFE5] sm:text-[42px]">
            From scattered conversation to protected scope baseline.
          </h2>
        </div>

        {/* Full 16:9 Uncropped Architectural Frame */}
        <figure className="mt-8 overflow-hidden border border-[#2B3E38] bg-[#1B2A25]">
          <div className="relative aspect-video w-full bg-[#15221F]">
            <Image
              src={ARCHITECTURAL_FLOW_MEDIA.completePosterSrc}
              alt="BriefReady dark forest marble architectural modules connected by copper evidence channels"
              fill
              sizes="(max-width: 1160px) 100vw, 1160px"
              className="object-contain"
            />
          </div>
          <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-[#263832] px-4 py-2.5 font-mono text-[11px] text-[#9EB0A8]">
            <span>ILLUSTRATIVE ARCHITECTURAL OVERVIEW · CAPTURE → PROTECT</span>
            <span>NO SCROLL LOCK</span>
          </figcaption>
        </figure>

        {/* Five Sequential Chapters in Normal Document Scroll */}
        <ol className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {CINEMATIC_CHAPTERS.map((chapter) => (
            <li
              key={chapter.id}
              className="flex flex-col justify-between border border-[#2B3E38] bg-[#1B2A25] p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#D2AD70]">
                    {chapter.number} · {chapter.label}
                  </span>
                  <span className="h-1.5 w-1.5 rounded-full bg-[#C16A4A]" aria-hidden="true" />
                </div>

                <h3 className="mt-3 font-editorial text-[24px] font-medium leading-[1.16] text-[#F3EFE5]">
                  {chapter.headline}
                </h3>

                <p className="mt-2.5 text-[14.5px] leading-[1.6] text-[#C8D3CE]">
                  {chapter.description}
                </p>

                {chapter.modules ? (
                  <p className="mt-3 border-t border-[#263832] pt-3 font-mono text-[11px] text-[#83B49B]">
                    {chapter.modules.join(' · ')}
                  </p>
                ) : null}

                {chapter.clarificationPreview ? (
                  <div className="mt-4 border border-[#C16A4A]/50 bg-[#15221F] p-3.5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#D2AD70]">
                      Illustrative Clarification
                    </p>
                    <p className="mt-1.5 text-[13.5px] font-medium text-[#F3EFE5]">
                      {chapter.clarificationPreview.question}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[#9EB0A8]">
                      {chapter.clarificationPreview.sourceQuote}
                    </p>
                  </div>
                ) : null}

                {chapter.illustrativeNote ? (
                  <p className="mt-3 border-t border-[#263832] pt-3 font-mono text-[11.5px] leading-[1.55] text-[#9EB0A8]">
                    {chapter.illustrativeNote}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#263832] pt-6">
          <p className="font-mono text-[12px] text-[#9EB0A8]">
            Ready to map your real project requirements with verified evidence?
          </p>
          <Link
            href="/workspace/new"
            className="inline-flex h-11 items-center gap-2 bg-[#1B6B58] px-6 text-[14px] font-semibold text-[#F3EFE5] transition-colors hover:bg-[#145445]"
          >
            <span>Build Your Scope Atlas</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
