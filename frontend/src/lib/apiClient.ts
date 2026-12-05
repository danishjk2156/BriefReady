import type {
  AuditRequestPayload,
  BriefDetail,
  ClarityLinkCreateResponse,
  ClaritySessionResponse,
  ClaritySubmitAnswer,
  ClaritySubmitResponse,
  PatchBriefPayload,
  ScopeCheckResponse,
  SpeechTranscribeResponse,
} from '@/types/brief'

export class ApiClientError extends Error {
  public readonly status: number
  public readonly code: string
  public readonly retryAfterSeconds?: number
  public readonly endpoint: string

  constructor(params: {
    status: number
    code: string
    message: string
    endpoint: string
    retryAfterSeconds?: number
  }) {
    super(params.message)
    this.name = 'ApiClientError'
    this.status = params.status
    this.code = params.code
    this.endpoint = params.endpoint
    this.retryAfterSeconds = params.retryAfterSeconds
  }
}

export function getApiBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : ''
}

export function isApiConfigured(): boolean {
  return getApiBaseUrl().length > 0
}

async function requestJson<T>(
  endpoint: string,
  options: RequestInit & { isMultipart?: boolean } = {}
): Promise<T> {
  const baseUrl = getApiBaseUrl()
  if (!baseUrl) {
    throw new ApiClientError({
      status: 503,
      code: 'BACKEND_NOT_CONFIGURED',
      endpoint,
      message: `Backend endpoint ${endpoint} is unavailable because NEXT_PUBLIC_API_BASE_URL is not configured.`,
    })
  }

  const { isMultipart, ...fetchOptions } = options
  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`

  const headers = new Headers(fetchOptions.headers)
  if (!isMultipart && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(url, {
      ...fetchOptions,
      credentials: 'include',
      headers,
    })
  } catch {
    throw new ApiClientError({
      status: 0,
      code: 'NETWORK_ERROR',
      endpoint,
      message: `Unable to reach backend endpoint (${endpoint}). Verify the backend server is running.`,
    })
  }

  if (!response.ok) {
    let payload: Record<string, unknown> | null = null
    try {
      payload = (await response.json()) as Record<string, unknown>
    } catch {
      payload = null
    }

    const retryHeader = response.headers.get('Retry-After')
    const retryAfterSeconds = retryHeader ? Number.parseInt(retryHeader, 10) : undefined

    const serverMsg =
      (payload && typeof payload.message === 'string' && payload.message) ||
      (payload && typeof payload.error === 'string' && payload.error)

    const fallbackMsg =
      response.status === 410
        ? 'This Clarity Link has expired or been revoked.'
        : response.status === 429
          ? 'Too many requests. Please wait before retrying.'
          : response.status === 502 || response.status === 504
            ? 'Audit timed out while waiting for the AI response.'
            : response.status === 404
              ? 'Requested resource was not found.'
              : `Request to ${endpoint} failed with HTTP ${response.status}.`

    throw new ApiClientError({
      status: response.status,
      code:
        (payload && typeof payload.code === 'string' && payload.code) ||
        `HTTP_${response.status}`,
      endpoint,
      message: serverMsg || fallbackMsg,
      retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
    })
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

export const apiClient = {
  auditBrief(payload: AuditRequestPayload): Promise<BriefDetail> {
    return requestJson<BriefDetail>('/briefs/audit', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  transcribeSpeech(audioBlob: Blob, languageCode: string): Promise<SpeechTranscribeResponse> {
    const formData = new FormData()
    formData.append('audio', audioBlob, 'dictation.webm')
    formData.append('language', languageCode)

    return requestJson<SpeechTranscribeResponse>('/speech/transcribe', {
      method: 'POST',
      body: formData,
      isMultipart: true,
    })
  },

  getBrief(briefId: string): Promise<BriefDetail> {
    return requestJson<BriefDetail>(`/briefs/${encodeURIComponent(briefId)}`, {
      method: 'GET',
    })
  },

  patchBrief(briefId: string, payload: PatchBriefPayload): Promise<BriefDetail> {
    return requestJson<BriefDetail>(`/briefs/${encodeURIComponent(briefId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  },

  createClarityLink(briefId: string): Promise<ClarityLinkCreateResponse> {
    return requestJson<ClarityLinkCreateResponse>(
      `/briefs/${encodeURIComponent(briefId)}/clarity-link`,
      { method: 'POST' }
    )
  },

  lockBaseline(briefId: string): Promise<BriefDetail> {
    return requestJson<BriefDetail>(`/briefs/${encodeURIComponent(briefId)}/lock`, {
      method: 'POST',
    })
  },

  deleteBrief(briefId: string): Promise<void> {
    return requestJson<void>(`/briefs/${encodeURIComponent(briefId)}`, {
      method: 'DELETE',
    })
  },

  getClaritySession(token: string): Promise<ClaritySessionResponse> {
    return requestJson<ClaritySessionResponse>(`/clarity/${encodeURIComponent(token)}`, {
      method: 'GET',
    })
  },

  submitClarityAnswers(
    token: string,
    answers: ClaritySubmitAnswer[]
  ): Promise<ClaritySubmitResponse> {
    return requestJson<ClaritySubmitResponse>(`/clarity/${encodeURIComponent(token)}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    })
  },

  checkScopeCreep(briefId: string, newMessage: string): Promise<ScopeCheckResponse> {
    return requestJson<ScopeCheckResponse>(
      `/briefs/${encodeURIComponent(briefId)}/scope-check`,
      {
        method: 'POST',
        body: JSON.stringify({ newMessage }),
      }
    )
  },
}
