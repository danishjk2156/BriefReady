import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { briefreadyApi } from '../api/briefreadyApi'
import { BriefReadyApiError } from '../api/client'
import { ClientClarificationForm } from '../components/clarity/ClientClarificationForm'
import {
  BackendConnectionBanner,
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/ui/StateViews'
import type {
  ApiErrorDetail,
  ClarityAnswerSubmission,
  ClarityLinkInfo,
} from '../types/briefready'

export function ClientClarificationPage() {
  const { token = '' } = useParams<{ token: string }>()
  const [clarityLink, setClarityLink] = useState<ClarityLinkInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<ApiErrorDetail | null>(null)

  const fetchLink = useCallback(async () => {
    if (!token) {
      setError({
        status: 400,
        code: 'MISSING_TOKEN',
        message: 'Clarity Link token is missing from the URL.',
      })
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)
    try {
      const data = await briefreadyApi.getClarityLinkByToken(token)
      setClarityLink(data)
    } catch (err) {
      if (err instanceof BriefReadyApiError) {
        setError({
          status: err.status,
          code: err.code,
          message: err.message,
          missingCapability: err.missingCapability,
        })
      } else {
        setError({
          status: 0,
          code: 'UNKNOWN_ERROR',
          message: 'Unable to load clarification questions.',
        })
      }
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    void fetchLink()
  }, [fetchLink])

  const handleSubmitAnswers = async (
    answers: ClarityAnswerSubmission[]
  ): Promise<boolean> => {
    setSubmitting(true)
    setError(null)
    try {
      const updated = await briefreadyApi.submitClarityAnswers(token, answers)
      setClarityLink(updated)
      return true
    } catch (err) {
      if (err instanceof BriefReadyApiError) {
        setError({
          status: err.status,
          code: err.code,
          message: err.message,
          missingCapability: err.missingCapability,
        })
      } else {
        setError({
          status: 0,
          code: 'SUBMIT_FAILED',
          message: 'Unable to submit clarification answers.',
        })
      }
      return false
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="br-grid-bg min-h-screen bg-[#080B1E] px-4 py-6 text-[#F5F7FF] sm:py-10">
      <div className="mx-auto max-w-xl space-y-5">
        <header className="flex items-center justify-between rounded-2xl border border-[#386BFF]/25 bg-[#0D1330]/90 px-4 py-3.5 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#00D9FF]/40 bg-[#00D9FF]/10 text-[#00D9FF]">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <p className="font-display text-sm font-bold text-[#F5F7FF]">
                Brief<span className="text-[#00D9FF]">Ready</span> Clarity Link
              </p>
              <p className="text-[11px] text-[#94A3C8]">No login required</p>
            </div>
          </div>
          <span className="rounded-full border border-[#386BFF]/30 bg-[#111B38] px-2.5 py-0.5 font-mono text-[10px] text-[#94A3C8]">
            {token.slice(0, 10) || 'token'}
          </span>
        </header>

        <BackendConnectionBanner />

        {loading ? (
          <LoadingState
            title="Loading Clarification Questions…"
            description="Fetching pending project questions for your review."
          />
        ) : error ? (
          <ErrorState
            message={error.message}
            missingCapability={error.missingCapability}
            onRetry={() => void fetchLink()}
          />
        ) : !clarityLink ? (
          <EmptyState
            title="Clarity Session Not Found"
            description="No clarification session was returned for this link token."
          />
        ) : (
          <>
            <div className="px-1">
              <h1 className="text-2xl font-bold text-[#F5F7FF]">
                {clarityLink.projectTitle || 'Project Scope Clarification'}
              </h1>
              <p className="mt-1 text-sm text-[#94A3C8]">
                Please answer the items below so your project brief can be finalized without
                guesswork.
              </p>
            </div>

            <ClientClarificationForm
              clarityLink={clarityLink}
              isSubmitting={submitting}
              onSubmitAnswers={handleSubmitAnswers}
            />
          </>
        )}
      </div>
    </div>
  )
}
