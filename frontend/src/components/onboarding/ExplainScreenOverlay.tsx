'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export interface ExplainEntry {
  title: string;
  whatItIs: string;
  whenToUse: string;
}

export const EXPLAIN_GLOSSARY: Record<string, ExplainEntry> = {
  readiness: {
    title: 'Scope Readiness Score',
    whatItIs: 'Percentage of required scope dimensions verified by client proof.',
    whenToUse: 'Aim for 80%+ with zero critical paradoxes before locking.',
  },
  'confirmed-scope': {
    title: 'Confirmed Scope',
    whatItIs: 'Requirements backed by verbatim client quotes or signed Clarity answers.',
    whenToUse: 'Your dispute-proof delivery contract.',
  },
  'open-decisions': {
    title: 'Open Decisions',
    whatItIs: 'Vague phrases, missing dates, or contradictions BriefReady refused to guess.',
    whenToUse: 'Convert these into a Client Clarity Link.',
  },
  exclusions: {
    title: 'Explicit Exclusions',
    whatItIs: 'Features explicitly marked out of scope.',
    whenToUse: 'Add boundaries here before locking so Scope Guard flags them automatically.',
  },
  'clarity-link': {
    title: 'Client Clarity Link',
    whatItIs: 'A 7-day, zero-login client form in English, தமிழ், and हिन्दी.',
    whenToUse: 'Send to your client instead of chasing answers over WhatsApp.',
  },
  'scope-atlas': {
    title: '3D Scope Atlas',
    whatItIs: 'Interactive 3D map of requirements, gaps, and evidence connections.',
    whenToUse: 'Visually audit complex briefs at a glance.',
  },
  'version-history': {
    title: 'Version History & Diff',
    whatItIs: 'Automatic brief snapshots (v1, v2...) with side-by-side diffs and 1-click rollback.',
    whenToUse: 'Review what changed after follow-ups or revert draft edits.',
  },
  'scope-guard': {
    title: 'Scope Creep Guard',
    whatItIs: 'Post-lock contract defense mode.',
    whenToUse:
      'After locking, paste any new client ask into chat to detect scope creep and draft a Change Order.',
  },
  'locked-baseline': {
    title: 'Locked Baseline',
    whatItIs: 'Indicates the agreed .docx contract is frozen and protected.',
    whenToUse: 'Future client requests are diffed against this baseline instead of overwriting it.',
  },
  'brief-toggle': {
    title: 'Live Brief Drawer',
    whatItIs: 'Opens or collapses the side-by-side Live Brief, Questions, and 3D Scope Atlas panel.',
    whenToUse: 'Toggle anytime to inspect verified scope or publish a Clarity Link.',
  },
  'live-brief-link': {
    title: 'Live Brief (.docx)',
    whatItIs: 'Shortcut to the active project’s live Word brief document.',
    whenToUse: 'Click to jump straight to the formatted scope contract and export .docx.',
  },
  'change-order-link': {
    title: 'Change-Order Link',
    whatItIs: 'Generates a zero-login client sign-off link for an out-of-scope request.',
    whenToUse: 'Send when a client approves a paid add-on or Phase 2 Change Order.',
  },
};

export interface ExplainScreenOverlayProps {
  isOpen: boolean;
  onClose: () => void;
}

interface PinPosition {
  key: string;
  top: number;
  left: number;
}

export function ExplainScreenOverlay({ isOpen, onClose }: ExplainScreenOverlayProps) {
  const [pins, setPins] = useState<PinPosition[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const scanPins = useCallback(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const els = Array.from(document.querySelectorAll('[data-explain]')) as HTMLElement[];
    const seen = new Set<string>();
    const next: PinPosition[] = [];
    for (const el of els) {
      const key = el.dataset.explain;
      if (!key || !EXPLAIN_GLOSSARY[key] || seen.has(key)) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) {
        continue;
      }
      seen.add(key);
      next.push({
        key,
        top: Math.max(8, Math.min(window.innerHeight - 28, r.top - 6)),
        left: Math.max(8, Math.min(window.innerWidth - 28, r.right - 10)),
      });
    }
    setPins(next);
    if (next.length > 0) {
      setActiveKey((prev) => (prev && next.some((p) => p.key === prev) ? prev : next[0]!.key));
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') {
      setActiveKey(null);
      return;
    }
    scanPins();
    const onUpdate = () => requestAnimationFrame(scanPins);
    window.addEventListener('resize', onUpdate);
    window.addEventListener('scroll', onUpdate, true);
    const mo =
      typeof MutationObserver !== 'undefined' ? new MutationObserver(onUpdate) : null;
    mo?.observe(document.body, { childList: true, subtree: true, attributes: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('resize', onUpdate);
      window.removeEventListener('scroll', onUpdate, true);
      window.removeEventListener('keydown', onKeyDown);
      mo?.disconnect();
    };
  }, [isOpen, scanPins, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const activePin = activeKey ? pins.find((p) => p.key === activeKey) : null;
  const activeEntry = activeKey ? EXPLAIN_GLOSSARY[activeKey] : null;

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[90]">
      {/* Pulsing terracotta ? pins */}
      {pins.map((pin) => {
        const isActive = activeKey === pin.key;
        return (
          <button
            key={pin.key}
            type="button"
            style={{ top: `${pin.top}px`, left: `${pin.left}px` }}
            aria-label={`Explain ${EXPLAIN_GLOSSARY[pin.key]?.title ?? pin.key}`}
            onMouseEnter={() => setActiveKey(pin.key)}
            onFocus={() => setActiveKey(pin.key)}
            onClick={() => setActiveKey((prev) => (prev === pin.key ? null : pin.key))}
            className={`pointer-events-auto fixed inline-flex h-6 w-6 items-center justify-center rounded-full border font-mono text-xs font-bold shadow-md transition-transform ${
              isActive
                ? 'scale-110 border-[var(--on-brand)] bg-[var(--brand-hover)] text-[var(--on-brand)]'
                : 'border-[var(--on-brand)] bg-[var(--brand)] text-[var(--on-brand)] hover:scale-110'
            }`}
          >
            ?
          </button>
        );
      })}

      {/* 260px Ember Glossary Card */}
      {activePin && activeEntry ? (
        <div
          role="tooltip"
          style={{
            top: `${Math.min(
              typeof window !== 'undefined' ? window.innerHeight - 190 : 500,
              activePin.top + 30
            )}px`,
            left: `${Math.max(
              12,
              Math.min(
                typeof window !== 'undefined' ? window.innerWidth - 276 : 800,
                activePin.left - 120
              )
            )}px`,
          }}
          className="onboarding-card-in pointer-events-auto fixed w-[260px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-float)]"
        >
          <p className="font-sans text-xs font-semibold text-[var(--brand)]">
            {activeEntry.title}
          </p>
          <p className="mt-1.5 font-sans text-[11.5px] leading-snug text-[var(--text-primary)]">
            <strong className="font-semibold">What it is:</strong> {activeEntry.whatItIs}
          </p>
          <p className="mt-1 font-sans text-[11.5px] leading-snug text-[var(--text-secondary)]">
            <strong className="font-semibold text-[var(--text-primary)]">When to use it:</strong>{' '}
            {activeEntry.whenToUse}
          </p>
        </div>
      ) : null}
    </div>,
    document.body
  );
}
