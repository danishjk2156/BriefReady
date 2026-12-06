import React from 'react';
import Link from 'next/link';

export interface BrandMarkProps {
  tagline?: boolean;
  tone?: 'default' | 'onInk';
  href?: string;
  className?: string;
  ariaLabel?: string;
}

/**
 * Custom BriefReady architectural mark:
 * An isometric scope frame enclosing a verified warm-amber decision node,
 * designed to pair with dark-obsidian DecisionOS-style surfaces and warm neutral canvases.
 */
function BriefReadyGlyph({ tone }: { tone: 'default' | 'onInk' }) {
  const frameBg =
    tone === 'onInk'
      ? 'bg-[#1D2325] border-[#343E41] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
      : 'bg-[#151A1C] border-[#2C3538] shadow-[0_2px_10px_rgba(21,26,28,0.18)]';

  return (
    <span
      className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border transition-transform duration-200 group-hover:scale-[1.03] ${frameBg}`}
    >
      <svg
        viewBox="0 0 28 28"
        fill="none"
        className="h-5 w-5"
        aria-hidden="true"
      >
        {/* Outer isometric scope hexagon */}
        <path
          d="M14 2.5L24 8.25V19.75L14 25.5L4 19.75V8.25L14 2.5Z"
          stroke="#F1F2EE"
          strokeOpacity="0.88"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Internal architectural axis lines */}
        <path
          d="M14 2.5V13.8M14 13.8L23.5 8.5M14 13.8L4.5 8.5"
          stroke="#14A392"
          strokeOpacity="0.85"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        {/* Lower structural spine */}
        <path
          d="M14 13.8V25"
          stroke="#F1F2EE"
          strokeOpacity="0.35"
          strokeWidth="1.2"
          strokeDasharray="2 2"
        />
        {/* Verified core decision node */}
        <circle cx="14" cy="13.8" r="3.1" fill="#14A392" />
        <circle cx="14" cy="13.8" r="1.2" fill="#151A1C" />
      </svg>
    </span>
  );
}

export function BrandMark({
  tagline = false,
  tone = 'default',
  href = '/',
  className = '',
  ariaLabel,
}: BrandMarkProps) {
  const primaryText = tone === 'onInk' ? 'text-[#F1F2EE]' : 'text-[var(--text-primary)]';
  const accentText = tone === 'onInk' ? 'text-[#2BC0AE]' : 'text-[var(--brand)]';
  const subText = tone === 'onInk' ? 'text-[#9DA7A4]' : 'text-[var(--text-muted)]';

  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className={`group inline-flex min-h-[44px] items-center gap-2.5 ${primaryText} focus-visible:rounded-[10px] ${className}`}
    >
      <BriefReadyGlyph tone={tone} />
      <span className="flex flex-col">
        <span className="flex items-baseline gap-1 font-display text-[17px] font-extrabold leading-none tracking-[-0.025em]">
          <span>BriefReady</span>
          <span
            className="hidden h-1.5 w-1.5 rounded-full bg-[#14A392] sm:inline-block"
            aria-hidden="true"
          />
          <span className={`hidden font-mono text-[10px] font-semibold uppercase tracking-[0.14em] sm:inline ${accentText}`}>
            SCOPE
          </span>
        </span>
        {tagline ? (
          <span
            className={`mt-1 font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] ${subText}`}
          >
            Zero-Fabrication Firewall
          </span>
        ) : null}
      </span>
    </Link>
  );
}
