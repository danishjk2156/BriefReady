'use client';

import React, { useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { AuditItem } from '@/types/brief';

export interface AuditItemCardProps {
  item: AuditItem;
  isEditable: boolean;
  onHoverStart: (
    offset: { start: number; end: number } | null,
    tier: 'CONFIRMED' | 'UNCLEAR'
  ) => void;
  onHoverEnd: () => void;
  onEditSave: (itemId: string, newValue: string) => Promise<void>;
}

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function AuditItemCard({
  item,
  isEditable,
  onHoverStart,
  onHoverEnd,
  onEditSave,
}: AuditItemCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(item.value === 'To be confirmed' ? '' : item.value);
  const [isSaving, setIsSaving] = useState(false);

  const highlightTier: 'CONFIRMED' | 'UNCLEAR' =
    item.tier === 'UNCLEAR' ? 'UNCLEAR' : 'CONFIRMED';

  const triggerHighlight = () => {
    if (item.verifiedOffset && item.tier !== 'MISSING') {
      onHoverStart(item.verifiedOffset, highlightTier);
    }
  };

  const handleSave = async () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    setIsSaving(true);
    try {
      await onEditSave(item.id, trimmed);
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <article
      tabIndex={0}
      onMouseEnter={triggerHighlight}
      onMouseLeave={onHoverEnd}
      onFocus={triggerHighlight}
      onBlur={onHoverEnd}
      className="group rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-4 transition-colors hover:border-[var(--brand)] focus-visible:border-[var(--brand)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wide text-[var(--text-secondary)]">
            {item.category}
          </span>
          <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">{item.label}</h3>
        </div>
        <div className="flex items-center gap-2">
          {item.confirmationState === 'FREELANCER_ASSUMPTION' && item.tier !== 'CONFIRMED' ? (
            <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-5 tier-proposed">
              Freelancer Draft
            </span>
          ) : (
            <StatusBadge tier={item.tier} />
          )}
          {isEditable && !isEditing ? (
            <button
              type="button"
              onClick={() => {
                setDraft(item.value === 'To be confirmed' ? '' : item.value);
                setIsEditing(true);
              }}
              aria-label={`Edit ${item.label}`}
              className="rounded-[6px] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Value / Inline Editor */}
      <div className="mt-2.5">
        {isEditing ? (
          <div className="space-y-2">
            <input
              type="text"
              dir="auto"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSave();
                } else if (e.key === 'Escape') {
                  setIsEditing(false);
                }
              }}
              placeholder="Enter confirmed requirement detail..."
              className="h-10 w-full rounded-[8px] border border-[var(--brand)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
              autoFocus
            />
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                isLoading={isSaving}
                leftIcon={<Check className="h-3.5 w-3.5" />}
                onClick={() => void handleSave()}
              >
                Save &amp; Mark Confirmed
              </Button>
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<X className="h-3.5 w-3.5" />}
                onClick={() => setIsEditing(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : item.tier === 'MISSING' ? (
          <p className="inline-flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <span className="rounded-full border px-2.5 py-0.5 font-mono text-xs font-medium tier-missing">
              To be confirmed
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              Zero-fabrication policy — not assumed from client message.
            </span>
          </p>
        ) : (
          <p className="text-sm leading-relaxed text-[var(--text-primary)]">{item.value}</p>
        )}
      </div>

      {/* Verbatim Quote Evidence */}
      {item.verbatimQuote ? (
        <div
          className={`mt-3 rounded-[8px] px-3 py-2 ${
            item.tier === 'UNCLEAR' ? 'quote-block-unclear' : 'quote-block-confirmed'
          }`}
        >
          <p
            dir="auto"
            className="font-mono text-[12.5px] leading-[1.55] text-[var(--text-primary)]"
          >
            &ldquo;{item.verbatimQuote}&rdquo;
          </p>
          {item.translatedGloss ? (
            <p className="mt-1 text-xs italic text-[var(--text-secondary)]">
              Gloss: {item.translatedGloss}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Provenance & Vague Term Footer */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <span className="font-mono text-[11px]">
          [{item.provenance.source}] · {formatTimestamp(item.provenance.timestamp)}
        </span>
        {item.vagueTerm ? (
          <span className="rounded-full border px-2 py-0.5 font-mono text-[11px] tier-unclear">
            Vague term: &ldquo;{item.vagueTerm}&rdquo;
          </span>
        ) : null}
      </div>
    </article>
  );
}
