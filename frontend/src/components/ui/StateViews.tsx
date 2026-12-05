import type { ReactNode } from 'react'
import { AlertTriangle, Inbox, Loader2, RefreshCw, ServerOff } from 'lucide-react'
import { isBackendConfigured } from '../../api/client'

interface LoadingStateProps {
  title?: string
  description?: string
}

export function LoadingState({
  title = 'Processing with BriefReady…',
  description = 'Communicating with the backend service.',
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="br-glass-card flex flex-col items-center justify-center rounded-2xl p-8 text-center"
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#00D9FF]/30 bg-[#00D9FF]/10 text-[#00D9FF]">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
      <p className="text-base font-semibold text-[#F5F7FF]">{title}</p>
      <p className="mt-1 max-w-md text-sm text-[#94A3C8]">{description}</p>
    </div>
  )
}

interface ErrorStateProps {
  title?: string
  message: string
  missingCapability?: string
  onRetry?: () => void
}

export function ErrorState({
  title = 'Backend Request Unavailable',
  message,
  missingCapability,
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-5 text-left"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-500/15 text-amber-300">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold text-[#F5F7FF]">{title}</h4>
          {missingCapability && (
            <p className="mt-1 font-mono text-xs text-amber-200/90">
              Missing backend integration: {missingCapability}
            </p>
          )}
          <p className="mt-1.5 text-sm text-[#CBD5F5]">{message}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="br-btn-secondary mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Request
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="br-glass-card flex flex-col items-center justify-center rounded-2xl border-dashed p-8 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#386BFF]/30 bg-[#386BFF]/10 text-[#00D9FF]">
        {icon ?? <Inbox className="h-6 w-6" />}
      </div>
      <h4 className="text-base font-semibold text-[#F5F7FF]">{title}</h4>
      <p className="mt-1.5 max-w-md text-sm text-[#94A3C8]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function BackendConnectionBanner() {
  if (isBackendConfigured()) return null

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#386BFF]/35 bg-[#0D1330]/90 px-4 py-2.5 text-xs text-[#94A3C8]">
      <div className="flex items-center gap-2.5">
        <ServerOff className="h-4 w-4 shrink-0 text-[#00D9FF]" />
        <span>
          <strong className="font-semibold text-[#F5F7FF]">Backend API not connected:</strong>{' '}
          <code className="rounded bg-[#080B1E] px-1.5 py-0.5 font-mono text-[#00D9FF]">
            VITE_API_BASE_URL
          </code>{' '}
          is unset and{' '}
          <code className="rounded bg-[#080B1E] px-1.5 py-0.5 font-mono text-[#00D9FF]">
            backend/
          </code>{' '}
          routes are not yet implemented. Live API actions will report unavailable endpoints without fake mocks.
        </span>
      </div>
    </div>
  )
}
