'use client';

import { useCallback, useRef } from 'react';

export interface CardProjection {
  x: number;
  y: number;
  /** Perspective scale relative to the card's authored CSS size. */
  scale: number;
  z: number;
  visible: boolean;
}

export type ProjectionMap = Readonly<Record<string, CardProjection>>;

/**
 * Applies the scene's projection to card wrappers imperatively, so camera motion never causes
 * React renders. `flush` re-applies the last projection to cards that mounted since.
 */
export function useCardProjection() {
  const elements = useRef(new Map<string, HTMLElement>());
  const last = useRef<ProjectionMap>({});

  const place = (id: string, el: HTMLElement, map: ProjectionMap) => {
    const p = map[id];
    if (!p) return;
    el.style.visibility = p.visible ? 'visible' : 'hidden';
    el.style.zIndex = String(p.z);
    const clampedScale = Math.max(0.48, Math.min(1.12, p.scale));
    el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -50%) scale(${clampedScale})`;
  };

  const register = useCallback((id: string, el: HTMLElement | null) => {
    if (el) elements.current.set(id, el);
    else elements.current.delete(id);
  }, []);

  const onProject = useCallback((map: ProjectionMap) => {
    last.current = map;
    elements.current.forEach((el, id) => place(id, el, map));
  }, []);

  const flush = useCallback(() => onProject(last.current), [onProject]);

  return { register, onProject, flush };
}
