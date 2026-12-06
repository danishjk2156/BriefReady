'use client';

import React from 'react';
import { Loader2, Mic, Square } from 'lucide-react';
import { useSpeechToText } from '@/hooks/useSpeechToText';

export interface VoiceInputButtonProps {
  languageCode: string; // e.g., 'en-US', 'ta-IN', 'hi-IN', 'ar-SA'
  onTranscript: (text: string, isFinal: boolean) => void;
  onError?: (message: string) => void;
  maxDurationSec?: number; // Default: 60
  disabled?: boolean;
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
    isTranscribing,
    elapsedSec,
    interimText,
    mode,
    startRecording,
    stopRecording,
  } = useSpeechToText({
    languageCode,
    maxDurationSec,
    onTranscript,
    onError,
  });

  const remaining = Math.max(0, maxDurationSec - elapsedSec);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={disabled || isTranscribing || mode === 'unsupported'}
        onClick={isRecording ? stopRecording : startRecording}
        aria-pressed={isRecording}
        title={
          mode === 'unsupported'
            ? 'Voice input unavailable in this browser'
            : isRecording
            ? 'Stop voice dictation'
            : 'Dictate short client snippet (max 60s)'
        }
        className={`inline-flex h-8 items-center gap-1.5 rounded-[7px] border px-2.5 font-sans text-[13px] font-medium tracking-[-0.01em] transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
          isRecording
            ? 'voice-recording-pulse tier-danger'
            : 'border-[var(--border)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--brand)] hover:text-[var(--text-primary)]'
        }`}
      >
        {isTranscribing ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <span>Transcribing…</span>
          </>
        ) : isRecording ? (
          <>
            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
            <span>Stop</span>
            <span className="font-mono text-[11px] tabular-nums">{remaining}s</span>
          </>
        ) : (
          <>
            <Mic className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
            <span>Dictate</span>
          </>
        )}
      </button>

      <div aria-live="polite" className="text-xs text-[var(--text-muted)]">
        {isRecording && interimText ? (
          <span className="font-mono italic text-[var(--text-secondary)]">
            “{interimText}”
          </span>
        ) : isRecording ? (
          <span>Listening in {languageCode}…</span>
        ) : null}
      </div>
    </div>
  );
}
