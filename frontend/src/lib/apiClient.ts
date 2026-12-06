import { summarizeReadiness } from '@/lib/readiness';
import type {
  ActiveClarityLink,
  AttachmentExtractResponse,
  AuditRequestPayload,
  BackendHealthResponse,
  BriefDetail,
  ClarityLanguage,
  ClarityLinkLoadResponse,
  ClaritySubmitPayload,
  ClaritySubmitResponse,
  FollowUpResponse,
  PatchBriefPayload,
  ScopeCheckResponse,
} from '@/types/brief';

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || '/api').replace(/\/$/, '');
const IS_EXTERNAL_BACKEND = /^https?:\/\//i.test(API_BASE);
const BACKEND_ORIGIN = IS_EXTERNAL_BACKEND ? API_BASE.replace(/\/api$/i, '') : '';

export class ApiError extends Error {
  status: number;
  code?: string;
  retryAfterSeconds?: number;
  details?: unknown;

  constructor(
    message: string,
    status: number,
    retryAfterSeconds?: number,
    details?: unknown,
    code?: string
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
    this.details = details;
  }
}

function extractErrorMessage(data: unknown, fallback: string): { message: string; code?: string } {
  if (!data || typeof data !== 'object') return { message: fallback };
  const record = data as Record<string, unknown>;
  if (typeof record.error === 'string') return { message: record.error };
  if (record.error && typeof record.error === 'object') {
    const nested = record.error as Record<string, unknown>;
    return {
      message: typeof nested.message === 'string' ? nested.message : fallback,
      code: typeof nested.code === 'string' ? nested.code : undefined,
    };
  }
  if (typeof record.message === 'string') return { message: record.message };
  return { message: fallback };
}

function normalizeOutputLanguage(lang: string): ClarityLanguage {
  if (lang === 'ta' || lang === 'hi' || lang === 'en') return lang;
  return 'en';
}

function normalizeInputMethod(
  method: AuditRequestPayload['inputMethod']
): 'paste' | 'voice' | 'attachment' {
  if (method === 'voice' || method === 'attachment') return method;
  return 'paste';
}

function toSarvamLocale(languageCode: string): 'en-IN' | 'ta-IN' | 'hi-IN' {
  const lower = languageCode.toLowerCase();
  if (lower.startsWith('ta')) return 'ta-IN';
  if (lower.startsWith('hi')) return 'hi-IN';
  return 'en-IN';
}

/**
 * Normalizes BriefDetail responses from both the Express PostgreSQL backend
 * and the built-in Next.js fallback routes into one consistent frontend shape.
 */
