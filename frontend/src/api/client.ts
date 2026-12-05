import type { ApiErrorDetail } from '../types/briefready'

export class BriefReadyApiError extends Error {
  public readonly status: number
  public readonly code: string
  public readonly missingCapability?: string
  public readonly details?: unknown

  constructor(detail: ApiErrorDetail) {
    super(detail.message)
    this.name = 'BriefReadyApiError'
    this.status = detail.status
    this.code = detail.code
    this.missingCapability = detail.missingCapability
    this.details = detail.details
  }
}

export function getApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE_URL
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : ''
}

export function isBackendConfigured(): boolean {
  return getApiBaseUrl().length > 0
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { missingCapability: string }
): Promise<T> {
  const baseUrl = getApiBaseUrl()
  const { missingCapability, ...fetchOptions } = options

  if (!baseUrl) {
    throw new BriefReadyApiError({
      status: 503,
      code: 'BACKEND_NOT_CONFIGURED',
      missingCapability,
      message: `Backend API is not connected (${missingCapability}). Set VITE_API_BASE_URL once the backend server is available.`,
    })
  }

  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`

  let response: Response
  try {
    response = await fetch(url, {
      ...fetchOptions,
      headers: {
        'Content-Type': 'application/json',
        ...(fetchOptions.headers ?? {}),
      },
    })
  } catch (err) {
    throw new BriefReadyApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      missingCapability,
      message: `Unable to reach backend endpoint (${path}) for ${missingCapability}.`,
      details: err,
    })
  }

  if (!response.ok) {
    let payload: Record<string, unknown> | null = null
    try {
      payload = (await response.json()) as Record<string, unknown>
    } catch {
      payload = null
    }

    const message =
      (payload && typeof payload.message === 'string' && payload.message) ||
      (payload && typeof payload.error === 'string' && payload.error) ||
      `Request to ${path} failed with HTTP ${response.status}.`

    throw new BriefReadyApiError({
      status: response.status,
      code:
        response.status === 404
          ? 'ENDPOINT_UNAVAILABLE'
          : (payload && typeof payload.code === 'string' && payload.code) || 'API_ERROR',
      missingCapability,
      message,
      details: payload,
    })
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}
