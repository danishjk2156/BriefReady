'use client'

import React, { use, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  History,
  LayoutDashboard,
  Link2,
  Lock,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import { AppHeader } from '@/components/ui/AppHeader'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { AuditItemCard } from '@/components/workspace/AuditItemCard'
import { BaselineReviewTab } from '@/components/workspace/BaselineReviewTab'
import { ClarityLinkModal } from '@/components/workspace/ClarityLinkModal'
import { DeliverablesChecklist } from '@/components/workspace/DeliverablesChecklist'
import { PrioritizedQuestionsList } from '@/components/workspace/PrioritizedQuestionsList'
import { ProvenanceTrailTab } from '@/components/workspace/ProvenanceTrailTab'
import { ScopeReadinessMeter } from '@/components/workspace/ScopeReadinessMeter'
import { SourceMessagePane } from '@/components/workspace/SourceMessagePane'
import { UnsettledDecisionsPanel } from '@/components/workspace/UnsettledDecisionsPanel'
import { useBriefSync } from '@/hooks/useBriefSync'
import { useQuoteHighlight } from '@/hooks/useQuoteHighlight'
import { ApiClientError, apiClient } from '@/lib/apiClient'
import {
  copyTextToClipboard,
  formatBriefAsMarkdown,
  formatQuestionsForClient,
} from '@/lib/clipboard'
import { computeReadinessStats } from '@/lib/readiness'
import type { AuditTier, ItemCategory } from '@/types/brief'

type MobileTab = 'source' | 'audit' | 'questions'
type WorkspaceSection = 'audit' | 'baseline' | 'provenance'

const CATEGORIES: Array<'ALL' | ItemCategory> = [
  'ALL',
  'DELIVERABLE',
  'FEATURE',
  'CONSTRAINT',
  'DATE',
  'RESPONSIBILITY',
]

const TIERS: Array<'ALL' | AuditTier> = ['ALL', 'CONFIRMED', 'UNCLEAR', 'MISSING']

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

  const [mobileTab, setMobileTab] = useState<MobileTab>('audit')
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('audit')
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ItemCategory>('ALL')
  const [tierFilter, setTierFilter] = useState<'ALL' | AuditTier>('ALL')
  const [clarityModalOpen, setClarityModalOpen] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [isGeneratingLink, setIsGeneratingLink] = useState(false)
  const [isLocking, setIsLocking] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    if (brief?.id && typeof window !== 'undefined') {
      window.sessionStorage.setItem('briefready_last_brief_id', brief.id)
    }
  }, [brief?.id])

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
      router.push('/')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete brief.', 'error')
      setIsDeleting(false)
    }
  }

  const readiness = brief ? computeReadinessStats(brief.items) : null
  const filteredItems =
    brief?.items.filter((item) => {
      const catOk = categoryFilter === 'ALL' || item.category === categoryFilter
      const tierOk = tierFilter === 'ALL' || item.tier === tierFilter
      return catOk && tierOk
    }) ?? []

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <AppHeader
        rightSlot={
          brief && (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Link2 className="h-3.5 w-3.5 text-[var(--brand)]" />}
                onClick={() => setClarityModalOpen(true)}
              >
                <span className="hidden sm:inline">Clarity Link</span>
              </Button>
              <Link
                href={`/brief/${encodeURIComponent(brief.id)}/guard`}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand)]"
              >
                <ShieldAlert className="h-3.5 w-3.5 text-[var(--brand)]" />
                <span className="hidden sm:inline">Scope Guard</span>
              </Link>
            </div>
          )
        }
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {isLoading ? (
          <div className="space-y-4">
            <div className="h-10 w-1/3 animate-pulse rounded-[8px] bg-[var(--bg-subtle)]" />
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="h-80 animate-pulse rounded-[12px] bg-[var(--bg-subtle)] lg:col-span-4" />
              <div className="h-80 animate-pulse rounded-[12px] bg-[var(--bg-subtle)] lg:col-span-8" />
            </div>
          </div>
        ) : error ? (
          <div className="br-surface-card mx-auto max-w-lg p-8 text-center">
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
              <Link href="/">
                <Button>Start New Audit</Button>
              </Link>
              <Button variant="secondary" onClick={() => void mutate()}>
                Retry
              </Button>
            </div>
          </div>
        ) : !brief || !readiness ? null : (
          <div className="space-y-6">
            {/* Top Workspace Bar */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-[24px] font-bold leading-[1.2] text-[var(--text-primary)] sm:text-[28px]">
                  {brief.title}
                </h1>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Output language: <span className="font-mono uppercase">{brief.outputLanguage}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  isLoading={isLocking}
                  disabled={brief.isLocked}
                  leftIcon={<Lock className="h-3.5 w-3.5" />}
                  onClick={() => void handleLockBaseline()}
                >
                  {brief.isLocked ? 'Baseline Locked' : 'Lock Baseline'}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => setDeleteModalOpen(true)}
                >
                  Delete
                </Button>
              </div>
            </div>

            {/* Mobile Sticky Tab Switcher (< 1024px) */}
            <div className="sticky top-16 z-20 flex rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-1 lg:hidden">
              {(
                [
                  ['source', 'Original Request'],
                  ['audit', 'Audit & Brief'],
                  ['questions', `Questions (${brief.questions.length})`],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setMobileTab(tabKey)}
                  className={`flex-1 rounded-[6px] px-2.5 py-2 text-xs font-semibold transition-colors ${
                    mobileTab === tabKey
                      ? 'bg-[var(--brand)] text-white dark:text-[#060919]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Split-Pane Desktop Layout (380px left source + fluid right audit) */}
            <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
              <div className={mobileTab === 'source' ? 'block' : 'hidden lg:block'}>
                <SourceMessagePane
                  rawMessage={brief.rawMessage}
                  detectedLanguage={brief.detectedLanguage}
                  activeOffset={activeOffset}
                  activeTier={activeTier}
                />
              </div>

              <div className="space-y-6">
                <div className={mobileTab === 'audit' ? 'space-y-6' : 'hidden space-y-6 lg:block'}>
                  <ScopeReadinessMeter
                    confirmedCount={readiness.confirmedCount}
                    unclearCount={readiness.unclearCount}
                    missingCount={readiness.missingCount}
                    isLocked={brief.isLocked}
                    isPolling={isPolling}
                  />

                  {/* Workspace Sub-Navigation Tabs */}
                  <div className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
                    {(
                      [
                        ['audit', 'Three-Tier Audit', LayoutDashboard],
                        ['baseline', 'Baseline Lock Review', Lock],
                        ['provenance', 'Provenance Trail', History],
                      ] as const
                    ).map(([sectionKey, label, Icon]) => (
                      <button
                        key={sectionKey}
                        type="button"
                        onClick={() => setActiveSection(sectionKey)}
                        className={`inline-flex items-center gap-1.5 rounded-[8px] border px-3.5 py-2 text-xs font-semibold transition-colors ${
                          activeSection === sectionKey
                            ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                            : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                      </button>
                    ))}
                  </div>

                  {activeSection === 'baseline' ? (
                    <BaselineReviewTab
                      brief={brief}
                      isLocking={isLocking}
                      onLockBaseline={handleLockBaseline}
                    />
                  ) : activeSection === 'provenance' ? (
                    <ProvenanceTrailTab items={brief.items} />
                  ) : (
                    <>
                      <UnsettledDecisionsPanel
                        vagueTerms={brief.vagueTerms}
                        decisions={brief.unsettledDecisions}
                      />

                      {/* Category & Tier Filters + Audit Items */}
                      <section className="space-y-4">
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex flex-wrap gap-1.5">
                            {CATEGORIES.map((cat) => (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => setCategoryFilter(cat)}
                                className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                                  categoryFilter === cat
                                    ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                                    : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                                }`}
                              >
                                {cat}
                              </button>
                            ))}
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {TIERS.map((tier) => (
                              <button
                                key={tier}
                                type="button"
                                onClick={() => setTierFilter(tier)}
                                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                  tierFilter === tier
                                    ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                                    : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                                }`}
                              >
                                {tier}
                              </button>
                            ))}
                          </div>
                        </div>

                        {filteredItems.length === 0 ? (
                          <div className="br-surface-card p-6 text-center text-sm text-[var(--text-muted)]">
                            No audit items match the selected category and tier filters.
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {filteredItems.map((item) => (
                              <AuditItemCard
                                key={item.id}
                                item={item}
                                isEditable={!brief.isLocked}
                                onHoverStart={onHoverStart}
                                onHoverEnd={onHoverEnd}
                                onEditSave={handleEditSave}
                              />
                            ))}
                          </div>
                        )}
                      </section>

                      <DeliverablesChecklist
                        items={brief.checklist}
                        disabled={brief.isLocked}
                        onToggle={(chkId) => void handleToggleChecklist(chkId)}
                        onAdd={(text) => void handleAddChecklist(text)}
                        onCopyBriefMarkdown={async () => {
                          const ok = await copyTextToClipboard(formatBriefAsMarkdown(brief))
                          if (ok) showToast('Fact-only brief copied as Markdown.', 'success')
                        }}
                      />
                    </>
                  )}
                </div>

                <div className={mobileTab === 'questions' ? 'block' : 'hidden lg:block'}>
                  <PrioritizedQuestionsList
                    questions={brief.questions}
                    disabled={brief.isLocked}
                    onEditQuestion={(qId, text) => void handleEditQuestion(qId, text)}
                    onMoveQuestion={(qId, dir) => void handleMoveQuestion(qId, dir)}
                    onCopyAll={async () => {
                      const ok = await copyTextToClipboard(formatQuestionsForClient(brief.questions))
                      if (ok) showToast('Prioritized client questions copied.', 'success')
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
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
