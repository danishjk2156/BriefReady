'use client';

import React, { useEffect, useState } from 'react';

const SECTIONS = [
  { id: 'hero', label: 'Hero' },
  { id: 'problem', label: 'Problem' },
  { id: 'product', label: 'Workspace' },
  { id: 'flow', label: 'Visual Flow' },
  { id: 'scope-atlas', label: 'Scope Atlas' },
  { id: 'how-it-works', label: 'Workflow' },
  { id: 'trust', label: 'Trust' },
  { id: 'faq', label: 'FAQ' },
] as const;

/**
 * Floating Graphite + Jade + Brass chapter scroll rail with live page scroll progress
 * and 1-click smooth jumps across all landing chapters.
 */
export function LandingScrollRail() {
  const [activeId, setActiveId] = useState<string>('hero');
  const [scrollPct, setScrollPct] = useState(0);

  useEffect(() => {
    const update = () => {
      const mid = window.innerHeight * 0.38;
      let current = 'hero';
      for (const sec of SECTIONS) {
        const el = document.getElementById(sec.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= mid) current = sec.id;
      }
      setActiveId(current);

      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setScrollPct(Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100)));
    };

    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <nav
      aria-label="Page sections"
      className="fixed right-3 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-1.5 rounded-full border border-[#3B2C26] bg-[#171311]/95 px-2.5 py-3 shadow-[0_14px_34px_rgba(0,0,0,0.38)] 2xl:flex"
    >
      {/* Live vertical progress bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-[13px] top-4 bottom-4 w-[2px] overflow-hidden rounded-full bg-[#2E221D]"
      >
        <div
          className="w-full rounded-full bg-gradient-to-b from-[#F05A36] to-[#D5B46A] transition-[height] duration-150"
          style={{ height: `${scrollPct.toFixed(1)}%` }}
        />
      </div>

      {SECTIONS.map((sec) => {
        const active = activeId === sec.id;
        return (
          <a
            key={sec.id}
            href={`#${sec.id}`}
            title={sec.label}
            aria-current={active ? 'location' : undefined}
            className="group relative z-10 flex items-center justify-end gap-2 py-1"
          >
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] transition-all duration-150 ${
                active
                  ? 'bg-[#271C18] font-semibold text-[#E5A18D] opacity-100'
                  : 'bg-[#271C18]/90 text-[#BFB0A6] opacity-0 group-hover:opacity-100'
              }`}
            >
              {sec.label}
            </span>
            <span
              className={`block rounded-full transition-all duration-200 ${
                active
                  ? 'h-2.5 w-2.5 bg-[#F05A36] ring-4 ring-[#F05A36]/20'
                  : 'h-1.5 w-1.5 bg-[#6E584E] group-hover:scale-125 group-hover:bg-[#D5B46A]'
              }`}
            />
          </a>
        );
      })}
    </nav>
  );
}
