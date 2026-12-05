'use client'

import React from 'react'
import { Languages } from 'lucide-react'
import { OUTPUT_LANGUAGES, SUPPORTED_LANGUAGES } from '@/lib/i18n'

export interface LanguageSelectorProps {
  sourceLanguage: string
  outputLanguage: string
  onSourceChange: (code: string) => void
  onOutputChange: (code: string) => void
}

export function LanguageSelector({
  sourceLanguage,
  outputLanguage,
  onSourceChange,
  onOutputChange,
}: LanguageSelectorProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label
          htmlFor="source-language-select"
          className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]"
        >
          <Languages className="h-3.5 w-3.5 text-[var(--brand)]" />
          Client Message Language
        </label>
        <select
          id="source-language-select"
          value={sourceLanguage}
          onChange={(e) => onSourceChange(e.target.value)}
          className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.label} ({lang.nativeLabel})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="output-language-select"
          className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
        >
          Brief & Clarity Link Language
        </label>
        <select
          id="output-language-select"
          value={outputLanguage}
          onChange={(e) => onOutputChange(e.target.value)}
          className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
        >
          {OUTPUT_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.label} ({lang.nativeLabel})
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