export function normalizeBriefDetail(raw: Partial<BriefDetail> & { id: string }): BriefDetail {
  const items = Array.isArray(raw.items) ? raw.items : [];
  const readiness = summarizeReadiness(items);
  return {
    id: raw.id,
    title: raw.title ?? 'Untitled Scope Brief',
    rawMessage: raw.rawMessage ?? '',
    detectedLanguage: raw.detectedLanguage ?? 'en',
    outputLanguage: raw.outputLanguage ?? 'en',
    analysisEngine: raw.analysisEngine ?? (IS_EXTERNAL_BACKEND ? 'adaption' : 'rules'),
    readinessScore: typeof raw.readinessScore === 'number' ? raw.readinessScore : readiness.score,
    isLocked: Boolean(raw.isLocked),
    lockedAt: raw.lockedAt ?? null,
    items,
    vagueTerms: Array.isArray(raw.vagueTerms) ? raw.vagueTerms : [],
    unsettledDecisions: Array.isArray(raw.unsettledDecisions) ? raw.unsettledDecisions : [],
    checklist: Array.isArray(raw.checklist) ? raw.checklist : [],
    questions: Array.isArray(raw.questions)
      ? raw.questions.map((q) => ({
          ...q,
          options: q.options ?? undefined,
        }))
      : [],
    activeClarityLink: raw.activeClarityLink ?? null,
    clarityReceipt: Array.isArray(raw.clarityReceipt) ? raw.clarityReceipt : [],
    events: Array.isArray(raw.events) ? raw.events : undefined,
    provenanceLogs: Array.isArray(raw.provenanceLogs) ? raw.provenanceLogs : undefined,
    scopeChecks: Array.isArray(raw.scopeChecks) ? raw.scopeChecks : [],
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  const headers = new Headers(init?.headers);
  if (!(init?.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(
      IS_EXTERNAL_BACKEND
        ? `Could not reach BriefReady backend at ${BACKEND_ORIGIN}. Ensure the backend server is running.`
        : 'Network request failed. Please check your connection and try again.',
      504
    );
  }

  if (!response.ok) {
    const retryHeader = response.headers.get('Retry-After');
    const retryAfterSeconds = retryHeader ? Number.parseInt(retryHeader, 10) : undefined;
    let message = `Request failed (${response.status})`;
    let code: string | undefined;
    let details: unknown;

    try {
      const data = await response.json();
      const extracted = extractErrorMessage(data, message);
      message = extracted.message;
      code = extracted.code;
      details = data;
    } catch {
      // ignore non-json error bodies
    }

    throw new ApiError(
      message,
      response.status,
      Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
      details,
      code
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const apiClient = {
  apiBaseUrl: API_BASE,
  isExternalBackend: IS_EXTERNAL_BACKEND,

  async checkHealth(): Promise<BackendHealthResponse | null> {
    if (!IS_EXTERNAL_BACKEND) {
      return { status: 'ok', service: 'nextjs-local-api', phase: 4 };
    }
    try {
      const res = await fetch(`${BACKEND_ORIGIN}/health`, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'include',
      });
      if (!res.ok) return null;
      return (await res.json()) as BackendHealthResponse;
    } catch {
      return null;
    }
  },

  async listBriefs(): Promise<{ briefs: BriefDetail[] }> {
    const data = await request<{ briefs: BriefDetail[] }>('/briefs', {
      method: 'GET',
      cache: 'no-store',
    });
    return {
      briefs: (data.briefs ?? []).map((b) => normalizeBriefDetail(b)),
    };
  },

  async createAudit(payload: AuditRequestPayload): Promise<BriefDetail> {
    const normalizedPayload = IS_EXTERNAL_BACKEND
      ? {
          rawMessage: payload.rawMessage,
          sourceLanguage: payload.sourceLanguage || 'auto',
          outputLanguage: normalizeOutputLanguage(payload.outputLanguage),
          inputMethod: normalizeInputMethod(payload.inputMethod),
        }
      : payload;

    const raw = await request<BriefDetail>('/briefs/audit', {
      method: 'POST',
      body: JSON.stringify(normalizedPayload),
    });
    return normalizeBriefDetail(raw);
  },

  /**
   * Streams live audit output via Server-Sent Events (`POST /api/briefs/audit/stream`).
   * Emits `onChunk(delta)` as tokens arrive and resolves with the verified `BriefDetail`.
   * Falls back seamlessly to `createAudit` if the server does not expose SSE streaming.
   */
  async createAuditStream(
    payload: AuditRequestPayload,
    onChunk?: (delta: string) => void
  ): Promise<BriefDetail> {
    if (!IS_EXTERNAL_BACKEND) {
      return this.createAudit(payload);
    }

    const url = `${API_BASE}/briefs/audit/stream`;
    const body = JSON.stringify({
      rawMessage: payload.rawMessage,
      sourceLanguage: payload.sourceLanguage || 'auto',
      outputLanguage: normalizeOutputLanguage(payload.outputLanguage),
      inputMethod: normalizeInputMethod(payload.inputMethod),
    });

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body,
      });
    } catch {
      throw new ApiError(
        `Could not connect to streaming audit endpoint at ${BACKEND_ORIGIN}.`,
        504
      );
    }

    if (!response.ok) {
      let message = `Audit stream failed (${response.status})`;
      let code: string | undefined;
      try {
        const data = await response.json();
        const extracted = extractErrorMessage(data, message);
        message = extracted.message;
        code = extracted.code;
      } catch {
        // ignore non-json error bodies
      }
      throw new ApiError(message, response.status, undefined, undefined, code);
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream') || !response.body) {
      const json = (await response.json()) as BriefDetail;
      return normalizeBriefDetail(json);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let verifiedBrief: BriefDetail | null = null;
    let streamError: ApiError | null = null;

    const handleBlock = (rawBlock: string) => {
      const lines = rawBlock.split(/\r?\n/);
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of lines) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
      }
      if (dataLines.length === 0) return;
      const jsonText = dataLines.join('\n');
      try {
        const parsed = JSON.parse(jsonText);
        if (eventName === 'chunk' && typeof parsed?.text === 'string') {
          onChunk?.(parsed.text);
        } else if (eventName === 'verified' && parsed?.id) {
          verifiedBrief = normalizeBriefDetail(parsed as BriefDetail);
        } else if (eventName === 'error') {
          const extracted = extractErrorMessage(parsed, 'Streaming audit failed.');
          streamError = new ApiError(extracted.message, 502, undefined, parsed, extracted.code);
        }
      } catch {
        // ignore partial non-json comments
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? '';
      for (const block of blocks) {
        if (block.trim()) handleBlock(block);
      }
    }
    if (buffer.trim()) handleBlock(buffer);

    if (streamError) throw streamError;
    if (!verifiedBrief) {
      throw new ApiError('Audit stream closed before verified brief arrived.', 502);
    }
    return verifiedBrief;
  },

  async getBrief(id: string): Promise<BriefDetail> {
    const raw = await request<BriefDetail>(`/briefs/${encodeURIComponent(id)}`, {
      method: 'GET',
      cache: 'no-store',
    });
    return normalizeBriefDetail(raw);
  },

  async patchBrief(
    id: string,
    payload: PatchBriefPayload,
    currentBrief?: BriefDetail
  ): Promise<BriefDetail> {
    let bodyPayload: PatchBriefPayload = payload;

    // Express backend expects full `items` / `questions` arrays rather than `itemEdit`.
    if (IS_EXTERNAL_BACKEND && payload.itemEdit) {
      const base = currentBrief ?? (await this.getBrief(id));
      const { itemId, value, tier, asAssumption, leaveUndecided } = payload.itemEdit;
      const now = new Date().toISOString();

      const nextItems = base.items.map((item) => {
        if (item.id !== itemId) return item;
        if (leaveUndecided) {
          return { ...item };
        }
        const nextTier = asAssumption
          ? ('UNCLEAR' as const)
          : tier ?? (value.trim().toLowerCase() !== 'to be confirmed' ? ('CONFIRMED' as const) : item.tier);
        return {
          ...item,
          value: value.trim(),
          tier: nextTier,
          provenance: {
            source: 'Manual Edit' as const,
            timestamp: now,
          },
        };
      });

      const nextQuestions = leaveUndecided
        ? base.questions
        : base.questions.filter((q) => q.itemId !== itemId);

      const nextDecisions =
        asAssumption || leaveUndecided
          ? base.unsettledDecisions
          : base.unsettledDecisions.filter((d) => d.relatedItemId !== itemId);

      bodyPayload = {
        title: payload.title,
        items: nextItems,
        questions: nextQuestions,
        unsettledDecisions: nextDecisions,
        checklist: payload.checklist,
      };
    }

    const raw = await request<BriefDetail>(`/briefs/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(bodyPayload),
    });
    return normalizeBriefDetail(raw);
  },

  deleteBrief(id: string): Promise<{ deleted: boolean } | undefined> {
    return request<{ deleted: boolean } | undefined>(`/briefs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  generateClarityLink(id: string): Promise<ActiveClarityLink> {
    return request<ActiveClarityLink>(`/briefs/${encodeURIComponent(id)}/clarity-link`, {
      method: 'POST',
    });
  },

  async lockBrief(id: string): Promise<BriefDetail> {
    const raw = await request<BriefDetail>(`/briefs/${encodeURIComponent(id)}/lock`, {
      method: 'POST',
    });
    return normalizeBriefDetail(raw);
  },

  checkScopeCreep(id: string, newMessage: string): Promise<ScopeCheckResponse> {
    return request<ScopeCheckResponse>(`/briefs/${encodeURIComponent(id)}/scope-check`, {
      method: 'POST',
      body: JSON.stringify({ newMessage }),
    });
  },

  getScopeChecks(id: string): Promise<{ scopeChecks: ScopeCheckResponse[] }> {
    return request<{ scopeChecks: ScopeCheckResponse[] }>(
      `/briefs/${encodeURIComponent(id)}/scope-checks`,
      {
        method: 'GET',
        cache: 'no-store',
      }
    );
  },

  requestFollowUps(id: string, itemId: string, answer: string): Promise<FollowUpResponse> {
    return request<FollowUpResponse>(`/briefs/${encodeURIComponent(id)}/followups`, {
      method: 'POST',
      body: JSON.stringify({ itemId, answer }),
    });
  },

  getClarityLink(token: string): Promise<ClarityLinkLoadResponse> {
    return request<ClarityLinkLoadResponse>(`/clarity/${encodeURIComponent(token)}`, {
      method: 'GET',
      cache: 'no-store',
    });
  },

  submitClarityLink(
    token: string,
    payload: ClaritySubmitPayload
  ): Promise<ClaritySubmitResponse> {
    return request<ClaritySubmitResponse>(`/clarity/${encodeURIComponent(token)}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  transcribeAudio(
    audioBlob: Blob,
    languageCode: string
  ): Promise<{ transcript: string; detectedLanguage?: string }> {
    const formData = new FormData();
    formData.append('audio', audioBlob, 'dictation.webm');
    formData.append('languageCode', toSarvamLocale(languageCode));
    return request<{ transcript: string; detectedLanguage?: string }>('/speech/transcribe', {
      method: 'POST',
      body: formData,
    });
  },

  extractAttachments(files: File[]): Promise<AttachmentExtractResponse> {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file, file.name);
    }
    return request<AttachmentExtractResponse>('/attachments/extract', {
      method: 'POST',
      body: formData,
    });
  },
};
