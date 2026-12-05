'use client'

import React, { useState } from 'react'
import { Check, Pencil, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ProvenanceTag } from '@/components/ui/ProvenanceTag'
import { StatusBadge } from '@/components/ui/StatusBadge'
import type { AuditItem, VerifiedOffset } from '@/types/brief'

export interface AuditItemCardProps {
  item: AuditItem
  isEditable: boolean
  onHoverStart: (offset: VerifiedOffset | null, tier: 'CONFIRMED' | 'UNCLEAR') => void
  onHoverEnd: () => void
  onEditSave: (itemId: string, newValue: string) => Promise<void>
}

export function AuditItemCard({
  item,
  isEditable,
  onHoverStart,
  onHoverEnd,
  onEditSave,
}: AuditItemCardProps) {
  const [editing, setEditing] = useState(false)
  const [draftValue, setDraftValue] = useState(item.value)
  const [saving, setSaving] = useState(false)

  const canHighlight = item.tier === 'CONFIRMED' || item.tier === 'UNCLEAR'

  const quoteBarColor =
    item.tier === 'UNCLEAR'
      ? 'border-l-[3px] border-l-amber-400'
      : 'border-l-[3px] border-l-emerald-500'

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!draftValue.trim()) return
    setSaving(true)
    try {
      await onEditSave(item.id, draftValue.trim())
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <article
      tabIndex={0}
      onMouseEnter={() => {
        if (canHighlight) {
          onHoverStart(item.verifiedOffset ?? null, item.tier as 'CONFIRMED' | 'UNCLEAR')
        }
      }}
      onMouseLeave={onHoverEnd}
      onFocus={() => {
        if (canHighlight) {
          onHoverStart(item.verifiedOffset ?? null, item.tier as 'CONFIRMED' | 'UNCLEAR')
        }
      }}
      onBlur={onHoverEnd}
      className="br-surface-card p-4 transition-colors hover:border-[var(--brand)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
            {item.category}
          </span>
          <StatusBadge tier={item.tier} />
          {item.vagueTerm && (
            <span className="rounded-full border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--tier-unclear-text)]">
              Vague: “{item.vagueTerm}”
            </span>
          )}
        </div>

        {isEditable && !editing && (
          <button
            type="button"
            onClick={() => {
              setDraftValue(item.value)
              setEditing(true)
            }}
            aria-label={`Edit ${item.label}`}
            className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-1.5 text-[var(--text-muted)] hover:text-[var(--brand)]"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <h3 className="mt-2.5 text-[15px] font-semibold text-[var(--text-primary)]">{item.label}</h3>

      {editing ? (
        <form onSubmit={handleSave} className="mt-2 space-y-2.5">
          <textarea
            rows={2}
            dir="auto"
            value={draftValue}
            onChange={(e) => setDraftValue(e.target.value)}
            className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-2.5 text-sm text-[var(--text-primary)]"
          />
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<X className="h-3.5 w-3.5" />}
              onClick={() => setEditing(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              isLoading={saving}
              leftIcon={<Check className="h-3.5 w-3.5" />}
            >
              Save [Manual Edit]
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-1 text-[14px] leading-[1.6] text-[var(--text-secondary)]">
          {item.tier === 'MISSING' && item.value.toLowerCase() === 'to be confirmed' ? (
            <span className="font-mono text-xs font-semibold text-[var(--tier-missing-text)]">
              To be confirmed
            </span>
          ) : (
            item.value
          )}
        </p>
      )}

      {item.verbatimQuote && (
        <blockquote dir="auto" className={`br-quote-block mt-3 px-3.5 py-2.5 ${quoteBarColor}`}>
          <p className="text-[12px] leading-[1.5] text-[var(--text-primary)]">
            “{item.verbatimQuote}”
          </p>
          {item.translatedGloss && (
            <p dir="ltr" className="mt-1 font-sans text-xs text-[var(--text-muted)]">
              Gloss: {item.translatedGloss}
            </p>
          )}
        </blockquote>
      )}

      <div className="mt-3">
        <ProvenanceTag source={item.provenance.source} timestamp={item.provenance.timestamp} />
      </div>
    </article>
  )
}
