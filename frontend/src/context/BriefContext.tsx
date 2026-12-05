import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { briefreadyApi } from '../api/briefreadyApi'
import { BriefReadyApiError } from '../api/client'
import { ToastContainer, type ToastMessage } from '../components/ui/Toast'
import type {
  ApiErrorDetail,
  BaselineSnapshot,
  ClarityLinkInfo,
  DeliverableItem,
  ProjectBrief,
  RequirementItem,
  ScopeCreepAnalysis,
} from '../types/briefready'

interface BriefContextValue {
  brief: ProjectBrief | null
  clarityLink: ClarityLinkInfo | null
  baselineSnapshot: BaselineSnapshot | null
  scopeAnalysis: ScopeCreepAnalysis | null
  draftMessage: string
  setDraftMessage: (msg: string) => void
  loadingAction: string | null
  lastError: ApiErrorDetail | null
  clearError: () => void
  notifySuccess: (text: string) => void
  notifyError: (text: string) => void
  analyseRequest: (originalMessage: string, title?: string) => Promise<boolean>
  updateRequirement: (
    requirementId: string,
    patch: Partial<Pick<RequirementItem, 'title' | 'description' | 'tier'>>
  ) => Promise<boolean>
  updateDeliverable: (
    deliverableId: string,
    patch: Partial<Pick<DeliverableItem, 'title' | 'completed'>>
  ) => Promise<boolean>
  generateClarityLink: () => Promise<boolean>
  lockBaseline: () => Promise<boolean>
  compareScopeCreep: (newRequestText: string) => Promise<boolean>
}

const BriefContext = createContext<BriefContextValue | null>(null)

function toApiErrorDetail(err: unknown): ApiErrorDetail {
  if (err instanceof BriefReadyApiError) {
    return {
      status: err.status,
      code: err.code,
      message: err.message,
      missingCapability: err.missingCapability,
      details: err.details,
    }
  }
  return {
    status: 0,
    code: 'UNKNOWN_ERROR',
    message: err instanceof Error ? err.message : 'An unexpected error occurred.',
  }
}

