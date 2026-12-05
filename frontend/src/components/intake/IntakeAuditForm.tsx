'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, CheckCircle2, Eraser, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { LanguageSelector } from '@/components/intake/LanguageSelector'
import { SamplePromptChips } from '@/components/intake/SamplePromptChips'
import { VoiceInputButton } from '@/components/intake/VoiceInputButton'
import { ApiClientError, apiClient } from '@/lib/apiClient'
import { getSpeechLocale } from '@/lib/i18n'
import { AuditInputSchema } from '@/types/brief'

interface IntakeAuditFormProps {
  id?: string
}

export function IntakeAuditForm({ id = 'intake' }: IntakeAuditFormProps) {
  const router = useRouter()
  const { showToast } = useToast()

  const [rawMessage, setRawMessage] = useState('')
  const [sourceLanguage, setSourceLanguage] = useState('auto')
  const [outputLanguage, setOutputLanguage] = useState('en')
  const [speechLanguage, setSpeechLanguage] = useState<'en' | 'ta' | 'hi'>('en')
  const [inputMethod, setInputMethod] = useState<'paste' | 'voice'>('paste')
  const [isAuditing, setIsAuditing] = useState(false)
  const [auditStepLabel, setAuditStepLabel] = useState('Extracting facts across 5 categories…')
  const [inlineError, setInlineError] = useState<string | null>(null)
  const [timeoutError, setTimeoutError] = useState<string | null>(null)

  const handleVoiceTranscript = (text: string, isFinal: boolean) => {
    if (!isFinal) return
    setInputMethod('voice')
    setInlineError(null)
    setRawMessage((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))
  }

  const runAudit = async () => {
    const parsed = AuditInputSchema.safeParse({
      rawMessage,
      sourceLanguage,
      outputLanguage,
      inputMethod,
    })

    if (!parsed.success) {
      setInlineError(parsed.error.issues[0]?.message ?? 'Invalid client message.')
      return
    }

    setInlineError(null)
    setTimeoutError(null)
    setIsAuditing(true)
    setAuditStepLabel('Extracting facts across 5 categories…')

    const stepTimer = window.setTimeout(() => {
      setAuditStepLabel('Verifying verbatim quotes against source wording…')
    }, 1100)

    try {
      const brief = await apiClient.auditBrief(parsed.data)
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem('briefready_last_brief_id', brief.id)
      }
      showToast('Zero-Fabrication Audit completed.', 'success')
      router.push(`/brief/${encodeURIComponent(brief.id)}`)
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 400) {
          setInlineError(err.message)
        } else if (err.status === 429) {
          showToast(err.message, 'warning', err.retryAfterSeconds ?? 15)
        } else {
          setTimeoutError(err.message)
        }
      } else {
        setTimeoutError('Unexpected error while running the audit.')
      }
    } finally {
      window.clearTimeout(stepTimer)
      setIsAuditing(false)
    }
  }

  return (
    <section id={id} className="br-glow-card p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
          Paste or Dictate Client Request
        </h2>
        <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--text-muted)]">
          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--brand)]" />
          10–10,000 chars
        </span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void runAudit()
        }}
        className="space-y-4"
      >
        <LanguageSelector
          sourceLanguage={sourceLanguage}
          outputLanguage={outputLanguage}
          speechLanguage={speechLanguage}
          onSourceChange={setSourceLanguage}
          onOutputChange={setOutputLanguage}
          onSpeechLanguageChange={setSpeechLanguage}
        />

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor={`${id}-raw-message`}
              className="text-xs font-medium text-[var(--text-secondary)]"
            >
              Raw Client Message (verbatim wording preserved)
            </label>
            {rawMessage && (
              <button
                type="button"
                onClick={() => {
                  setRawMessage('')
                  setInlineError(null)
                  setInputMethod('paste')
                }}
                className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </div>

          <textarea
            id={`${id}-raw-message`}
            dir="auto"
            rows={7}
            value={rawMessage}
            onChange={(e) => {
              setRawMessage(e.target.value)
              if (inlineError) setInlineError(null)
            }}
            placeholder="Paste email, WhatsApp/Slack thread, or click Voice Dictate below…"
            className="w-full resize-y rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] p-3.5 text-[14px] leading-[1.6] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <VoiceInputButton
              languageCode={getSpeechLocale(speechLanguage)}
              disabled={isAuditing}
              onTranscript={handleVoiceTranscript}
              onError={(msg) => showToast(msg, 'warning')}
            />
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {rawMessage.trim().length} / 10,000
            </span>
          </div>
        </div>

        {inlineError && (
          <p
            role="alert"
            className="rounded-[8px] border border-[var(--tier-missing-border)] bg-[var(--tier-missing-bg)] px-3 py-2 text-xs font-medium text-[var(--tier-missing-text)]"
          >
            {inlineError}
          </p>
        )}

        {isAuditing && (
          <div
            role="status"
            aria-live="polite"
            className="space-y-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-4"
          >
            <p className="text-xs font-semibold text-[var(--brand)]">{auditStepLabel}</p>
            <div className="h-3 w-3/4 animate-pulse rounded bg-[var(--border)]" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-[var(--border)]" />
          </div>
        )}

        {timeoutError && !isAuditing && (
          <div
            role="alert"
            className="rounded-[12px] border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] p-4 text-xs text-[var(--tier-unclear-text)]"
          >
            <p className="font-semibold">Audit Unavailable / Timed Out</p>
            <p className="mt-1">{timeoutError}</p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void runAudit()}
            >
              Retry Audit
            </Button>
          </div>
        )}

        <SamplePromptChips
          disabled={isAuditing}
          onSelect={(sample) => {
            setRawMessage(sample.text)
            setSourceLanguage(sample.language)
            if (sample.language === 'ta' || sample.language === 'hi' || sample.language === 'en') {
              setSpeechLanguage(sample.language)
            }
            setInputMethod('paste')
            setInlineError(null)
            setTimeoutError(null)
          }}
        />

        <Button
          type="submit"
          size="lg"
          isLoading={isAuditing}
          className="w-full"
          leftIcon={<ArrowRight className="h-4 w-4" />}
        >
          {isAuditing ? 'Running Zero-Fabrication Audit…' : 'Analyse Requirements & Generate Brief'}
        </Button>
      </form>
    </section>
  )
}
