'use client'

import React from 'react'
import { Loader2, Mic, Square } from 'lucide-react'
import { useSpeechToText } from '@/hooks/useSpeechToText'

export interface VoiceInputButtonProps {
  languageCode: string
  onTranscript: (text: string, isFinal: boolean) => void
  onError?: (message: string) => void
  maxDurationSec?: number
  disabled?: boolean
}

export function VoiceInputButton({
  languageCode,
  onTranscript,
  onError,
  maxDurationSec = 60,
  disabled = false,
}: VoiceInputButtonProps) {
  const {
    isRecording,
    isTranscribingFallback,
    interimText,
    elapsedSec,
    startRecording,
    stopRecording,
  } = useSpeechToText({
    languageCode,
    maxDurationSec,
    onTranscript,
    onError,
  })

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={disabled || isTranscribingFallback}
        onClick={() => {
          if (isRecording) stopRecording()
          else void startRecording()
        }}
        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
          isRecording
            ? 'border-red-300 bg-[#FEE2E2] text-[#991B1B] ring-2 ring-red-400/40 dark:border-red-400/40 dark:bg-red-500/20 dark:text-red-200'
            : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--brand)]'
        }`}
      >
        {isTranscribingFallback ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Transcribing…
          </>
        ) : isRecording ? (
          <>
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-600 dark:bg-red-400" />
            <Square className="h-3 w-3 fill-current" />
            Stop ({elapsedSec}s / {maxDurationSec}s)
          </>
        ) : (
          <>
            <Mic className="h-3.5 w-3.5 text-[var(--brand)]" />
            Voice Dictate
          </>
        )}
      </button>

      <span aria-live="polite" className="text-xs text-[var(--text-muted)]">
        {isRecording && interimText ? `Hearing: "${interimText}"` : isRecording ? 'Listening (max 60s)…' : ''}
      </span>
    </div>
  )
}
