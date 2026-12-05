'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  FileText,
  History,
  LayoutDashboard,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { AuditItemCard } from '@/components/workspace/AuditItemCard'
import { BaselineReviewTab } from '@/components/workspace/BaselineReviewTab'
import { DeliverablesChecklist } from '@/components/workspace/DeliverablesChecklist'
import { PrioritizedQuestionsList } from '@/components/workspace/PrioritizedQuestionsList'
import { ProvenanceTrailTab } from '@/components/workspace/ProvenanceTrailTab'
import { UnsettledDecisionsPanel } from '@/components/workspace/UnsettledDecisionsPanel'
import type { AuditTier, BriefDetail, ItemCategory, VerifiedOffset } from '@/types/brief'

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

interface LiveBriefDocumentPaneProps {
  brief: BriefDetail | null
  isGenerating: boolean
  generationStep?: string
  generationError?: string | null
  onRetryGeneration?: () => void
  onHoverStart: (offset: VerifiedOffset | null, tier: 'CONFIRMED' | 'UNCLEAR') => void
  onHoverEnd: () => void
  onEditSave: (itemId: string, newValue: string) => Promise<void>
  onToggleChecklist: (checklistId: string) => Promise<void>
  onAddChecklist: (text: string) => Promise<void>
  onCopyBriefMarkdown: () => Promise<void>
  onEditQuestion: (questionId: string, text: string) => Promise<void>
  onMoveQuestion: (questionId: string, direction: 'up' | 'down') => Promise<void>
  onCopyAllQuestions: () => Promise<void>
  onOpenClarityModal: () => void
  onLockBaseline: () => Promise<void>
  isLocking: boolean
  onOpenDeleteModal: () => void
  isPolling?: boolean
}

