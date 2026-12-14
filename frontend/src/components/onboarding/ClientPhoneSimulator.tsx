'use client';

import React from 'react';
import { ArrowLeft, CheckCircle2, Clock, ExternalLink, Smartphone, X } from 'lucide-react';

export interface ClientPhoneSimulatorProps {
  isOpen: boolean;
  token: string | null;
  isSubmitted: boolean;
  onClose: () => void;
  onContinueTour?: () => void;
}

export function ClientPhoneSimulator({
  isOpen,
  token,
  isSubmitted,
  onClose,
  onContinueTour,
}: ClientPhoneSimulatorProps) {
  if (!isOpen || !token) return null;

  const clientPath = `/c/${token}`;

  return (
    <aside
      aria-label="Client Clarity Link live phone simulator"
      className="fixed inset-0 z-[75] flex flex-col bg-[var(--bg-surface)] lg:static lg:z-auto lg:w-[395px] lg:shrink-0 lg:border-l lg:border-[var(--border)]"
    >
      {/* Slim device header bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-sans text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] lg:hidden"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Live Brief</span>
          </button>
          <span className="hidden items-center gap-1.5 font-sans text-xs font-semibold text-[var(--text-primary)] lg:inline-flex">
            <Smartphone className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            <span>Client View (Zero-Login)</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isSubmitted ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--tier-confirmed-border)] bg-[var(--tier-confirmed-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--tier-confirmed-text)]">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              <span>Signed &amp; synced!</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--tier-unclear-text)]">
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>Waiting for client sign-off</span>
            </span>
          )}

          {onContinueTour ? (
            <button
              type="button"
              onClick={onContinueTour}
              className="rounded-md bg-[var(--brand)] px-2 py-1 font-sans text-[11px] font-semibold text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)]"
            >
              Continue Tour →
            </button>
          ) : null}

          <a
            href={clientPath}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open in new tab"
            title="Open in new tab"
            className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close phone simulator"
            title="Close phone simulator"
            className="hidden rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] lg:inline-flex"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mobile frame + iframe */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-start overflow-y-auto bg-[var(--bg-canvas)] px-4 py-4">
        <div className="w-[360px] max-w-full overflow-hidden rounded-[28px] border-[6px] border-[var(--ink-border)] bg-[var(--bg-canvas)] shadow-[var(--shadow-float)]">
          <iframe
            src={clientPath}
            title="Client Clarity Link Live Preview"
            className="h-[640px] w-full border-0"
          />
        </div>
        <p className="mt-3 max-w-[340px] text-center font-sans text-[11px] leading-relaxed text-[var(--text-muted)]">
          Try switching EN / தமிழ் / हिन्दी, tapping answers, and signing — watch the Live Brief update beside this phone.
        </p>
      </div>
    </aside>
  );
}
