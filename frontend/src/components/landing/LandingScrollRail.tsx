'use client';

import React, { useEffect, useState } from 'react';

const SECTIONS = [
  { id: 'hero', label: 'Hero' },
  { id: 'problem', label: 'Problem' },
  { id: 'product', label: 'Product' },
  { id: 'flow', label: '3D Story' },
  { id: 'scope-atlas', label: 'Scope Atlas' },
  { id: 'how-it-works', label: 'How It Works' },
  { id: 'trust', label: 'Security' },
  { id: 'faq', label: 'FAQ' },
] as const;

/**
 * Floating chapter scroll rail across the entire landing page (wide viewports).
 * Gives visitors continuous spatial orientation and 1-click smooth jumps.
 */
export function LandingScrollRail() {
  const [activeId, setActiveId] = useState<string>('hero');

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
    };

    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <nav
      aria-label="Page sections"
      className="fixed right-4 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-1 rounded-full border border-[#2C3639]/70 bg-[#141819]/82 px-2 py-2.5 shadow-[0_12px_30px_rgba(0,0,0,0.3)] backdrop-blur-md 2xl:flex"
    >
      {SECTIONS.map((sec) => {
        const active = activeId === sec.id;
        return (
          <a
            key={sec.id}
            href={`#${sec.id}`}
            title={sec.label}
            aria-current={active ? 'location' : undefined}
            className="group flex items-center justify-end gap-2 py-1"
          >
            <span
              className={`font-mono text-[10px] transition-opacity ${
                active
                  ? 'font-semibold text-[#2BC0AE] opacity-100'
                  : 'text-[#A7AFAB] opacity-0 group-hover:opacity-100'
              }`}
            >
              {sec.label}
            </span>
            <span
              className={`block rounded-full transition-all duration-200 ${
                active
                  ? 'h-2.5 w-2.5 bg-[#2BC0AE] ring-4 ring-[#2BC0AE]/20'
                  : 'h-1.5 w-1.5 bg-[#63706D] group-hover:bg-[#E5EAE8]'
              }`}
            />
          </a>
        );
      })}
    </nav>
  );
}
