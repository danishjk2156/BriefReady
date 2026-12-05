'use client'

import React, { useRef, useState } from 'react'
import {
  ArrowUp,
  FileText,
  Image as ImageIcon,
  Loader2,
  Mic,
  Plus,
  Square,
  X,
} from 'lucide-react'
import { useSpeechToText } from '@/hooks/useSpeechToText'
import { getSpeechLocale, OUTPUT_LANGUAGES, SPEECH_LANGUAGES } from '@/lib/i18n'

export interface ChatAttachment {
  id: string
  name: string
  kind: 'image' | 'document'
  sizeLabel: string
  previewUrl?: string
  extractedText?: string
}

interface ChatComposerProps {
  value: string
  onChange: (value: string) => void
  attachments: ChatAttachment[]
  onAddAttachments: (files: ChatAttachment[]) => void
  onRemoveAttachment: (id: string) => void
  speechLanguage: 'en' | 'ta' | 'hi'
  onSpeechLanguageChange: (lang: 'en' | 'ta' | 'hi') => void
  outputLanguage: string
  onOutputLanguageChange: (lang: string) => void
  isSubmitting: boolean
  placeholder?: string
  onSubmit: (inputMethod: 'paste' | 'voice') => void
  onVoiceError?: (message: string) => void
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function ChatComposer({
  value,
  onChange,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  speechLanguage,
  onSpeechLanguageChange,
  outputLanguage,
  onOutputLanguageChange,
  isSubmitting,
  placeholder = 'Paste a client request, ask to refine the brief, or dictate in Tamil, English, or Hindi…',
  onSubmit,
  onVoiceError,
}: ChatComposerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [inputMethod, setInputMethod] = useState<'paste' | 'voice'>('paste')

  const {
    isRecording,
    isTranscribingFallback,
    interimText,
    elapsedSec,
    maxDurationSec,
    startRecording,
    stopRecording,
  } = useSpeechToText({
    languageCode: getSpeechLocale(speechLanguage),
    maxDurationSec: 60,
    onTranscript: (text, isFinal) => {
      if (!isFinal) return
      setInputMethod('voice')
      onChange(value.trim() ? `${value.trim()} ${text}` : text)
    },
    onError: onVoiceError,
  })

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return

    const processed: ChatAttachment[] = []
    for (const file of Array.from(fileList)) {
      const isImage = file.type.startsWith('image/')
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      let previewUrl: string | undefined
      let extractedText: string | undefined

      if (isImage) {
        previewUrl = URL.createObjectURL(file)
      } else if (
        file.type.startsWith('text/') ||
        /\.(txt|md|csv|json)$/i.test(file.name)
      ) {
        try {
          extractedText = (await file.text()).slice(0, 6000)
        } catch {
          extractedText = undefined
        }
      }

      processed.push({
        id,
        name: file.name,
        kind: isImage ? 'image' : 'document',
        sizeLabel: formatFileSize(file.size),
        previewUrl,
        extractedText,
      })
    }

    onAddAttachments(processed)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const canSend =
    !isSubmitting && (value.trim().length > 0 || attachments.length > 0)

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (canSend) {
        onSubmit(inputMethod)
      }
    }
  }

  return (
    <div className="br-glow-card rounded-2xl p-3 sm:p-4">
      {attachments.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] px-2.5 py-1.5 text-xs"
            >
              {att.kind === 'image' && att.previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={att.previewUrl}
                  alt={att.name}
                  className="h-6 w-6 rounded object-cover"
                />
              ) : att.kind === 'image' ? (
                <ImageIcon className="h-4 w-4 text-[var(--brand)]" />
              ) : (
                <FileText className="h-4 w-4 text-[var(--brand)]" />
              )}
              <div className="max-w-[160px] truncate font-medium text-[var(--text-primary)]">
                {att.name}
              </div>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                {att.sizeLabel}
              </span>
              <button
                type="button"
                onClick={() => onRemoveAttachment(att.id)}
                aria-label={`Remove ${att.name}`}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <textarea
        dir="auto"
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={isSubmitting}
        placeholder={placeholder}
        aria-label="Client request chat input"
        className="w-full resize-none bg-transparent px-1 py-1 text-[14px] leading-[1.6] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
      />

      {isRecording && (
        <p aria-live="polite" className="mt-1 px-1 text-xs text-[var(--brand)]">
          {interimText ? `Listening: "${interimText}"` : `Recording voice (${elapsedSec}s / ${maxDurationSec}s)…`}
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".txt,.md,.pdf,.doc,.docx,.csv,image/*"
            onChange={(e) => void handleFilesSelected(e.target.files)}
            className="hidden"
          />

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => fileInputRef.current?.click()}
            title="Add documents or images"
            aria-label="Add documents or images"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-primary)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={isSubmitting || isTranscribingFallback}
            onClick={() => {
              if (isRecording) stopRecording()
              else void startRecording()
            }}
            title="Voice input (Tamil, English, Hindi)"
            aria-label="Voice input"
            className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-all disabled:opacity-50 ${
              isRecording
                ? 'border-red-400 bg-[#FEE2E2] text-[#991B1B] ring-2 ring-red-400/40 dark:bg-red-500/20 dark:text-red-200'
                : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--brand)]'
            }`}
          >
            {isTranscribingFallback ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isRecording ? (
              <>
                <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                <Square className="h-3 w-3 fill-current" />
                <span>{elapsedSec}s</span>
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5 text-[var(--brand)]" />
                <span className="hidden sm:inline">Mic</span>
              </>
            )}
          </button>

          <label className="sr-only" htmlFor="composer-speech-lang">
            Speech-to-text language
          </label>
          <select
            id="composer-speech-lang"
            value={speechLanguage}
            onChange={(e) => onSpeechLanguageChange(e.target.value as 'en' | 'ta' | 'hi')}
            title="Speech-to-text language (Tamil, English, Hindi)"
            className="h-9 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-secondary)]"
          >
            {SPEECH_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                Mic: {lang.label}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="composer-output-lang">
            Form output language
          </label>
          <select
            id="composer-output-lang"
            value={outputLanguage}
            onChange={(e) => onOutputLanguageChange(e.target.value)}
            title="Brief & form output language"
            className="h-9 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-secondary)]"
          >
            {OUTPUT_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                Form: {lang.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden font-mono text-[11px] text-[var(--text-muted)] sm:inline">
            Enter to send
          </span>
          <button
            type="button"
            disabled={!canSend}
            onClick={() => onSubmit(inputMethod)}
            aria-label="Send message and generate brief"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--brand)] text-white transition-all hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-gradient-to-r dark:from-[#00D9FF] dark:to-[#386BFF] dark:text-[#060919]"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUp className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
