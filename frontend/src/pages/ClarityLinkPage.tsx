import { Link } from 'react-router-dom'
import { CheckCircle2, HelpCircle, Sparkles } from 'lucide-react'
import { ClarityLinkGenerator } from '../components/clarity/ClarityLinkGenerator'
import { WorkspaceLayout } from '../components/layout/WorkspaceLayout'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews'
import { useBriefContext } from '../context/BriefContext'

export function ClarityLinkPage() {
  const {
    brief,
    clarityLink,
    loadingAction,
    lastError,
    notifySuccess,
    generateClarityLink,
  } = useBriefContext()

  return (
    <WorkspaceLayout
      title="Interactive Clarity Link"
      subtitle="Generate a no-login client clarification link, monitor response status, and review confirmed answers."
      actions={
        <Link
          to="/workspace"
          className="br-btn-secondary rounded-xl px-4 py-2 text-xs font-medium"
        >
          Back to Workspace
        </Link>
      }
    >
      {lastError && (
        <ErrorState
          message={lastError.message}
          missingCapability={lastError.missingCapability}
          onRetry={brief ? () => void generateClarityLink() : undefined}
        />
      )}

      {!brief ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="Audit a Client Request First"
          description="Generate a Three-Tier Audit in the Workspace Dashboard before creating an Interactive Clarity Link."
          action={
            <Link to="/workspace" className="br-btn-primary inline-flex rounded-xl px-5 py-2.5 text-sm">
              Go to Workspace
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          <ClarityLinkGenerator
            clarityLink={clarityLink}
            pendingQuestionsCount={brief.questions.length}
            isGenerating={loadingAction === 'clarity-generate'}
            onGenerate={generateClarityLink}
            onCopied={notifySuccess}
          />

          {loadingAction === 'clarity-generate' && (
            <LoadingState
              title="Generating Clarity Link…"
              description="Creating a tokenized client clarification session on the backend."
            />
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="br-glass-card rounded-2xl p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#F5F7FF]">
                  <HelpCircle className="h-4 w-4 text-[#00D9FF]" />
                  Pending Questions
                </h3>
                <span className="font-mono text-xs text-[#94A3C8]">
                  {(clarityLink?.pendingQuestions ?? brief.questions).length} total
                </span>
              </div>

              {(clarityLink?.pendingQuestions ?? brief.questions).length === 0 ? (
                <p className="text-xs text-[#94A3C8]">
                  No pending questions remain for this brief.
                </p>
              ) : (
                <ul className="space-y-3">
                  {(clarityLink?.pendingQuestions ?? brief.questions).map((q) => (
                    <li
                      key={q.id}
                      className="rounded-xl border border-[#386BFF]/20 bg-[#080B1E]/75 p-3.5"
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono text-[#94A3C8]">
                        <span>{q.priority} PRIORITY</span>
                        <span>{q.inputType}</span>
                      </div>
                      <p className="mt-1.5 text-sm font-medium text-[#F5F7FF]">{q.prompt}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="br-glass-card rounded-2xl p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#F5F7FF]">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Client Responses & Receipt
                </h3>
                <span className="font-mono text-xs text-[#94A3C8]">
                  {clarityLink?.responses.length ?? 0} answered
                </span>
              </div>

              {!clarityLink || clarityLink.responses.length === 0 ? (
                <p className="text-xs text-[#94A3C8]">
                  No client answers submitted yet. Once the client submits via{' '}
                  <code className="font-mono text-[#00D9FF]">/c/:token</code>, their confirmed
                  answers and read-only receipt appear here.
                </p>
              ) : (
                <ul className="space-y-3">
                  {clarityLink.responses.map((res) => (
                    <li
                      key={res.questionId}
                      className="rounded-xl border border-emerald-400/25 bg-[#080B1E]/75 p-3.5"
                    >
                      <p className="text-xs text-[#94A3C8]">{res.prompt}</p>
                      <p className="mt-1 text-sm font-semibold text-[#F5F7FF]">{res.answer}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  )
}
