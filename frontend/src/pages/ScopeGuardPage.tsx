import { Link } from 'react-router-dom'
import { Lock, Sparkles } from 'lucide-react'
import { WorkspaceLayout } from '../components/layout/WorkspaceLayout'
import { ScopeCreepAnalyzer } from '../components/scope/ScopeCreepAnalyzer'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews'
import { useBriefContext } from '../context/BriefContext'

export function ScopeGuardPage() {
  const {
    brief,
    scopeAnalysis,
    loadingAction,
    lastError,
    notifySuccess,
    compareScopeCreep,
  } = useBriefContext()

  return (
    <WorkspaceLayout
      title="Scope Creep Guard"
      subtitle="Compare new client requests against your locked baseline and generate an evidence-backed Change-Order reply."
      actions={
        brief && (
          <Link
            to="/baseline"
            className="br-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <Lock className="h-3.5 w-3.5 text-[#00D9FF]" />
            View Baseline Snapshot
          </Link>
        )
      }
    >
      {lastError && (
        <ErrorState
          message={lastError.message}
          missingCapability={lastError.missingCapability}
        />
      )}

      {loadingAction === 'scope-compare' && (
        <LoadingState
          title="Comparing Against Locked Brief…"
          description="Classifying incoming asks into In-Scope, Grey Area, and Out-of-Scope."
        />
      )}

      {!brief ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="Audit & Lock a Project Brief First"
          description="Scope Creep Guard compares new requests against an existing brief baseline. Start in the Workspace Dashboard."
          action={
            <Link to="/workspace" className="br-btn-primary inline-flex rounded-xl px-5 py-2.5 text-sm">
              Go to Workspace
            </Link>
          }
        />
      ) : (
        <ScopeCreepAnalyzer
          baselineLocked={brief.baselineLocked}
          analysis={scopeAnalysis}
          isComparing={loadingAction === 'scope-compare'}
          onCompare={compareScopeCreep}
          onCopied={notifySuccess}
        />
      )}
    </WorkspaceLayout>
  )
}
