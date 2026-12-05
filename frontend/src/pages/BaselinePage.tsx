import { Link } from 'react-router-dom'
import { ShieldAlert, Sparkles } from 'lucide-react'
import { BaselineLockPanel } from '../components/baseline/BaselineLockPanel'
import { WorkspaceLayout } from '../components/layout/WorkspaceLayout'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews'
import { useBriefContext } from '../context/BriefContext'

export function BaselinePage() {
  const {
    brief,
    clarityLink,
    baselineSnapshot,
    loadingAction,
    lastError,
    lockBaseline,
  } = useBriefContext()

  return (
    <WorkspaceLayout
      title="Baseline Lock"
      subtitle="Review confirmed requirements, deliverables, client answers, and provenance before locking the contract baseline."
      actions={
        brief && (
          <Link
            to="/scope-guard"
            className="br-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-[#00D9FF]" />
            Open Scope Creep Guard
          </Link>
        )
      }
    >
      {lastError && (
        <ErrorState
          message={lastError.message}
          missingCapability={lastError.missingCapability}
          onRetry={brief ? () => void lockBaseline() : undefined}
        />
      )}

      {loadingAction === 'baseline-lock' && (
        <LoadingState
          title="Locking Project Baseline…"
          description="Persisting the immutable baseline snapshot on the backend."
        />
      )}

      {!brief ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="No Brief Ready to Lock"
          description="Run a Three-Tier Audit in the Workspace Dashboard first, then review and lock your baseline here."
          action={
            <Link to="/workspace" className="br-btn-primary inline-flex rounded-xl px-5 py-2.5 text-sm">
              Go to Workspace
            </Link>
          }
        />
      ) : (
        <BaselineLockPanel
          brief={brief}
          snapshot={baselineSnapshot}
          clarityResponses={clarityLink?.responses ?? []}
          isLocking={loadingAction === 'baseline-lock'}
          onLockBaseline={lockBaseline}
        />
      )}
    </WorkspaceLayout>
  )
}