export function BriefProvider({ children }: { children: ReactNode }) {
  const [brief, setBrief] = useState<ProjectBrief | null>(null)
  const [clarityLink, setClarityLink] = useState<ClarityLinkInfo | null>(null)
  const [baselineSnapshot, setBaselineSnapshot] = useState<BaselineSnapshot | null>(null)
  const [scopeAnalysis, setScopeAnalysis] = useState<ScopeCreepAnalysis | null>(null)
  const [draftMessage, setDraftMessage] = useState<string>('')
  const [loadingAction, setLoadingAction] = useState<string | null>(null)
  const [lastError, setLastError] = useState<ApiErrorDetail | null>(null)
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const pushToast = useCallback((type: 'success' | 'error', text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setToasts((prev) => [...prev, { id, type, text }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id))
    }, 4500)
  }, [])

  const notifySuccess = useCallback((text: string) => pushToast('success', text), [pushToast])
  const notifyError = useCallback((text: string) => pushToast('error', text), [pushToast])
  const clearError = useCallback(() => setLastError(null), [])

  const analyseRequest = useCallback(
    async (originalMessage: string, title?: string): Promise<boolean> => {
      setLoadingAction('analyse')
      setLastError(null)
      try {
        const result = await briefreadyApi.analyseClientRequest(originalMessage, title)
        setBrief(result)
        setClarityLink(null)
        setBaselineSnapshot(null)
        setScopeAnalysis(null)
        notifySuccess('Three-Tier Audit completed from backend.')
        return true
      } catch (err) {
        const detail = toApiErrorDetail(err)
        setLastError(detail)
        notifyError(detail.message)
        return false
      } finally {
        setLoadingAction(null)
      }
    },
    [notifyError, notifySuccess]
  )

  const updateRequirement = useCallback(
    async (
      requirementId: string,
      patch: Partial<Pick<RequirementItem, 'title' | 'description' | 'tier'>>
    ): Promise<boolean> => {
      if (!brief) return false
      setLoadingAction(`req-${requirementId}`)
      setLastError(null)
      try {
        const updated = await briefreadyApi.updateRequirement(brief.id, requirementId, patch)
        setBrief((prev) =>
          prev
            ? {
                ...prev,
                requirements: prev.requirements.map((item) =>
                  item.id === requirementId ? updated : item
                ),
              }
            : prev
        )
        notifySuccess('Requirement updated.')
        return true
      } catch (err) {
        const detail = toApiErrorDetail(err)
        setLastError(detail)
        notifyError(detail.message)
        return false
      } finally {
        setLoadingAction(null)
      }
    },
    [brief, notifyError, notifySuccess]
  )

  const updateDeliverable = useCallback(
    async (
      deliverableId: string,
      patch: Partial<Pick<DeliverableItem, 'title' | 'completed'>>
    ): Promise<boolean> => {
      if (!brief) return false
      setLoadingAction(`deliv-${deliverableId}`)
      setLastError(null)
      try {
        const updated = await briefreadyApi.updateDeliverable(brief.id, deliverableId, patch)
        setBrief((prev) =>
          prev
            ? {
                ...prev,
                deliverables: prev.deliverables.map((item) =>
                  item.id === deliverableId ? updated : item
                ),
              }
            : prev
        )
        notifySuccess('Deliverable checklist updated.')
        return true
      } catch (err) {
        const detail = toApiErrorDetail(err)
        setLastError(detail)
        notifyError(detail.message)
        return false
      } finally {
        setLoadingAction(null)
      }
    },
    [brief, notifyError, notifySuccess]
  )

  const generateClarityLink = useCallback(async (): Promise<boolean> => {
    if (!brief) return false
    setLoadingAction('clarity-generate')
    setLastError(null)
    try {
      const linkInfo = await briefreadyApi.generateClarityLink(brief.id)
      setClarityLink(linkInfo)
      notifySuccess('Interactive Clarity Link generated.')
      return true
    } catch (err) {
      const detail = toApiErrorDetail(err)
      setLastError(detail)
      notifyError(detail.message)
      return false
    } finally {
      setLoadingAction(null)
    }
  }, [brief, notifyError, notifySuccess])

  const lockBaseline = useCallback(async (): Promise<boolean> => {
    if (!brief) return false
    setLoadingAction('baseline-lock')
    setLastError(null)
    try {
      const snapshot = await briefreadyApi.lockBaseline(brief.id)
      setBaselineSnapshot(snapshot)
      setBrief((prev) =>
        prev
          ? { ...prev, baselineLocked: true, lockedSnapshotId: snapshot.snapshotId }
          : prev
      )
      notifySuccess('Project baseline locked and snapshot saved.')
      return true
    } catch (err) {
      const detail = toApiErrorDetail(err)
      setLastError(detail)
      notifyError(detail.message)
      return false
    } finally {
      setLoadingAction(null)
    }
  }, [brief, notifyError, notifySuccess])

  const compareScopeCreep = useCallback(
    async (newRequestText: string): Promise<boolean> => {
      if (!brief) return false
      setLoadingAction('scope-compare')
      setLastError(null)
      try {
        const analysis = await briefreadyApi.compareScopeCreep(brief.id, newRequestText)
        setScopeAnalysis(analysis)
        notifySuccess('Scope Creep Guard comparison complete.')
        return true
      } catch (err) {
        const detail = toApiErrorDetail(err)
        setLastError(detail)
        notifyError(detail.message)
        return false
      } finally {
        setLoadingAction(null)
      }
    },
    [brief, notifyError, notifySuccess]
  )

  return (
    <BriefContext.Provider
      value={{
        brief,
        clarityLink,
        baselineSnapshot,
        scopeAnalysis,
        draftMessage,
        setDraftMessage,
        loadingAction,
        lastError,
        clearError,
        notifySuccess,
        notifyError,
        analyseRequest,
        updateRequirement,
        updateDeliverable,
        generateClarityLink,
        lockBaseline,
        compareScopeCreep,
      }}
    >
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </BriefContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useBriefContext(): BriefContextValue {
  const ctx = useContext(BriefContext)
  if (!ctx) {
    throw new Error('useBriefContext must be used inside a BriefProvider')
  }
  return ctx
}
