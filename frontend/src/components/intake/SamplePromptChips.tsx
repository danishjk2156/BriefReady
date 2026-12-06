'use client';

import React from 'react';
import { FileText } from 'lucide-react';
import { SAMPLE_PROMPTS, type SamplePrompt } from '@/lib/i18n';

export interface SamplePromptChipsProps {
  onSelect: (sample: SamplePrompt) => void;
  disabled?: boolean;
}

export function SamplePromptChips({ onSelect, disabled = false }: SamplePromptChipsProps) {
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 font-sans text-[12.5px] font-medium leading-[1.45] tracking-[-0.005em] text-[var(--text-muted)]">
        <FileText className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
        Sample requests (illustrative, not real client data):
      </p>
      <div className="flex flex-wrap gap-2">
        {SAMPLE_PROMPTS.map((sample) => (
          <button
            key={sample.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(sample)}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-1.5 font-sans text-[13px] font-medium tracking-[-0.01em] text-[var(--text-primary)] transition-colors hover:border-[var(--brand)] hover:bg-[var(--brand-soft)] disabled:opacity-50"
          >
            <span>{sample.title}</span>
            <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[10.5px] font-medium tracking-[0.04em] text-[var(--text-muted)]">
              {sample.badge}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
