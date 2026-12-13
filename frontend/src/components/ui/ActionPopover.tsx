'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export const HOVER_TIPS_HIDDEN_KEY = 'br_hover_tips_hidden';

export function readHoverTipsHidden(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(HOVER_TIPS_HIDDEN_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeHoverTipsHidden(hidden: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (hidden) {
      window.localStorage.setItem(HOVER_TIPS_HIDDEN_KEY, 'true');
    } else {
      window.localStorage.removeItem(HOVER_TIPS_HIDDEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export interface ActionPopoverProps {
  title: string;
  description: string;
  hint?: string;
  disabled?: boolean;
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
}

interface PopoverCoords {
  top: number;
  left: number;
}

function computeClampedPosition(anchor: DOMRect, popWidth = 240, popHeight = 96): PopoverCoords {
  if (typeof window === 'undefined') return { top: 0, left: 0 };
  const pad = 12;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let top = anchor.bottom + 8;
  if (top + popHeight > vh - pad && anchor.top - popHeight - 8 >= pad) {
    top = anchor.top - popHeight - 8;
  }
  top = Math.max(pad, Math.min(vh - popHeight - pad, top));

  const centeredLeft = anchor.left + anchor.width / 2 - popWidth / 2;
  const left = Math.max(pad, Math.min(vw - popWidth - pad, centeredLeft));

  return { top, left };
}

export function ActionPopover({
  title,
  description,
  hint,
  disabled = false,
  children,
}: ActionPopoverProps) {
  const tooltipId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords>({ top: 0, left: 0 });
  const hoverTimerRef = useRef<number | null>(null);
  const anchorElRef = useRef<HTMLElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  const close = useCallback(() => {
    clearHoverTimer();
    setIsOpen(false);
  }, [clearHoverTimer]);

  const updateCoordsFromEl = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popRect = popoverRef.current?.getBoundingClientRect();
    setCoords(
      computeClampedPosition(rect, popRect?.width ?? 240, popRect?.height ?? (hint ? 104 : 82))
    );
  }, [hint]);

  useEffect(() => {
    if (!isOpen) return;
    updateCoordsFromEl(anchorElRef.current);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const onScroll = () => close();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [isOpen, close, updateCoordsFromEl]);

  useEffect(() => () => clearHoverTimer(), [clearHoverTimer]);

  const openAfterDelay = (el: HTMLElement) => {
    if (disabled || readHoverTipsHidden()) return;
    anchorElRef.current = el;
    clearHoverTimer();
    hoverTimerRef.current = window.setTimeout(() => {
      if (readHoverTipsHidden()) return;
      updateCoordsFromEl(el);
      setIsOpen(true);
    }, 350);
  };

  const openImmediate = (el: HTMLElement) => {
    if (disabled || readHoverTipsHidden()) return;
    anchorElRef.current = el;
    clearHoverTimer();
    updateCoordsFromEl(el);
    setIsOpen(true);
  };

  const childProps = children.props;
  const enhancedChild = React.cloneElement(children, {
    'aria-describedby': isOpen ? tooltipId : childProps['aria-describedby'],
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
      childProps.onMouseEnter?.(e);
      openAfterDelay(e.currentTarget);
    },
    onMouseLeave: (e: React.MouseEvent<HTMLElement>) => {
      childProps.onMouseLeave?.(e);
      close();
    },
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      childProps.onFocus?.(e);
      openImmediate(e.currentTarget);
    },
    onBlur: (e: React.FocusEvent<HTMLElement>) => {
      childProps.onBlur?.(e);
      close();
    },
  });

  return (
    <>
      {enhancedChild}
      {isOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={popoverRef}
              id={tooltipId}
              role="tooltip"
              style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
              className="pointer-events-none fixed z-[90] w-max max-w-[240px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2.5 shadow-lg"
            >
              <p className="font-sans text-xs font-semibold text-[var(--text-primary)]">
                {title}
              </p>
              <p className="mt-0.5 font-sans text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {description}
              </p>
              {hint ? (
                <p className="mt-1 font-sans text-[10.5px] italic text-[var(--brand)]">
                  {hint}
                </p>
              ) : null}
            </div>,
            document.body
          )
        : null}
    </>
  );
}
