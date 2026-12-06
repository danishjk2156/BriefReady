'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  FileText,
  Layers,
  Lock,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

export type ScopeCardTone = 'teal' | 'indigo' | 'amber' | 'crimson';

export type ScopeStatIcon =
  | 'check'
  | 'warn'
  | 'missing'
  | 'shield'
  | 'file'
  | 'layers'
  | 'lock'
  | 'sparkle';

export interface ScopeCardStat {
  label: string;
  value: string;
  icon?: ScopeStatIcon;
}

export interface ScopeDeckCardData {
  id: string;
  title: string;
  badge: string;
  tone: ScopeCardTone;
  eyebrow?: string;
  quote?: string | null;
  quotes?: string[];
  summary: string;
  highlights?: string[];
  stats: [ScopeCardStat, ScopeCardStat, ScopeCardStat, ScopeCardStat];
  footerTag?: string;
  edition: string;
}

const TONE_STYLES: Record<
  ScopeCardTone,
  {
    frame: string;
    innerBg: string;
    headerText: string;
    badgeBg: string;
    windowBg: string;
    windowBorder: string;
    statBg: string;
    statBorder: string;
    accentText: string;
    glowShadow: string;
  }
> = {
  teal: {
    frame: 'bg-gradient-to-b from-[#E5A18D] via-[#B8422B] to-[#702A26]',
    innerBg: 'bg-[#171311]',
    headerText: 'text-[#F4EFE8]',
    badgeBg: 'bg-[#171311]/90 text-[#D8DC79] border-[#D8DC79]/35',
    windowBg: 'bg-[#271C18]',
    windowBorder: 'border-[#3D2D27]',
    statBg: 'bg-[#211714]',
    statBorder: 'border-[#382923]',
    accentText: 'text-[#D8DC79]',
    glowShadow: 'shadow-[0_24px_56px_rgba(23,19,17,0.38)]',
  },
  indigo: {
    frame: 'bg-gradient-to-b from-[#8EA8BE] via-[#566E82] to-[#394A59]',
    innerBg: 'bg-[#181617]',
    headerText: 'text-[#F4EFE8]',
    badgeBg: 'bg-[#171311]/90 text-[#C0D3E3] border-[#8EA8BE]/40',
    windowBg: 'bg-[#241E1C]',
    windowBorder: 'border-[#3B312E]',
    statBg: 'bg-[#1E1918]',
    statBorder: 'border-[#352C29]',
    accentText: 'text-[#8EA8BE]',
    glowShadow: 'shadow-[0_24px_56px_rgba(23,19,17,0.38)]',
  },
  amber: {
    frame: 'bg-gradient-to-b from-[#E5C983] via-[#D5B46A] to-[#8F7033]',
    innerBg: 'bg-[#1C1713]',
    headerText: 'text-[#F4EFE8]',
    badgeBg: 'bg-[#171311]/90 text-[#ECD59E] border-[#D5B46A]/45',
    windowBg: 'bg-[#271F19]',
    windowBorder: 'border-[#443628]',
    statBg: 'bg-[#211A15]',
    statBorder: 'border-[#3B2F23]',
    accentText: 'text-[#D5B46A]',
    glowShadow: 'shadow-[0_24px_56px_rgba(23,19,17,0.38)]',
  },
  crimson: {
    frame: 'bg-gradient-to-b from-[#D7886C] via-[#C16A4A] to-[#8C4931]',
    innerBg: 'bg-[#201614]',
    headerText: 'text-[#F3EFE5]',
    badgeBg: 'bg-[#19110F]/90 text-[#ECA894] border-[#C16A4A]/45',
    windowBg: 'bg-[#291C19]',
    windowBorder: 'border-[#4D322B]',
    statBg: 'bg-[#241916]',
    statBorder: 'border-[#422B25]',
    accentText: 'text-[#DF8D77]',
    glowShadow: 'shadow-[0_24px_56px_rgba(32,22,20,0.34)]',
  },
};

function StatIcon({ name, className }: { name?: ScopeStatIcon; className: string }) {
  switch (name) {
    case 'check':
      return <CheckCircle2 className={className} aria-hidden="true" />;
    case 'warn':
      return <AlertTriangle className={className} aria-hidden="true" />;
    case 'missing':
      return <CircleDashed className={className} aria-hidden="true" />;
    case 'shield':
      return <ShieldAlert className={className} aria-hidden="true" />;
    case 'file':
      return <FileText className={className} aria-hidden="true" />;
    case 'layers':
      return <Layers className={className} aria-hidden="true" />;
    case 'lock':
      return <Lock className={className} aria-hidden="true" />;
    case 'sparkle':
      return <Sparkles className={className} aria-hidden="true" />;
    default:
      return null;
  }
}

