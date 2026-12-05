'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eraser,
  FileSearch,
  Link2,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { AppHeader } from '@/components/ui/AppHeader'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useToast } from '@/components/ui/Toast'
import { LanguageSelector } from '@/components/intake/LanguageSelector'
import { SamplePromptChips } from '@/components/intake/SamplePromptChips'
import { VoiceInputButton } from '@/components/intake/VoiceInputButton'
import { ApiClientError, apiClient, isApiConfigured } from '@/lib/apiClient'
import { getSpeechLocale } from '@/lib/i18n'
import { AuditInputSchema } from '@/types/brief'

export default function IntakePage() {
  const router = useRouter()
  const { showToast } = useToast()

  const [rawMessage, setRawMessage] = useState('')
  const [sourceLanguage, setSourceLanguage] = useState('auto')
  const [outputLanguage, setOutputLanguage] = useState('en')
  const [inputMethod, setInputMethod] = useState<'paste' | 'voice'>('paste')
  const [isAuditing, setIsAuditing] = useState(false)
  const [auditStepLabel, setAuditStepLabel] = useState('Extracting facts…')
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
      showToast('Zero-Fabrication Audit completed.', 'success')
      router.push(`/brief/${encodeURIComponent(brief.id)}`)
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 400) {
          setInlineError(err.message)
        } else if (err.status === 429) {
          showToast(err.message, 'warning', err.retryAfterSeconds ?? 15)
        } else if (err.status === 502 || err.status === 504) {
          setTimeoutError(err.message)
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
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <AppHeader
        rightSlot={
          <span className="hidden rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1 font-mono text-xs text-[var(--text-secondary)] sm:inline-flex">
            Zero-Fabrication Firewall
          </span>
        }
      />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        {!isApiConfigured() && (
          <div className="mb-6 flex items-start gap-3 rounded-[12px] border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] px-4 py-3 text-xs text-[var(--tier-unclear-text)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong>Backend API not configured:</strong> Set{' '}
              <code className="font-mono font-semibold">NEXT_PUBLIC_API_BASE_URL</code> in{' '}
              <code className="font-mono font-semibold">frontend/.env.local</code> once your backend
              routes (<code className="font-mono">POST /api/briefs/audit</code>) are live.
            </div>
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left Hero & Value Summary */}
          <div className="space-y-6 lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--brand-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Evidence-First Project Scoping
            </div>

            <h1 className="text-[28px] font-bold leading-[1.2] tracking-tight text-[var(--text-primary)] sm:text-[32px]">
              Turn vague client messages into verifiable project briefs.
            </h1>

            <p className="text-[15px] leading-[1.6] text-[var(--text-secondary)]">
              BriefReady enforces a strict Zero-Fabrication Scoping Firewall: confirmed facts link
              to exact client quotations, vague words are flagged, missing specs are marked{' '}
              <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs">
                To be confirmed
              </code>
              , and clients confirm gaps in ~60 seconds via a no-login Clarity Link.
            </p>

            <div className="space-y-3 pt-2">
              {[
                {
                  icon: FileSearch,
                  title: '5-Category, 3-Tier Audit',
                  desc: 'Deliverables, Features, Constraints, Dates, and Responsibilities audited into Confirmed, Unclear, or Missing.',
                },
                {
                  icon: Link2,
                  title: '60-Second Clarity Link (/c/:token)',
                  desc: 'Zero-login mobile micro-form scoped strictly to open questions with live workspace polling.',
                },
                {
                  icon: Lock,
                  title: 'Baseline Lock & Scope Creep Guard',
                  desc: 'Lock an immutable baseline snapshot and diff new client asks with dual-quote proof.',
                },
              ].map(({ icon: Icon, title, desc }) => (
                <div key={title} className="br-surface-card flex items-start gap-3 p-4">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--brand-soft)] text-[var(--brand)]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">{title}</h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Intake Form */}
          <div className="lg:col-span-7">
            <Card
              title="Paste or Dictate Client Request"
              badge={
                <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--text-muted)]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--brand)]" />
                  10–10,000 chars
                </span>
              }
            >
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
                  onSourceChange={setSourceLanguage}
                  onOutputChange={setOutputLanguage}
                />

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="client-raw-message"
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
                    id="client-raw-message"
                    dir="auto"
                    rows={9}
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
                      languageCode={getSpeechLocale(sourceLanguage)}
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
                  {isAuditing ? 'Running Zero-Fabrication Audit…' : 'Run Audit & Generate Brief'}
                </Button>
              </form>
            </Card>
          </div>
        </div>
      </main>
    </div>
  )
}
