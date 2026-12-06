import React from 'react';
import { Check } from 'lucide-react';

export interface OptionCardProps {
  label: string;
  selected: boolean;
  mode: 'single' | 'multiple';
  onToggle: () => void;
}

export function OptionCard({ label, selected, mode, onToggle }: OptionCardProps) {
  return (
    <button
      type="button"
      role={mode === 'single' ? 'radio' : 'checkbox'}
      aria-checked={selected}
      onClick={onToggle}
      className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-start text-[15px] font-medium transition-colors ${
        selected
          ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--text-primary)]'
          : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand)]'
      }`}
    >
      <span>{label}</span>
      <span
        aria-hidden="true"
        className={`flex h-5 w-5 shrink-0 items-center justify-center border ${
          mode === 'single' ? 'rounded-full' : 'rounded-[6px]'
        } ${
          selected
            ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--on-brand)]'
            : 'border-[var(--border)]'
        }`}
      >
        {selected ? <Check className="h-3.5 w-3.5" /> : null}
      </span>
    </button>
  );
}