export interface ScopeCollectibleCardProps {
  card: ScopeDeckCardData;
  active?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Framed architectural collectible card inspired by fanned card decks,
 * adapted strictly to BriefReady's obsidian + teal + indigo + semantic palette.
 */
export function ScopeCollectibleCard({
  card,
  active = false,
  compact = false,
  className = '',
}: ScopeCollectibleCardProps) {
  const s = TONE_STYLES[card.tone];

  return (
    <div
      className={`dark rounded-[20px] p-[5px] transition-shadow duration-300 ${s.frame} ${
        active ? s.glowShadow : 'shadow-[0_16px_38px_rgba(0,0,0,0.32)]'
      } ${className}`}
    >
      <div className={`flex h-full flex-col justify-between rounded-[16px] ${s.innerBg} p-3.5 text-[#F1F2EE]`}>
        {/* Top Collectible Title + Status Pill */}
        <div className="flex items-center justify-between gap-2 pb-2.5">
          <h4 className={`truncate font-display text-[13.5px] font-extrabold uppercase tracking-[0.06em] ${s.headerText}`}>
            {card.title}
          </h4>
          <span
            className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.08em] ${s.badgeBg}`}
          >
            {card.badge}
          </span>
        </div>

        {/* Framed Center Evidence Window */}
        <div
          className={`flex flex-1 flex-col justify-between rounded-[12px] border ${s.windowBorder} ${s.windowBg} ${
            compact ? 'p-3' : 'p-3.5'
          }`}
        >
          <div>
            {card.eyebrow ? (
              <p className={`text-[10.5px] font-semibold uppercase tracking-[0.12em] ${s.accentText}`}>
                {card.eyebrow}
              </p>
            ) : null}

            {card.quotes && card.quotes.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {card.quotes.map((q) => (
                  <blockquote
                    key={q}
                    dir="auto"
                    className="rounded-[6px] border border-white/10 bg-black/35 px-2.5 py-1 font-mono text-[11.5px] leading-snug text-[#EFF3F1]"
                  >
                    &ldquo;{q}&rdquo;
                  </blockquote>
                ))}
              </div>
            ) : card.quote ? (
              <blockquote
                dir="auto"
                className="mt-2 rounded-[8px] border border-white/10 bg-black/35 px-3 py-2 font-mono text-[12px] leading-relaxed text-[#EFF3F1]"
              >
                &ldquo;{card.quote}&rdquo;
              </blockquote>
            ) : null}

            <p className="mt-2.5 text-[12.5px] leading-[1.55] text-[#C8D1CE]">{card.summary}</p>
          </div>

          {card.highlights && card.highlights.length > 0 ? (
            <ul className="mt-3 space-y-1 border-t border-white/10 pt-2.5">
              {card.highlights.map((item) => (
                <li key={item} className="flex items-center gap-1.5 text-[11.5px] text-[#DCE4E1]">
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${s.frame}`} aria-hidden="true" />
                  <span className="truncate">{item}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {/* 2×2 Structured Stat Grid */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          {card.stats.map((stat) => (
            <div
              key={stat.label}
              className={`flex flex-col justify-between gap-0.5 rounded-[9px] border ${s.statBorder} ${s.statBg} ${
                compact ? 'px-2.5 py-1.5' : 'px-2.5 py-2'
              }`}
            >
              <span className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.07em] text-[#9EB0AC]">
                <StatIcon name={stat.icon} className={`h-3 w-3 shrink-0 ${s.accentText}`} />
                <span className="truncate">{stat.label}</span>
              </span>
              <span
                className={`font-display font-bold leading-tight text-[#F3F6F5] ${
                  compact ? 'text-[12px]' : 'text-[13px]'
                }`}
              >
                {stat.value}
              </span>
            </div>
          ))}
        </div>

        {/* Collectible Footer Strip */}
        <div className="mt-2.5 flex items-center justify-between pt-0.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#8E9B97]">
          <span>{card.footerTag ?? 'BRIEFREADY · SCOPE'}</span>
          <span className="rounded-full border border-white/15 bg-black/35 px-2 py-0.5 font-mono text-[9.5px] text-[#DCE4E1]">
            {card.edition}
          </span>
        </div>
      </div>
    </div>
  );
}

