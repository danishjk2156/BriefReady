'use client';

import React, { useEffect, useRef } from 'react';

/**
 * Global zero-rerender architectural scroll progress hairline mounted across every page.
 * Updates directly via transform: scaleX(...) on passive scroll.
 */
export function PageScrollProgress() {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;

    const update = () => {
      raf = 0;
      const el = barRef.current;
      if (!el) return;
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / max));
      el.style.transform = `scaleX(${ratio})`;
      el.style.opacity = ratio > 0.005 ? '1' : '0';
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2.5px] bg-transparent"
    >
      <div
        ref={barRef}
        className="h-full origin-left bg-gradient-to-r from-[#0F766E] via-[#2BC0AE] to-[#6D94CC] transition-opacity duration-200"
        style={{ transform: 'scaleX(0)', opacity: 0 }}
      />
    </div>
  );
}
