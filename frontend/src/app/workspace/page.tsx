'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  FileText,
  Image as ImageIcon,
  ShieldCheck,
  User,
} from 'lucide-react'
import { SamplePromptChips } from '@/components/intake/SamplePromptChips'
import { AppHeader } from '@/components/ui/AppHeader'
import { useToast } from '@/components/ui/Toast'
import { ChatComposer, type ChatAttachment } from '@/components/workspace/ChatComposer'
import { LiveBriefDocumentPane } from '@/components/workspace/LiveBriefDocumentPane'
import { ApiClientError, apiClient, isApiConfigured } from '@/lib/apiClient'
import { AuditInputSchema, type BriefDetail } from '@/types/brief'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  attachments?: ChatAttachment[]
  isError?: boolean
}

export default function ChatWorkspacePage() {
  const router = useRouter()
  const { showToast } = useToast()

  const [lastBriefId, setLastBriefId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputText, setInputText] = useState('')
  const [attachments, setAttachments] = useState<ChatAttachment[]>([])
  const [speechLanguage, setSpeechLanguage] = useState<'en' | 'ta' | 'hi'>('en')
  const [outputLanguage, setOutputLanguage] = useState('en')
  const [isGenerating, setIsGenerating] = useState(false)
  const [generationStep, setGenerationStep] = useState('Extracting facts across 5 categories…')
  const [generationError, setGenerationError] = useState<string | null>(null)
  const [lastPayload, setLastPayload] = useState<{
    rawMessage: string
    sourceLanguage: string
    outputLanguage: string
    inputMethod: 'paste' | 'voice'
  } | null>(null)
  const [generatedBrief, setGeneratedBrief] = useState<BriefDetail | null>(null)
  const [mobilePane, setMobilePane] = useState<'chat' | 'document'>('chat')

  useEffect(() => {
    const saved = window.sessionStorage.getItem('briefready_last_brief_id')
    if (saved) setLastBriefId(saved)
  }, [])

  const submitMessage = async (inputMethod: 'paste' | 'voice', overrideText?: string) => {
    const textBody = (overrideText ?? inputText).trim()
    const docTextAppendix = attachments
      .filter((a) => a.extractedText)
      .map((a) => `\n\n[Attached document: ${a.name}]\n${a.extractedText}`)
      .join('')
    const nonTextAttachments = attachments
      .filter((a) => !a.extractedText)
      .map((a) => a.name)

    const combinedMessage = `${textBody}${docTextAppendix}`.trim()

    const parsed = AuditInputSchema.safeParse({
      rawMessage: combinedMessage,
      sourceLanguage: speechLanguage === 'en' ? 'auto' : speechLanguage,
      outputLanguage,
      inputMethod,
    })

    if (!parsed.success) {
      showToast(
        parsed.error.issues[0]?.message ??
          'Please enter at least 10 characters of client requirements.',
        'warning'
      )
      return
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text:
        nonTextAttachments.length > 0 && !textBody
          ? `Attached: ${nonTextAttachments.join(', ')}`
          : textBody || combinedMessage,
      attachments: [...attachments],
    }

    setMessages((prev) => [...prev, userMsg])
    setInputText('')
    setAttachments([])
    setLastPayload(parsed.data)
    setGenerationError(null)
    setIsGenerating(true)
    setMobilePane('document')
    setGenerationStep('Extracting facts across 5 categories…')

    const stepTimer = window.setTimeout(() => {
      setGenerationStep('Verifying verbatim quotes & structuring deliverables…')
    }, 1100)

    try {
      const brief = await apiClient.auditBrief(parsed.data)
      setGeneratedBrief(brief)
      window.sessionStorage.setItem('briefready_last_brief_id', brief.id)
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: `Brief "${brief.title}" created with ${brief.items.length} audited items and ${brief.questions.length} client questions.`,
        },
      ])
      showToast('Project brief generated live.', 'success')
      router.push(`/brief/${encodeURIComponent(brief.id)}`)
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to generate brief from backend (/api/briefs/audit).'

      if (err instanceof ApiClientError && err.status === 429) {
        showToast(message, 'warning', err.retryAfterSeconds ?? 15)
      }

      setGenerationError(message)
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-err-${Date.now()}`,
          role: 'assistant',
          text: message,
          isError: true,
        },
      ])
    } finally {
      window.clearTimeout(stepTimer)
      setIsGenerating(false)
    }
  }

  const retryLastGeneration = async () => {
    if (!lastPayload) return
    setGenerationError(null)
    setIsGenerating(true)
    setGenerationStep('Retrying Zero-Fabrication Audit…')
    try {
      const brief = await apiClient.auditBrief(lastPayload)
      setGeneratedBrief(brief)
      window.sessionStorage.setItem('briefready_last_brief_id', brief.id)
      router.push(`/brief/${encodeURIComponent(brief.id)}`)
    } catch (err) {
      setGenerationError(
        err instanceof Error ? err.message : 'Unable to reach /api/briefs/audit.'
      )
    } finally {
      setIsGenerating(false)
    }
  }

  const hasConversation = messages.length > 0 || isGenerating || Boolean(generationError)

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-app)] text-[var(--text-primary)]">
      <AppHeader
        rightSlot={
          <div className="flex items-center gap-2">
            {lastBriefId && (
              <Link
                href={`/brief/${encodeURIComponent(lastBriefId)}`}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand)]"
              >
                <span className="hidden sm:inline">Resume Brief</span>
                <ArrowRight className="h-3.5 w-3.5 text-[var(--brand)]" />
              </Link>
            )}
            <Link
              href="/"
              className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand)]"
            >
              Landing
            </Link>
          </div>
        }
      />

      {!isApiConfigured() && (
        <div className="mx-auto w-full max-w-7xl px-4 pt-3 sm:px-6">
          <div className="flex items-start gap-2.5 rounded-[10px] border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] px-3.5 py-2 text-xs text-[var(--tier-unclear-text)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>Backend API not connected:</strong> Set{' '}
              <code className="font-mono font-semibold">NEXT_PUBLIC_API_BASE_URL</code> in{' '}
              <code className="font-mono font-semibold">frontend/.env.local</code> once backend
              routes are running.
            </span>
          </div>
        </div>
      )}

      {!hasConversation ? (
        /* ChatGPT / Claude Centered Welcome + Bottom-Center Composer */
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-between px-4 py-8 sm:px-6 sm:py-12">
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--brand-soft)] text-[var(--brand)] dark:shadow-[0_0_24px_-6px_rgba(0,217,255,0.5)]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
              Let’s start working.
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-[var(--text-secondary)]">
              Paste a client request, dictate in Tamil, English, or Hindi, or attach project
              documents and images. Press <strong>Enter</strong> to generate your live brief on the
              right.
            </p>

            <div className="mt-7 w-full max-w-2xl text-left">
              <SamplePromptChips
                onSelect={(sample) => {
                  setInputText(sample.text)
                  if (sample.language === 'ta' || sample.language === 'hi' || sample.language === 'en') {
                    setSpeechLanguage(sample.language)
                  }
                }}
              />
            </div>
          </div>

          <div className="mt-8 w-full">
            <ChatComposer
              value={inputText}
              onChange={setInputText}
              attachments={attachments}
              onAddAttachments={(files) => setAttachments((prev) => [...prev, ...files])}
              onRemoveAttachment={(id) =>
                setAttachments((prev) => prev.filter((item) => item.id !== id))
              }
              speechLanguage={speechLanguage}
              onSpeechLanguageChange={setSpeechLanguage}
              outputLanguage={outputLanguage}
              onOutputLanguageChange={setOutputLanguage}
              isSubmitting={isGenerating}
              onSubmit={(method) => void submitMessage(method)}
              onVoiceError={(msg) => showToast(msg, 'warning')}
            />
          </div>
        </main>
      ) : (
        /* Split-Pane ChatGPT/Claude Conversation (Left) + Live Brief Document (Right) */
        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-4 sm:px-6">
          <div className="mb-3 flex rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-1 lg:hidden">
            <button
              type="button"
              onClick={() => setMobilePane('chat')}
              className={`flex-1 rounded-[6px] px-3 py-1.5 text-xs font-semibold ${
                mobilePane === 'chat'
                  ? 'bg-[var(--brand)] text-white dark:text-[#060919]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Chat
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('document')}
              className={`flex-1 rounded-[6px] px-3 py-1.5 text-xs font-semibold ${
                mobilePane === 'document'
                  ? 'bg-[var(--brand)] text-white dark:text-[#060919]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Live Brief Document
            </button>
          </div>

          <div className="grid flex-1 gap-6 lg:grid-cols-12">
            {/* Left Chat Thread + Bottom Composer */}
            <section
              aria-label="BriefReady Chat"
              className={`flex flex-col justify-between lg:col-span-5 ${
                mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <div className="flex-1 space-y-4 overflow-y-auto pb-4">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.role === 'assistant' && (
                      <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--brand-soft)] text-[var(--brand)]">
                        <Bot className="h-4 w-4" />
                      </span>
                    )}

                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                          : msg.isError
                            ? 'border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] text-[var(--tier-unclear-text)]'
                            : 'border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                      }`}
                    >
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {msg.attachments.map((att) => (
                            <span
                              key={att.id}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-app)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]"
                            >
                              {att.kind === 'image' ? (
                                <ImageIcon className="h-3 w-3 text-[var(--brand)]" />
                              ) : (
                                <FileText className="h-3 w-3 text-[var(--brand)]" />
                              )}
                              {att.name}
                            </span>
                          ))}
                        </div>
                      )}
                      <p dir="auto" className="whitespace-pre-wrap">
                        {msg.text}
                      </p>
                    </div>

                    {msg.role === 'user' && (
                      <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                        <User className="h-4 w-4" />
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div className="sticky bottom-3 pt-2">
                <ChatComposer
                  value={inputText}
                  onChange={setInputText}
                  attachments={attachments}
                  onAddAttachments={(files) => setAttachments((prev) => [...prev, ...files])}
                  onRemoveAttachment={(id) =>
                    setAttachments((prev) => prev.filter((item) => item.id !== id))
                  }
                  speechLanguage={speechLanguage}
                  onSpeechLanguageChange={setSpeechLanguage}
                  outputLanguage={outputLanguage}
                  onOutputLanguageChange={setOutputLanguage}
                  isSubmitting={isGenerating}
                  placeholder="Send another client request or follow-up…"
                  onSubmit={(method) => void submitMessage(method)}
                  onVoiceError={(msg) => showToast(msg, 'warning')}
                />
              </div>
            </section>

            {/* Right Live Brief Document */}
            <div className={`lg:col-span-7 ${mobilePane === 'document' ? 'block' : 'hidden lg:block'}`}>
              <LiveBriefDocumentPane
                brief={generatedBrief}
                isGenerating={isGenerating}
                generationStep={generationStep}
                generationError={generationError}
                onRetryGeneration={() => void retryLastGeneration()}
                onHoverStart={() => {}}
                onHoverEnd={() => {}}
                onEditSave={async () => {}}
                onToggleChecklist={async () => {}}
                onAddChecklist={async () => {}}
                onCopyBriefMarkdown={async () => {}}
                onEditQuestion={async () => {}}
                onMoveQuestion={async () => {}}
                onCopyAllQuestions={async () => {}}
                onOpenClarityModal={() => {}}
                onLockBaseline={async () => {}}
                isLocking={false}
                onOpenDeleteModal={() => {}}
              />
            </div>
          </div>
        </main>
      )}
    </div>
  )
}