export interface ScopeCardDeckProps {
  cards: [ScopeDeckCardData, ScopeDeckCardData, ScopeDeckCardData];
  defaultActiveIndex?: number;
  ariaLabel?: string;
}

/**
 * Interactive 3-Card Fanned Deck:
 * Left (-8deg), Center (elevated upright), Right (+8deg).
 * Clicking any card or selector pill smoothly brings that card to the front.
 */
export function ScopeCardDeck({
  cards,
  defaultActiveIndex = 1,
  ariaLabel = 'Interactive scope card deck',
}: ScopeCardDeckProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [activeIndex, setActiveIndex] = useState<number>(defaultActiveIndex);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; gx: number; gy: number }>({
    rx: 0,
    ry: 0,
    gx: 50,
    gy: 35,
  });

  const step = (dir: -1 | 1) => {
    setActiveIndex((prev) => (prev + dir + cards.length) % cards.length);
  };

  const onActiveMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - ny) * 10,
      ry: (nx - 0.5) * 12,
      gx: Math.round(nx * 100),
      gy: Math.round(ny * 100),
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0, gx: 50, gy: 35 });

  return (
    <div
      aria-label={ariaLabel}
      className="w-full"
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          step(-1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          step(1);
        }
      }}
    >
      {/* Desktop Fanned 3-Card Stage with Interactive 3D Pointer Tilt */}
      <div
        className="relative mx-auto hidden min-h-[500px] max-w-4xl items-center justify-center py-8 md:flex"
        style={{ perspective: '1200px' }}
      >
        {cards.map((card, idx) => {
          const isActive = idx === activeIndex;
          const diff = idx - activeIndex;
          const slot = diff === 2 ? -1 : diff === -2 ? 1 : diff;

          const transform = isActive
            ? `translate3d(0px, -10px, 44px) rotateX(${tilt.rx.toFixed(1)}deg) rotateY(${tilt.ry.toFixed(1)}deg) scale(1.03)`
            : slot < 0
            ? 'translate3d(-260px, 18px, -30px) rotate(-8deg) scale(0.92)'
            : 'translate3d(260px, 18px, -30px) rotate(8deg) scale(0.92)';

          return (
            <button
              key={card.id}
              type="button"
              aria-pressed={isActive}
              aria-label={`Inspect ${card.title} card`}
              onClick={() => {
                setActiveIndex(idx);
                resetTilt();
              }}
              onPointerMove={isActive ? onActiveMove : undefined}
              onPointerLeave={isActive ? resetTilt : undefined}
              style={{
                transform,
                zIndex: isActive ? 30 : 15,
                transformStyle: 'preserve-3d',
              }}
              className={`group absolute w-[310px] cursor-pointer rounded-[20px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] focus-visible:ring-offset-4 lg:w-[330px] ${
                isActive
                  ? 'transition-transform duration-150 ease-out'
                  : 'transition-all duration-300 ease-out hover:-translate-y-2 hover:brightness-110'
              }`}
            >
              <div className="relative">
                <ScopeCollectibleCard card={card} active={isActive} />
                {isActive && !reducedMotion ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[20px] opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                    style={{
                      background: `radial-gradient(circle 220px at ${tilt.gx}% ${tilt.gy}%, rgba(53, 198, 161, 0.14), transparent 70%)`,
                    }}
                  />
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      {/* Mobile Stacked Single-Card View with Quick Switcher */}
      <div className="mx-auto max-w-sm md:hidden">
        <ScopeCollectibleCard card={cards[activeIndex]} active />
      </div>

      {/* Crisp Deck Selector Pills + Prev/Next Controls */}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          aria-label="Previous card in deck"
          onClick={() => step(-1)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--brand)] hover:text-[var(--text-primary)]"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <div
          role="tablist"
          aria-label="Select card in deck"
          className="flex flex-wrap items-center justify-center gap-2"
        >
          {cards.map((card, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={card.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActiveIndex(idx);
                  resetTilt();
                }}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors duration-200 ${
                  isActive
                    ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--on-brand)]'
                    : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--brand)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="font-mono text-[10px] opacity-80">{card.edition}</span>
                <span>{card.title}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          aria-label="Next card in deck"
          onClick={() => step(1)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--brand)] hover:text-[var(--text-primary)]"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
