'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AtlasViewer, type AtlasViewerProps } from './AtlasViewer';

const NEAR_VIEWPORT = '300px';

export interface LazyAtlasProps extends AtlasViewerProps {
  /** Mount immediately for above-the-fold hero scenes instead of waiting for IntersectionObserver. */
  eager?: boolean;
}

/** Mounts the viewer, and so loads the 3D chunk, only once it is close to the viewport (unless eager). */
export function LazyAtlas({ eager = false, ...props }: LazyAtlasProps) {
  const holder = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(eager);

  useEffect(() => {
    const el = holder.current;
    if (!el || near) return;
    if (!('IntersectionObserver' in window)) {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: NEAR_VIEWPORT }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [near]);

  return (
    <div ref={holder} className="min-h-[360px]">
      {near ? <AtlasViewer {...props} /> : null}
    </div>
  );
}
