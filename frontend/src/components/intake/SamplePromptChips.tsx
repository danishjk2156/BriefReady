'use client'

import React from 'react'
import { Sparkles } from 'lucide-react'
import { SAMPLE_CLIENT_PROMPTS, type SamplePrompt } from '@/lib/i18n'

interface SamplePromptChipsProps {
  onSelect: (sample: SamplePrompt) => void
  disabled?: boolean
}

export function SamplePromptChips({ onSelect, disabled = false }: SamplePromptChipsProps) {
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
        <Sparkles className="h-3.5 w-3.5 text-[var(--brand)]" />
        Try a sample messy client request:
      </p>
      <div className="flex flex-wrap gap-2">
        {SAMPLE_CLIENT_PROMPTS.map((sample) => (
          <button
            key={sample.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(sample)}
            className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--brand)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            {sample.label}
          </button>
        ))}
      </div>
    </div>
  )
}
