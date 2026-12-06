'use client';

import React from 'react';
import { Globe } from 'lucide-react';
import { OUTPUT_LANGUAGES, SOURCE_LANGUAGES } from '@/lib/i18n';

export interface LanguageSelectorProps {
  sourceLanguage: string;
  outputLanguage: string;
  onSourceChange: (code: string) => void;
  onOutputChange: (code: string) => void;
}

export function LanguageSelector({
  sourceLanguage,
  outputLanguage,
  onSourceChange,
  onOutputChange,
}: LanguageSelectorProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
          <Globe className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
          Client Message Language
        </span>
        <select
          value={sourceLanguage}
          onChange={(e) => onSourceChange(e.target.value)}
          className="h-10 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
        >
          {SOURCE_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.label} ({lang.nativeLabel})
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          Questions &amp; Clarity Link Language
        </span>
        <select
          value={outputLanguage}
          onChange={(e) => onOutputChange(e.target.value)}
          className="h-10 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
        >
          {OUTPUT_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
