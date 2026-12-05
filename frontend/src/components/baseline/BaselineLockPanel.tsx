import { CheckCircle2, CheckSquare, Lock, ShieldCheck } from 'lucide-react'
import type {
  BaselineSnapshot,
  ClarityAnswerRecord,
  DeliverableItem,
  ProjectBrief,
} from '../../types/briefready'
import { calculateReadiness, countByProvenance, formatTimestamp } from '../../utils/readiness'
import { ProvenanceBadge } from '../ui/ProvenanceBadge'
import { EvidenceQuote } from '../workspace/EvidenceQuote'

interface BaselineLockPanelProps {
  brief: ProjectBrief
  snapshot: BaselineSnapshot | null
  clarityResponses: ClarityAnswerRecord[]
  isLocking: boolean
  onLockBaseline: () => Promise<boolean>
}

export function BaselineLockPanel({
  brief,
  snapshot,
  clarityResponses,
  isLocking,
  onLockBaseline,
}: BaselineLockPanelProps) {
  const confirmedRequirements =
    snapshot?.confirmedRequirements ??
    brief.requirements.filter((req) => req.tier === 'CONFIRMED')
  const deliverables: DeliverableItem[] = snapshot?.deliverables ?? brief.deliverables
  const confirmedAnswers: ClarityAnswerRecord[] =
    snapshot?.clientConfirmedAnswers ?? clarityResponses

  const readiness = calculateReadiness(brief.requirements)
  const provenanceCounts =
    snapshot?.provenanceSummary ??
    countByProvenance([...confirmedRequirements, ...deliverables])

  const isLocked = brief.baselineLocked || Boolean(snapshot)

  return (
    <div className="space-y-6">
      <section className="br-glass-card-glow rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-bold text-[#F5F7FF]">Baseline Review & Lock</h2>
              {isLocked ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-0.5 text-xs font-semibold text-emerald-300">
                  <Lock className="h-3.5 w-3.5" />
                  Baseline Locked
                </span>
              ) : (
                <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-0.5 text-xs font-semibold text-amber-300">
                  Draft — Unlocked
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[#94A3C8]">
              Locking persists an immutable baseline snapshot on the backend for Scope Creep Guard
              comparisons.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void onLockBaseline()}
            disabled={isLocking || isLocked}
            className="br-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm"
          >
            <Lock className="h-4 w-4" />
            {isLocking ? 'Locking Baseline…' : isLocked ? 'Baseline Locked' : 'Lock Baseline'}
          </button>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[#386BFF]/25 bg-[#080B1E]/80 p-3.5">
            <p className="text-[11px] text-[#94A3C8]">Snapshot ID</p>
            <p className="mt-1 truncate font-mono text-xs font-semibold text-[#F5F7FF]">
              {snapshot?.snapshotId ?? brief.lockedSnapshotId ?? 'Not locked yet'}
            </p>
          </div>
          <div className="rounded-xl border border-[#386BFF]/25 bg-[#080B1E]/80 p-3.5">
            <p className="text-[11px] text-[#94A3C8]">Locked Timestamp</p>
            <p className="mt-1 font-mono text-xs font-semibold text-[#F5F7FF]">
              {snapshot?.lockedAt ? formatTimestamp(snapshot.lockedAt) : 'Pending lock'}
            </p>
          </div>
          <div className="rounded-xl border border-[#386BFF]/25 bg-[#080B1E]/80 p-3.5">
            <p className="text-[11px] text-[#94A3C8]">Readiness at Review</p>
            <p className="mt-1 font-mono text-xs font-semibold text-[#00D9FF]">
              {snapshot?.readinessPercentage ?? readiness.percentage}%
            </p>
          </div>
        </div>
      </section>

      {/* Provenance Summary */}
      <section className="br-glass-card rounded-2xl p-5 sm:p-6">
        <h3 className="flex items-center gap-2 text-base font-bold text-[#F5F7FF]">
          <ShieldCheck className="h-4 w-4 text-[#00D9FF]" />
          Provenance Breakdown
        </h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ['ORIGINAL_REQUEST', provenanceCounts.ORIGINAL_REQUEST],
              ['CLARITY_LINK', provenanceCounts.CLARITY_LINK],
              ['CHANGE_ORDER', provenanceCounts.CHANGE_ORDER],
              ['MANUAL_EDIT', provenanceCounts.MANUAL_EDIT],
            ] as const
          ).map(([source, count]) => (
            <div
              key={source}
              className="flex items-center justify-between rounded-xl border border-[#386BFF]/20 bg-[#080B1E]/75 px-3.5 py-3"
            >
              <ProvenanceBadge source={source} compact />
              <span className="font-mono text-sm font-bold text-[#F5F7FF]">{count}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Final Confirmed Requirements */}
      <section className="br-glass-card rounded-2xl p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#F5F7FF]">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            Final Confirmed Requirements
          </h3>
          <span className="font-mono text-xs text-[#94A3C8]">
            {confirmedRequirements.length} confirmed
          </span>
        </div>

        {confirmedRequirements.length === 0 ? (
          <p className="text-xs text-[#94A3C8]">
            No confirmed requirements ready for baseline yet.
          </p>
        ) : (
          <div className="space-y-3">
            {confirmedRequirements.map((req) => (
              <div
                key={req.id}
                className="rounded-xl border border-emerald-400/25 bg-[#080B1E]/75 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[#F5F7FF]">{req.title}</h4>
                  <ProvenanceBadge source={req.provenance} timestamp={req.updatedAt} />
                </div>
                <p className="mt-1.5 text-xs text-[#94A3C8]">{req.description}</p>
                <EvidenceQuote quote={req.evidenceQuote} />
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Deliverables */}
        <section className="br-glass-card rounded-2xl p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#F5F7FF]">
              <CheckSquare className="h-4 w-4 text-[#00D9FF]" />
              Project Deliverables
            </h3>
            <span className="font-mono text-xs text-[#94A3C8]">
              {deliverables.length} deliverables
            </span>
          </div>
          {deliverables.length === 0 ? (
            <p className="text-xs text-[#94A3C8]">No deliverables listed yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {deliverables.map((d) => (
                <li
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#386BFF]/20 bg-[#080B1E]/75 px-3.5 py-2.5 text-sm"
                >
                  <span className="text-[#F5F7FF]">{d.title}</span>
                  <ProvenanceBadge source={d.provenance} compact />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Client-Confirmed Answers */}
        <section className="br-glass-card rounded-2xl p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-[#F5F7FF]">Client-Confirmed Answers</h3>
            <span className="font-mono text-xs text-[#94A3C8]">
              {confirmedAnswers.length} answers
            </span>
          </div>
          {confirmedAnswers.length === 0 ? (
            <p className="text-xs text-[#94A3C8]">
              No Clarity Link answers recorded yet for this brief.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {confirmedAnswers.map((ans) => (
                <li
                  key={ans.questionId}
                  className="rounded-xl border border-[#00D9FF]/25 bg-[#080B1E]/75 p-3.5"
                >
                  <p className="text-xs text-[#94A3C8]">{ans.prompt}</p>
                  <p className="mt-1 text-sm font-semibold text-[#F5F7FF]">{ans.answer}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