export function LiveBriefDocumentPane({
  brief,
  isGenerating,
  generationStep = 'Extracting facts across 5 categories…',
  generationError,
  onRetryGeneration,
  onHoverStart,
  onHoverEnd,
  onEditSave,
  onToggleChecklist,
  onAddChecklist,
  onCopyBriefMarkdown,
  onEditQuestion,
  onMoveQuestion,
  onCopyAllQuestions,
  onOpenClarityModal,
  onLockBaseline,
  isLocking,
  onOpenDeleteModal,
  isPolling = false,
}: LiveBriefDocumentPaneProps) {
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('audit')
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ItemCategory>('ALL')
  const [tierFilter, setTierFilter] = useState<'ALL' | AuditTier>('ALL')

  if (isGenerating) {
    return (
      <section
        aria-label="Live Brief Document"
        className="br-glow-card flex h-full flex-col p-5 sm:p-6"
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--brand-soft)] text-[var(--brand)]">
              <Loader2 className="h-4 w-4 animate-spin" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Creating Project Brief…
              </h2>
              <p className="font-mono text-xs text-[var(--brand)]">{generationStep}</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--brand-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--brand)]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--brand)]" />
            Writing live
          </span>
        </div>

        <div className="mt-5 space-y-5">
          <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-app)] p-4">
            <p className="font-mono text-[11px] font-semibold uppercase text-[var(--text-muted)]">
              1. Three-Tier Audit
            </p>
            <div className="mt-3 space-y-2.5">
              <div className="h-4 w-2/3 animate-pulse rounded bg-[var(--bg-subtle)]" />
              <div className="h-3 w-full animate-pulse rounded bg-[var(--bg-subtle)]" />
              <div className="h-3 w-5/6 animate-pulse rounded bg-[var(--bg-subtle)]" />
            </div>
          </div>

          <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-app)] p-4">
            <p className="font-mono text-[11px] font-semibold uppercase text-[var(--text-muted)]">
              2. Verbatim Source Quotations
            </p>
            <div className="mt-3 space-y-2">
              <div className="h-3 w-3/4 animate-pulse rounded bg-[var(--bg-subtle)]" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-[var(--bg-subtle)]" />
            </div>
          </div>

          <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-app)] p-4">
            <p className="font-mono text-[11px] font-semibold uppercase text-[var(--text-muted)]">
              3. Deliverables & Prioritized Client Questions
            </p>
            <div className="mt-3 space-y-2">
              <div className="h-3 w-4/5 animate-pulse rounded bg-[var(--bg-subtle)]" />
              <div className="h-3 w-2/3 animate-pulse rounded bg-[var(--bg-subtle)]" />
            </div>
          </div>
        </div>
      </section>
    )
  }

  if (generationError && !brief) {
    return (
      <section
        aria-label="Live Brief Document Error"
        className="br-surface-card flex flex-col items-center justify-center p-8 text-center"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--tier-unclear-border)] bg-[var(--tier-unclear-bg)] text-[var(--tier-unclear-text)]">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-[var(--text-primary)]">
          Brief Generation Unavailable
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
          {generationError}
        </p>
        {onRetryGeneration && (
          <Button
            variant="secondary"
            size="sm"
            className="mt-4"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={onRetryGeneration}
          >
            Retry Generation
          </Button>
        )}
      </section>
    )
  }

  if (!brief) {
    return (
      <section
        aria-label="Live Brief Document Placeholder"
        className="br-surface-card flex flex-col items-center justify-center border-dashed p-8 text-center"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
          <Sparkles className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-[var(--text-primary)]">
          Live Brief Document
        </h2>
        <p className="mt-1.5 max-w-sm text-sm text-[var(--text-secondary)]">
          Type a client request in the chat and press Enter — your evidence-backed project brief
          will appear here live.
        </p>
      </section>
    )
  }

  const filteredItems = brief.items.filter((item) => {
    const catOk = categoryFilter === 'ALL' || item.category === categoryFilter
    const tierOk = tierFilter === 'ALL' || item.tier === tierFilter
    return catOk && tierOk
  })

  return (
    <section
      aria-label="Project Brief Document"
      className="br-glow-card flex flex-col p-5 sm:p-6"
    >
      {/* Document Header */}
      <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-[var(--brand)]">
              <FileText className="h-3.5 w-3.5" />
              Project Brief Document
            </span>
            {isPolling && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--brand-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--brand)]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--brand)]" />
                Live 5s sync
              </span>
            )}
            {brief.isLocked && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--tier-confirmed-border)] bg-[var(--tier-confirmed-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--tier-confirmed-text)]">
                <Lock className="h-3 w-3" />
                Locked
              </span>
            )}
          </div>
          <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)]">{brief.title}</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Source: <span className="font-mono uppercase">{brief.detectedLanguage}</span> · Form:{' '}
            <span className="font-mono uppercase">{brief.outputLanguage}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Link2 className="h-3.5 w-3.5 text-[var(--brand)]" />}
            onClick={onOpenClarityModal}
          >
            Clarity Link
          </Button>
          <Link
            href={`/brief/${encodeURIComponent(brief.id)}/guard`}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand)]"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-[var(--brand)]" />
            Scope Guard
          </Link>
          <Button
            size="sm"
            isLoading={isLocking}
            disabled={brief.isLocked}
            leftIcon={<Lock className="h-3.5 w-3.5" />}
            onClick={() => void onLockBaseline()}
          >
            {brief.isLocked ? 'Locked' : 'Lock Baseline'}
          </Button>
          <Button
            variant="danger"
            size="sm"
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            onClick={onOpenDeleteModal}
          >
            Delete
          </Button>
        </div>
      </div>

      {/* Document Tabs */}
      <div className="mt-4 flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {(
          [
            ['audit', 'Three-Tier Audit & Questions', LayoutDashboard],
            ['baseline', 'Baseline Lock Review', Lock],
            ['provenance', 'Provenance Trail', History],
          ] as const
        ).map(([sectionKey, label, Icon]) => (
          <button
            key={sectionKey}
            type="button"
            onClick={() => setActiveSection(sectionKey)}
            className={`inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeSection === sectionKey
                ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                : 'border-[var(--border)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab Contents */}
      <div className="mt-5 space-y-6">
        {activeSection === 'baseline' ? (
          <BaselineReviewTab
            brief={brief}
            isLocking={isLocking}
            onLockBaseline={onLockBaseline}
          />
        ) : activeSection === 'provenance' ? (
          <ProvenanceTrailTab items={brief.items} />
        ) : (
          <>
            <UnsettledDecisionsPanel
              vagueTerms={brief.vagueTerms}
              decisions={brief.unsettledDecisions}
            />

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
                          : 'border-[var(--border)] bg-[var(--bg-app)] text-[var(--text-secondary)]'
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
                          : 'border-[var(--border)] bg-[var(--bg-app)] text-[var(--text-secondary)]'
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
                      onEditSave={onEditSave}
                    />
                  ))}
                </div>
              )}
            </section>

            <DeliverablesChecklist
              items={brief.checklist}
              disabled={brief.isLocked}
              onToggle={(chkId) => void onToggleChecklist(chkId)}
              onAdd={(text) => void onAddChecklist(text)}
              onCopyBriefMarkdown={() => void onCopyBriefMarkdown()}
            />

            <PrioritizedQuestionsList
              questions={brief.questions}
              disabled={brief.isLocked}
              onEditQuestion={(qId, text) => void onEditQuestion(qId, text)}
              onMoveQuestion={(qId, dir) => void onMoveQuestion(qId, dir)}
              onCopyAll={() => void onCopyAllQuestions()}
            />
          </>
        )}
      </div>
    </section>
  )
}
