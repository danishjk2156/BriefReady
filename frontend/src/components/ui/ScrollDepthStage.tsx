'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface ScrollDepthStageProps {
  children: React.ReactNode;
  className?: string;
  maxTiltDeg?: number;
}

/**
 * Smooth, sticky-safe arrival stage.
 * Uses IntersectionObserver to glide into place once, then removes transform completely
 * so nested `position: sticky` columns never break and scroll stays locked at 60fps.
 */
export function ScrollDepthStage({ children, className = '' }: ScrollDepthStageProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        shown ? 'opacity-100' : 'translate-y-6 scale-[0.985] opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  );
}
