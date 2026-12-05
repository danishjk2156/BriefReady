'use client'

import React, { use, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Bot, FileText, Image as ImageIcon, User } from 'lucide-react'
import { AppHeader } from '@/components/ui/AppHeader'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { ChatComposer, type ChatAttachment } from '@/components/workspace/ChatComposer'
import { ClarityLinkModal } from '@/components/workspace/ClarityLinkModal'
import { LiveBriefDocumentPane } from '@/components/workspace/LiveBriefDocumentPane'
import { useBriefSync } from '@/hooks/useBriefSync'
import { useQuoteHighlight } from '@/hooks/useQuoteHighlight'
import { ApiClientError, apiClient } from '@/lib/apiClient'
import {
  copyTextToClipboard,
  formatBriefAsMarkdown,
  formatQuestionsForClient,
} from '@/lib/clipboard'
import { sliceByVerifiedOffset } from '@/lib/readiness'
import { AuditInputSchema } from '@/types/brief'

export default function BriefWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: briefId } = use(params)
  const router = useRouter()
  const { showToast } = useToast()

  const { data: brief, error, isLoading, isPolling, mutate } = useBriefSync(briefId)
  const { activeOffset, activeTier, onHoverStart, onHoverEnd } = useQuoteHighlight()

  const [mobilePane, setMobilePane] = useState<'chat' | 'document'>('document')
  const [clarityModalOpen, setClarityModalOpen] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [isGeneratingLink, setIsGeneratingLink] = useState(false)
  const [isLocking, setIsLocking] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  // Follow-up chat state to generate a new brief from inside /brief/[id]
  const [chatInput, setChatInput] = useState('')
  const [attachments, setAttachments] = useState<ChatAttachment[]>([])
  const [speechLanguage, setSpeechLanguage] = useState<'en' | 'ta' | 'hi'>('en')
  const [outputLanguage, setOutputLanguage] = useState('en')
  const [isCreatingNew, setIsCreatingNew] = useState(false)

  useEffect(() => {
    if (brief?.id && typeof window !== 'undefined') {
      window.sessionStorage.setItem('briefready_last_brief_id', brief.id)
      setOutputLanguage(brief.outputLanguage || 'en')
    }
  }, [brief?.id, brief?.outputLanguage])

  const handleEditSave = async (itemId: string, newValue: string) => {
    if (!brief) return
    const previous = brief
    const nowIso = new Date().toISOString()

    await mutate(
      {
        ...brief,
        items: brief.items.map((it) =>
          it.id === itemId
            ? {
                ...it,
                value: newValue,
                provenance: { source: 'Manual Edit', timestamp: nowIso },
              }
            : it
        ),
      },
      false
    )

    try {
      const updated = await apiClient.patchBrief(brief.id, {
        items: [{ id: itemId, value: newValue }],
      })
      await mutate(updated, false)
      showToast('Saved manual edit with provenance tag.', 'success')
    } catch (err) {
      await mutate(previous, false)
      showToast(err instanceof Error ? err.message : 'Failed to save edit.', 'error')
    }
  }

  const handleToggleChecklist = async (checklistId: string) => {
    if (!brief) return
    const previous = brief
    const nextChecklist = brief.checklist.map((c) =>
      c.id === checklistId ? { ...c, completed: !c.completed } : c
    )

    await mutate({ ...brief, checklist: nextChecklist }, false)
    try {
      const updated = await apiClient.patchBrief(brief.id, { checklist: nextChecklist })
      await mutate(updated, false)
    } catch (err) {
      await mutate(previous, false)
      showToast(err instanceof Error ? err.message : 'Failed to update checklist.', 'error')
    }
  }

  const handleAddChecklist = async (text: string) => {
    if (!brief) return
    const previous = brief
    const nextChecklist = [
      ...brief.checklist,
      {
        id: `chk_${Date.now()}`,
        text,
        isConfirmed: true,
        completed: false,
      },
    ]

    await mutate({ ...brief, checklist: nextChecklist }, false)
    try {
      const updated = await apiClient.patchBrief(brief.id, { checklist: nextChecklist })
      await mutate(updated, false)
      showToast('Deliverable added to checklist.', 'success')
    } catch (err) {
      await mutate(previous, false)
      showToast(err instanceof Error ? err.message : 'Failed to add deliverable.', 'error')
    }
  }

  const handleEditQuestion = async (questionId: string, text: string) => {
    if (!brief) return
    const previous = brief
    const nextQuestions = brief.questions.map((q) =>
      q.id === questionId ? { ...q, question: text } : q
    )

    await mutate({ ...brief, questions: nextQuestions }, false)
    try {
      const updated = await apiClient.patchBrief(brief.id, {
        questions: [{ id: questionId, question: text }],
      })
      await mutate(updated, false)
      showToast('Question updated.', 'success')
    } catch (err) {
      await mutate(previous, false)
      showToast(err instanceof Error ? err.message : 'Failed to update question.', 'error')
    }
  }

  const handleMoveQuestion = async (questionId: string, direction: 'up' | 'down') => {
    if (!brief) return
    const idx = brief.questions.findIndex((q) => q.id === questionId)
    if (idx === -1) return
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1
    if (targetIdx < 0 || targetIdx >= brief.questions.length) return

    const next = [...brief.questions]
    const [moved] = next.splice(idx, 1)
    next.splice(targetIdx, 0, moved)

    await mutate({ ...brief, questions: next }, false)
  }

  const handleGenerateClarityLink = async () => {
    if (!brief) return
    setIsGeneratingLink(true)
    try {
      const created = await apiClient.createClarityLink(brief.id)
      await mutate({ ...brief, activeClarityLink: created }, false)
      showToast('Clarity Link generated (7-day expiry).', 'success')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate Clarity Link.', 'error')
    } finally {
      setIsGeneratingLink(false)
    }
  }

  const handleLockBaseline = async () => {
    if (!brief) return
    setIsLocking(true)
    try {
      const lockedBrief = await apiClient.lockBaseline(brief.id)
      await mutate(lockedBrief, false)
      showToast('Baseline Snapshot locked.', 'success')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to lock baseline.', 'error')
    } finally {
      setIsLocking(false)
    }
  }

  const handleDeleteBrief = async () => {
    if (!brief) return
    setIsDeleting(true)
    try {
      await apiClient.deleteBrief(brief.id)
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('briefready_last_brief_id')
      }
      showToast('Brief deleted and active Clarity Links revoked.', 'success')
      router.push('/workspace')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete brief.', 'error')
      setIsDeleting(false)
    }
  }

  const handleNewChatSubmit = async (inputMethod: 'paste' | 'voice') => {
    const docAppendix = attachments
      .filter((a) => a.extractedText)
      .map((a) => `\n\n[Attached document: ${a.name}]\n${a.extractedText}`)
      .join('')
    const combined = `${chatInput.trim()}${docAppendix}`.trim()

    const parsed = AuditInputSchema.safeParse({
      rawMessage: combined,
      sourceLanguage: speechLanguage === 'en' ? 'auto' : speechLanguage,
      outputLanguage,
      inputMethod,
    })

    if (!parsed.success) {
      showToast(
        parsed.error.issues[0]?.message ?? 'Please enter at least 10 characters.',
        'warning'
      )
      return
    }

    setIsCreatingNew(true)
    try {
      const newBrief = await apiClient.auditBrief(parsed.data)
      setChatInput('')
      setAttachments([])
      showToast('New project brief generated.', 'success')
      router.push(`/brief/${encodeURIComponent(newBrief.id)}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate brief.', 'error')
    } finally {
      setIsCreatingNew(false)
    }
  }

  const segments = brief ? sliceByVerifiedOffset(brief.rawMessage, activeOffset) : null
  const highlightClass =
    activeTier === 'UNCLEAR'
      ? 'rounded bg-[var(--tier-unclear-bg)] px-0.5 text-[var(--tier-unclear-text)] underline decoration-amber-400/70'
      : 'rounded bg-[var(--tier-confirmed-bg)] px-0.5 text-[var(--tier-confirmed-text)] underline decoration-emerald-400/70'

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-app)] text-[var(--text-primary)]">
      <AppHeader
        rightSlot={
          <Link
            href="/workspace"
            className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand)]"
          >
            New Chat
          </Link>
        }
      />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-5 sm:px-6">
        {isLoading ? (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="h-96 animate-pulse rounded-[12px] bg-[var(--bg-subtle)] lg:col-span-5" />
            <div className="h-96 animate-pulse rounded-[12px] bg-[var(--bg-subtle)] lg:col-span-7" />
          </div>
        ) : error ? (
          <div className="br-surface-card mx-auto my-8 max-w-lg p-8 text-center">
            <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
            <h1 className="mt-3 text-xl font-bold">
              {error instanceof ApiClientError && error.status === 404
                ? 'Brief Not Found'
                : 'Unable to Load Brief'}
            </h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              {error instanceof Error
                ? error.message
                : 'Backend endpoint GET /api/briefs/:id is unavailable.'}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Link href="/workspace">
                <Button>Start New Chat</Button>
              </Link>
              <Button variant="secondary" onClick={() => void mutate()}>
                Retry
              </Button>
            </div>
          </div>
        ) : !brief ? null : (
          <>
            <div className="mb-4 flex rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-1 lg:hidden">
              <button
                type="button"
                onClick={() => setMobilePane('chat')}
                className={`flex-1 rounded-[6px] px-3 py-1.5 text-xs font-semibold ${
                  mobilePane === 'chat'
                    ? 'bg-[var(--brand)] text-white dark:text-[#060919]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Chat & Source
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
                Brief Document
              </button>
            </div>

            <div className="grid flex-1 gap-6 lg:grid-cols-12">
              {/* Left Chat Thread with Pinned Verbatim Source Message + Bottom Composer */}
              <section
                aria-label="Conversation and Original Request"
                className={`flex flex-col justify-between lg:col-span-5 ${
                  mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
                }`}
              >
                <div className="space-y-4 pb-4">
                  {/* User Message Bubble (with live quote highlight) */}
                  <div className="flex justify-end gap-3">
                    <div className="max-w-[92%] rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-4">
                      <p className="mb-1.5 font-mono text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                        Original Request ({brief.detectedLanguage}) — hover right cards to highlight
                      </p>
                      <div
                        dir="auto"
                        className="whitespace-pre-wrap text-[14px] leading-[1.6] text-[var(--text-primary)]"
                      >
                        {segments ? (
                          <>
                            <span>{segments.before}</span>
                            <mark className={highlightClass}>{segments.highlighted}</mark>
                            <span>{segments.after}</span>
                          </>
                        ) : (
                          brief.rawMessage
                        )}
                      </div>
                    </div>
                    <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                      <User className="h-4 w-4" />
                    </span>
                  </div>

                  {/* Assistant Summary Bubble */}
                  <div className="flex justify-start gap-3">
                    <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--brand-soft)] text-[var(--brand)]">
                      <Bot className="h-4 w-4" />
                    </span>
                    <div className="max-w-[90%] rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4 text-sm text-[var(--text-primary)]">
                      <p className="font-semibold">
                        Generated live brief: <span className="text-[var(--brand)]">{brief.title}</span>
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        Audited {brief.items.length} scope items across 5 categories with{' '}
                        {brief.questions.length} prioritized client questions. Edit cards directly on
                        the right or send a Clarity Link.
                      </p>
                      {attachments.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {attachments.map((att) => (
                            <span
                              key={att.id}
                              className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg-app)] px-2 py-0.5 font-mono text-[10px]"
                            >
                              {att.kind === 'image' ? (
                                <ImageIcon className="h-3 w-3" />
                              ) : (
                                <FileText className="h-3 w-3" />
                              )}
                              {att.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="sticky bottom-3 pt-2">
                  <ChatComposer
                    value={chatInput}
                    onChange={setChatInput}
                    attachments={attachments}
                    onAddAttachments={(files) => setAttachments((prev) => [...prev, ...files])}
                    onRemoveAttachment={(id) =>
                      setAttachments((prev) => prev.filter((item) => item.id !== id))
                    }
                    speechLanguage={speechLanguage}
                    onSpeechLanguageChange={setSpeechLanguage}
                    outputLanguage={outputLanguage}
                    onOutputLanguageChange={setOutputLanguage}
                    isSubmitting={isCreatingNew}
                    placeholder="Start a new brief from another client message…"
                    onSubmit={(method) => void handleNewChatSubmit(method)}
                    onVoiceError={(msg) => showToast(msg, 'warning')}
                  />
                </div>
              </section>

              {/* Right Live Project Brief Document */}
              <div className={`lg:col-span-7 ${mobilePane === 'document' ? 'block' : 'hidden lg:block'}`}>
                <LiveBriefDocumentPane
                  brief={brief}
                  isGenerating={isCreatingNew}
                  isPolling={isPolling}
                  onHoverStart={onHoverStart}
                  onHoverEnd={onHoverEnd}
                  onEditSave={handleEditSave}
                  onToggleChecklist={handleToggleChecklist}
                  onAddChecklist={handleAddChecklist}
                  onCopyBriefMarkdown={async () => {
                    const ok = await copyTextToClipboard(formatBriefAsMarkdown(brief))
                    if (ok) showToast('Fact-only brief copied as Markdown.', 'success')
                  }}
                  onEditQuestion={handleEditQuestion}
                  onMoveQuestion={handleMoveQuestion}
                  onCopyAllQuestions={async () => {
                    const ok = await copyTextToClipboard(formatQuestionsForClient(brief.questions))
                    if (ok) showToast('Prioritized client questions copied.', 'success')
                  }}
                  onOpenClarityModal={() => setClarityModalOpen(true)}
                  onLockBaseline={handleLockBaseline}
                  isLocking={isLocking}
                  onOpenDeleteModal={() => setDeleteModalOpen(true)}
                />
              </div>
            </div>
          </>
        )}
      </main>

      <ClarityLinkModal
        isOpen={clarityModalOpen}
        onClose={() => setClarityModalOpen(false)}
        clarityLink={brief?.activeClarityLink}
        isGenerating={isGeneratingLink}
        onGenerate={handleGenerateClarityLink}
        onCopied={() => showToast('Clarity Link copied to clipboard.', 'success')}
      />

      <Modal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Delete Project Brief?"
        description="This permanently deletes the brief and revokes any active Clarity Links."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" isLoading={isDeleting} onClick={() => void handleDeleteBrief()}>
              Delete Permanently
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)]">
          Are you sure you want to delete <strong>{brief?.title}</strong>?
        </p>
      </Modal>
    </div>
  )
}
