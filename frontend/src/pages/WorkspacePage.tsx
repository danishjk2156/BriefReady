import { Link } from 'react-router-dom'
import { CheckSquare, ClipboardList, HelpCircle, Link2, Lock, Sparkles } from 'lucide-react'
import { WorkspaceLayout } from '../components/layout/WorkspaceLayout'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews'
import { ProvenanceBadge } from '../components/ui/ProvenanceBadge'
import {
  ConfirmedSection,
  MissingSection,
  UnclearSection,
} from '../components/workspace/AuditSections'
import { OriginalRequestPanel } from '../components/workspace/OriginalRequestPanel'
import { ReadinessMeter } from '../components/workspace/ReadinessMeter'
import { useBriefContext } from '../context/BriefContext'

export function WorkspacePage() {
  const {
    brief,
    draftMessage,
    setDraftMessage,
    loadingAction,
    lastError,
    clearError,
    notifySuccess,
    analyseRequest,
    updateRequirement,
    updateDeliverable,
  } = useBriefContext()

  const requirements = brief?.requirements ?? []
  const confirmed = requirements.filter((r) => r.tier === 'CONFIRMED')
  const unclear = requirements.filter((r) => r.tier === 'UNCLEAR')
  const missing = requirements.filter((r) => r.tier === 'MISSING')

  return (
    <WorkspaceLayout
      title="Main Workspace Dashboard"
      subtitle="Compare the raw client message against the Three-Tier AI Audit, evidence quotes, and live Scope Readiness."
      actions={
        brief && (
          <>
            <Link
              to="/clarity-link"
              className="br-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
            >
              <Link2 className="h-3.5 w-3.5 text-[#00D9FF]" />
              Clarity Link
            </Link>
            <Link
              to="/baseline"
              className="br-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs"
            >
              <Lock className="h-3.5 w-3.5" />
              Review Baseline Lock
            </Link>
          </>
        )
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT PANEL */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-22">
            <OriginalRequestPanel
              draftMessage={draftMessage}
              persistedOriginalMessage={brief?.originalMessage}
              isAnalysing={loadingAction === 'analyse'}
              onDraftChange={setDraftChangeHandler(setDraftMessage, clearError)}
              onAnalyse={analyseRequest}
              onCopied={notifySuccess}
            />
          </div>
        </div>

        {/* RIGHT PANEL */}
        <div className="space-y-6 lg:col-span-7">
          <ReadinessMeter requirements={requirements} />

          {lastError && (
            <ErrorState
              message={lastError.message}
              missingCapability={lastError.missingCapability}
              onRetry={
                draftMessage.trim().length >= 15
                  ? () => void analyseRequest(draftMessage.trim())
                  : undefined
              }
            />
          )}

          {loadingAction === 'analyse' ? (
            <LoadingState
              title="Running Gemini Three-Tier Audit…"
              description="Classifying Confirmed, Unclear, and Missing requirements with direct evidence quotations."
            />
          ) : !brief ? (
            <EmptyState
              icon={<Sparkles className="h-6 w-6" />}
              title="No Brief Audited Yet"
              description="Paste a client message on the left and click Analyse Requirements to generate an evidence-backed Three-Tier Audit, deliverables checklist, and prioritized questions."
            />
          ) : (
            <div className="space-y-6">
              <div className="br-glass-card space-y-6 rounded-2xl p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#386BFF]/20 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#F5F7FF]">Three-Tier Audit Results</h2>
                    <p className="text-xs text-[#94A3C8]">
                      Edit cards to refine scope or resolve assumptions with your client.
                    </p>
                  </div>
                  {brief.baselineLocked && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
                      <Lock className="h-3.5 w-3.5" />
                      Baseline Locked
                    </span>
                  )}
                </div>

                <ConfirmedSection
                  items={confirmed}
                  loadingAction={loadingAction}
                  locked={brief.baselineLocked}
                  onSaveRequirement={updateRequirement}
                />

                <UnclearSection
                  items={unclear}
                  loadingAction={loadingAction}
                  locked={brief.baselineLocked}
                  onSaveRequirement={updateRequirement}
                />

                <MissingSection
                  items={missing}
                  loadingAction={loadingAction}
                  locked={brief.baselineLocked}
                  onSaveRequirement={updateRequirement}
                />
              </div>

              {/* Deliverables Checklist */}
              <section className="br-glass-card rounded-2xl p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <CheckSquare className="h-5 w-5 text-[#00D9FF]" />
                    <h3 className="text-base font-bold text-[#F5F7FF]">Deliverables Checklist</h3>
                  </div>
                  <span className="font-mono text-xs text-[#94A3C8]">
                    {brief.deliverables.length} items
                  </span>
                </div>

                {brief.deliverables.length === 0 ? (
                  <p className="text-xs text-[#94A3C8]">
                    No deliverables extracted yet from this brief.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {brief.deliverables.map((deliv) => (
                      <li
                        key={deliv.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#386BFF]/20 bg-[#080B1E]/75 px-4 py-3"
                      >
                        <label className="flex cursor-pointer items-center gap-3 text-sm text-[#F5F7FF]">
                          <input
                            type="checkbox"
                            checked={deliv.completed}
                            disabled={brief.baselineLocked || loadingAction === `deliv-${deliv.id}`}
                            onChange={(e) =>
                              void updateDeliverable(deliv.id, { completed: e.target.checked })
                            }
                            className="h-4 w-4 rounded border-[#386BFF] bg-[#080B1E] accent-[#00D9FF]"
                          />
                          <span className={deliv.completed ? 'line-through opacity-70' : ''}>
                            {deliv.title}
                          </span>
                        </label>
                        <ProvenanceBadge source={deliv.provenance} timestamp={deliv.updatedAt} compact />
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Prioritized Client Questions */}
              <section className="br-glass-card rounded-2xl p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <ClipboardList className="h-5 w-5 text-[#00D9FF]" />
                    <div>
                      <h3 className="text-base font-bold text-[#F5F7FF]">
                        Prioritized Client Questions
                      </h3>
                      <p className="text-xs text-[#94A3C8]">
                        Send these to your client via an Interactive Clarity Link.
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/clarity-link"
                    className="br-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
                  >
                    <Link2 className="h-3.5 w-3.5 text-[#00D9FF]" />
                    Open Clarity Link
                  </Link>
                </div>

                {brief.questions.length === 0 ? (
                  <p className="text-xs text-[#94A3C8]">
                    No pending clarification questions for this brief.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {brief.questions.map((question) => (
                      <li
                        key={question.id}
                        className="rounded-xl border border-[#386BFF]/20 bg-[#080B1E]/75 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                              question.priority === 'HIGH'
                                ? 'border-rose-400/35 bg-rose-500/15 text-rose-300'
                                : question.priority === 'MEDIUM'
                                  ? 'border-amber-400/35 bg-amber-500/15 text-amber-300'
                                  : 'border-[#386BFF]/35 bg-[#386BFF]/15 text-[#9EC0FF]'
                            }`}
                          >
                            {question.priority} PRIORITY
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#94A3C8]">
                            <HelpCircle className="h-3 w-3 text-[#00D9FF]" />
                            {question.inputType}
                          </span>
                        </div>
                        <p className="mt-2 text-sm font-medium text-[#F5F7FF]">
                          {question.prompt}
                        </p>
                        {question.reason && (
                          <p className="mt-1 text-xs text-[#94A3C8]">{question.reason}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    </WorkspaceLayout>
  )
}

function setDraftChangeHandler(
  setDraftMessage: (msg: string) => void,
  clearError: () => void
) {
  return (value: string) => {
    setDraftMessage(value)
    clearError()
  }
}
