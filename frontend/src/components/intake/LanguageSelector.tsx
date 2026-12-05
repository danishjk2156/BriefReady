'use client'

import React from 'react'
import { Languages } from 'lucide-react'
import { OUTPUT_LANGUAGES, SPEECH_LANGUAGES, SUPPORTED_LANGUAGES } from '@/lib/i18n'

export interface LanguageSelectorProps {
  sourceLanguage: string
  outputLanguage: string
  speechLanguage?: 'en' | 'ta' | 'hi'
  onSourceChange: (code: string) => void
  onOutputChange: (code: string) => void
  onSpeechLanguageChange?: (code: 'en' | 'ta' | 'hi') => void
}

export function LanguageSelector({
  sourceLanguage,
  outputLanguage,
  speechLanguage,
  onSourceChange,
  onOutputChange,
  onSpeechLanguageChange,
}: LanguageSelectorProps) {
  return (
    <div className={`grid gap-3 ${onSpeechLanguageChange ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
      <div>
        <label
          htmlFor="source-language-select"
          className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]"
        >
          <Languages className="h-3.5 w-3.5 text-[var(--brand)]" />
          Request Language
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
          Form / Brief Language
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

      {onSpeechLanguageChange && speechLanguage && (
        <div>
          <label
            htmlFor="speech-language-select"
            className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
          >
            Voice Input (EN / TA / HI)
          </label>
          <select
            id="speech-language-select"
            value={speechLanguage}
            onChange={(e) => onSpeechLanguageChange(e.target.value as 'en' | 'ta' | 'hi')}
            className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
          >
            {SPEECH_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label} ({lang.nativeLabel})
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  )
}
