import { summarizeReadiness } from '@/lib/readiness';
import type {
  ActiveClarityLink,
  AttachmentExtractResponse,
  AuditRequestPayload,
  AuthMeResponse,
  AuthResponse,
  AuthSessionInfo,
  AuthUser,
  BackendHealthResponse,
  BriefDetail,
  BriefVersionDiff,
  BriefVersionSummary,
  ChangeOrderSubmitPayload,
  ClarityDraftState,
  ClarityLanguage,
  ClarityLinkHistoryItem,
  ClarityLinkLoadResponse,
  ClaritySubmitPayload,
  ClaritySubmitResponse,
  ClientQuestion,
  FollowUpResponse,
  PatchBriefPayload,
  ProjectCollaboratorsResponse,
  PublishChangeOrderPayload,
  PublishedChangeOrderLink,
  ProjectSummary,
  ProjectType,
  ReplySyncProposal,
  ScopeCheckResponse,
  ScopeReplyTone,
  SendWorkspaceMessageResponse,
  WorkspaceChat,
  WorkspaceMessage,
  WorkspaceProject,
} from '@/types/brief';

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || '/api').replace(/\/$/, '');
const IS_EXTERNAL_BACKEND = /^https?:\/\//i.test(API_BASE);
const BACKEND_ORIGIN = IS_EXTERNAL_BACKEND ? API_BASE.replace(/\/api$/i, '') : '';
const SESSION_STORAGE_KEY = 'br_session_token';
const SESSION_HEADER_NAME = 'X-BriefReady-Session';
const AUTH_STORAGE_KEY = 'br_auth_token';
const AUTH_HEADER_NAME = 'X-BriefReady-Auth';

function readStoredToken(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const token = window.localStorage.getItem(key);
    return token && token.trim().length > 0 ? token.trim() : null;
  } catch {
    return null;
  }
}

export function clearStoredAuthToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors in private browsing or restricted WebViews.
  }
}

function clearStoredSessionToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors in private browsing or restricted WebViews.
  }
}

function persistSessionToken(response: Response): void {
  if (typeof window === 'undefined') return;
  try {
    const sessionToken = response.headers.get(SESSION_HEADER_NAME);
    if (sessionToken !== null) {
      if (sessionToken.trim().length > 0) {
        window.localStorage.setItem(SESSION_STORAGE_KEY, sessionToken.trim());
      } else {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    }
    const authToken = response.headers.get(AUTH_HEADER_NAME);
    if (authToken !== null) {
      if (authToken.trim().length > 0) {
        window.localStorage.setItem(AUTH_STORAGE_KEY, authToken.trim());
      } else {
        window.localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage errors in private browsing or restricted WebViews.
  }
}

function withSessionHeader(initHeaders?: HeadersInit): Headers {
  const headers = new Headers(initHeaders);
  if (!headers.has(SESSION_HEADER_NAME)) {
    const sessionToken = readStoredToken(SESSION_STORAGE_KEY);
    if (sessionToken) {
      headers.set(SESSION_HEADER_NAME, sessionToken);
    }
  }
  if (!headers.has(AUTH_HEADER_NAME)) {
    const authToken = readStoredToken(AUTH_STORAGE_KEY);
    if (authToken) {
      headers.set(AUTH_HEADER_NAME, authToken);
    }
  }
  return headers;
}

export function getApiBaseUrl(): string {
  return API_BASE;
}

export function getAuthTransportHeaders(): Record<string, string> {
  const result: Record<string, string> = {};
  const sessionToken = readStoredToken(SESSION_STORAGE_KEY);
  if (sessionToken) result[SESSION_HEADER_NAME] = sessionToken;
  const authToken = readStoredToken(AUTH_STORAGE_KEY);
  if (authToken) result[AUTH_HEADER_NAME] = authToken;
  return result;
}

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
  if (typeof record.error === 'string' && record.error.trim()) {
    return { message: record.error.trim() };
  }
  if (record.error && typeof record.error === 'object') {
    const nested = record.error as Record<string, unknown>;
    return {
      message:
        typeof nested.message === 'string' && nested.message.trim()
          ? nested.message.trim()
          : fallback,
      code: typeof nested.code === 'string' ? nested.code : undefined,
    };
  }
  if (typeof record.message === 'string' && record.message.trim()) {
    return { message: record.message.trim() };
  }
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
  const collisions = Array.isArray(raw.collisions) ? raw.collisions : [];
  const readiness = summarizeReadiness(items, collisions, raw.readinessBreakdown);
  return {
    id: raw.id,
    title: raw.title ?? 'Untitled Scope Brief',
    rawMessage: raw.rawMessage ?? '',
    detectedLanguage: raw.detectedLanguage ?? 'en',
    outputLanguage: raw.outputLanguage ?? 'en',
    analysisEngine: raw.analysisEngine ?? (IS_EXTERNAL_BACKEND ? 'adaption' : 'rules'),
    readinessScore:
      typeof raw.readinessScore === 'number' ? raw.readinessScore : readiness.score,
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
    rubricCoverage: raw.rubricCoverage,
    collisions,
    explicitExclusions: Array.isArray(raw.explicitExclusions) ? raw.explicitExclusions : [],
    acceptanceCriteria: Array.isArray(raw.acceptanceCriteria) ? raw.acceptanceCriteria : [],
    readinessBreakdown: raw.readinessBreakdown,
    clarityDraft: raw.clarityDraft ?? null,
    activeClarityLink: raw.activeClarityLink ?? null,
    clarityReceipt: Array.isArray(raw.clarityReceipt) ? raw.clarityReceipt : [],
    events: Array.isArray(raw.events) ? raw.events : undefined,
    provenanceLogs: Array.isArray(raw.provenanceLogs) ? raw.provenanceLogs : undefined,
    scopeChecks: Array.isArray(raw.scopeChecks) ? raw.scopeChecks : [],
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  const headers = withSessionHeader(init?.headers);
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

  persistSessionToken(response);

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

    if (response.status === 401 && code === 'AUTH_REQUIRED') {
      clearStoredAuthToken();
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
        headers: withSessionHeader({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body,
      });
    } catch {
      throw new ApiError(
        `Could not connect to streaming audit endpoint at ${BACKEND_ORIGIN}.`,
        504
      );
    }

    persistSessionToken(response);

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
      const retryHeader = response.headers.get('Retry-After');
      const retryAfterSeconds = retryHeader ? Number.parseInt(retryHeader, 10) : undefined;
      throw new ApiError(
        message,
        response.status,
        Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
        undefined,
        code
      );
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
          return {
            ...item,
            confirmationState: 'UNDECIDED' as const,
            provenance: {
              source: 'Manual Edit' as const,
              timestamp: now,
            },
          };
        }
        if (asAssumption) {
          return {
            ...item,
            value: value.trim(),
            tier: 'UNCLEAR' as const,
            confirmationState: 'FREELANCER_ASSUMPTION' as const,
            provenance: {
              source: 'Freelancer Draft' as const,
              timestamp: now,
            },
          };
        }
        const nextTier =
          tier ?? (value.trim().toLowerCase() !== 'to be confirmed' ? ('CONFIRMED' as const) : item.tier);
        return {
          ...item,
          value: value.trim(),
          tier: nextTier,
          confirmationState:
            nextTier === 'CONFIRMED' ? ('CLIENT_CONFIRMED' as const) : item.confirmationState,
          provenance: {
            source: 'Manual Edit' as const,
            timestamp: now,
          },
        };
      });

      const nextQuestions = leaveUndecided
        ? base.questions.map((q) => (q.itemId === itemId ? { ...q, deferred: true } : q))
        : asAssumption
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
        collisions: payload.collisions,
        explicitExclusions: payload.explicitExclusions,
        acceptanceCriteria: payload.acceptanceCriteria,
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

  draftClarityLink(id: string): Promise<ClarityDraftState> {
    return request<ClarityDraftState>(`/briefs/${encodeURIComponent(id)}/clarity/draft`, {
      method: 'POST',
    });
  },

  publishClarityLink(id: string, questions?: ClientQuestion[]): Promise<ActiveClarityLink> {
    return request<ActiveClarityLink>(`/briefs/${encodeURIComponent(id)}/clarity/publish`, {
      method: 'PATCH',
      body: JSON.stringify(questions ? { questions } : {}),
    });
  },

  syncClientReply(id: string, replyText: string): Promise<ReplySyncProposal> {
    return request<ReplySyncProposal>(`/briefs/${encodeURIComponent(id)}/sync-reply`, {
      method: 'POST',
      body: JSON.stringify({ replyText }),
    });
  },

  async lockBrief(
    id: string,
    options?: { waiveCritical?: boolean; waiverReason?: string }
  ): Promise<BriefDetail> {
    const raw = await request<BriefDetail>(`/briefs/${encodeURIComponent(id)}/lock`, {
      method: 'POST',
      body: options ? JSON.stringify(options) : undefined,
    });
    return normalizeBriefDetail(raw);
  },

  checkScopeCreep(
    id: string,
    newMessage: string,
    tone: ScopeReplyTone = 'collaborative'
  ): Promise<ScopeCheckResponse> {
    return request<ScopeCheckResponse>(`/briefs/${encodeURIComponent(id)}/scope-check`, {
      method: 'POST',
      body: JSON.stringify({ newMessage, tone }),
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
    payload: ClaritySubmitPayload | ChangeOrderSubmitPayload
  ): Promise<ClaritySubmitResponse> {
    return request<ClaritySubmitResponse>(`/clarity/${encodeURIComponent(token)}/submit`, {
      method: 'POST',
      headers: { 'Idempotency-Key': generateIdempotencyKey() },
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

  extractAttachments(files: File[], contextText?: string): Promise<AttachmentExtractResponse> {
    const formData = new FormData();
    if (contextText && contextText.trim().length > 0) {
      formData.append('context', contextText.trim());
    }
    for (const file of files) {
      formData.append('files', file, file.name);
    }
    return request<AttachmentExtractResponse>('/attachments/extract', {
      method: 'POST',
      body: formData,
    });
  },

  async listProjects(): Promise<ProjectSummary[]> {
    const res = await request<{ projects: ProjectSummary[] }>('/projects', {
      method: 'GET',
      cache: 'no-store',
    });
    return res.projects ?? [];
  },

  createProject(payload?: {
    title?: string;
    outputLanguage?: ClarityLanguage;
    initialChatTitle?: string;
  }): Promise<WorkspaceProject> {
    return request<WorkspaceProject>('/projects', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    });
  },

  getProject(projectId: string): Promise<WorkspaceProject> {
    return request<WorkspaceProject>(`/projects/${encodeURIComponent(projectId)}`, {
      method: 'GET',
      cache: 'no-store',
    });
  },

  patchProject(
    projectId: string,
    patch: {
      expectedVersion?: number;
      title?: string;
      outputLanguage?: ClarityLanguage;
      projectType?: ProjectType;
      items?: BriefDetail['items'];
      checklist?: BriefDetail['checklist'];
      questions?: BriefDetail['questions'];
      explicitExclusions?: BriefDetail['explicitExclusions'];
      acceptanceCriteria?: BriefDetail['acceptanceCriteria'];
      collisions?: BriefDetail['collisions'];
    }
  ): Promise<WorkspaceProject> {
    return request<WorkspaceProject>(`/projects/${encodeURIComponent(projectId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteProject(projectId: string): Promise<void> {
    return request<void>(`/projects/${encodeURIComponent(projectId)}`, {
      method: 'DELETE',
    });
  },

  createProjectChat(projectId: string, title?: string): Promise<WorkspaceChat> {
    return request<WorkspaceChat>(`/projects/${encodeURIComponent(projectId)}/chats`, {
      method: 'POST',
      body: JSON.stringify(title ? { title } : {}),
    });
  },

  async listChatMessages(projectId: string, chatId: string): Promise<WorkspaceMessage[]> {
    const res = await request<{ messages: WorkspaceMessage[] }>(
      `/projects/${encodeURIComponent(projectId)}/chats/${encodeURIComponent(chatId)}/messages`,
      { method: 'GET', cache: 'no-store' }
    );
    return res.messages ?? [];
  },

  sendProjectChatMessage(
    projectId: string,
    chatId: string,
    payload: {
      content: string;
      sourceType?: 'paste' | 'dictate' | 'ocr' | 'instruction' | 'clarity_sync';
      outputLanguage?: ClarityLanguage;
      tone?: ScopeReplyTone;
      applyChangeOrder?: boolean;
      attachments?: Array<{
        name: string;
        mimeType: string;
        previewDataUrl?: string;
        isImage?: boolean;
      }>;
    }
  ): Promise<SendWorkspaceMessageResponse> {
    return request<SendWorkspaceMessageResponse>(
      `/projects/${encodeURIComponent(projectId)}/chats/${encodeURIComponent(chatId)}/message`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': generateIdempotencyKey() },
        body: JSON.stringify(payload),
      }
    );
  },

  lockProject(
    projectId: string,
    options?: { waiveCritical?: boolean; waiverReason?: string }
  ): Promise<WorkspaceProject> {
    return request<WorkspaceProject>(`/projects/${encodeURIComponent(projectId)}/lock`, {
      method: 'POST',
      body: options ? JSON.stringify(options) : undefined,
    });
  },

  publishProjectClarityLink(
    projectId: string,
    questions?: BriefDetail['questions'],
    options?: { revokePreviousActive?: boolean; label?: string }
  ): Promise<ActiveClarityLink & { whatsAppInviteText?: string }> {
    return request<ActiveClarityLink & { whatsAppInviteText?: string }>(
      `/projects/${encodeURIComponent(projectId)}/clarity/publish`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': generateIdempotencyKey() },
        body: JSON.stringify({
          ...(questions && questions.length > 0 ? { questions } : {}),
          ...(options?.revokePreviousActive !== undefined
            ? { revokePreviousActive: options.revokePreviousActive }
            : {}),
          ...(options?.label ? { label: options.label } : {}),
        }),
      }
    );
  },

  async listProjectClarityLinks(projectId: string): Promise<ClarityLinkHistoryItem[]> {
    const res = await request<{ links: ClarityLinkHistoryItem[] }>(
      `/projects/${encodeURIComponent(projectId)}/clarity/links`,
      { method: 'GET', cache: 'no-store' }
    );
    return res.links ?? [];
  },

  async revokeProjectClarityLink(
    projectId: string,
    linkId: string
  ): Promise<ClarityLinkHistoryItem> {
    const res = await request<{ link: ClarityLinkHistoryItem }>(
      `/projects/${encodeURIComponent(projectId)}/clarity/${encodeURIComponent(linkId)}/revoke`,
      { method: 'POST' }
    );
    return res.link;
  },

  async listProjectVersions(projectId: string): Promise<BriefVersionSummary[]> {
    const res = await request<BriefVersionSummary[] | { versions: BriefVersionSummary[] }>(
      `/projects/${encodeURIComponent(projectId)}/versions`,
      { method: 'GET', cache: 'no-store' }
    );
    return Array.isArray(res) ? res : (res?.versions ?? []);
  },

  compareProjectVersions(
    projectId: string,
    from: number,
    to: number
  ): Promise<BriefVersionDiff> {
    return request<BriefVersionDiff>(
      `/projects/${encodeURIComponent(projectId)}/versions/compare?from=${from}&to=${to}`,
      { method: 'GET', cache: 'no-store' }
    );
  },

  rollbackProjectVersion(projectId: string, version: number): Promise<WorkspaceProject> {
    return request<WorkspaceProject | { project: WorkspaceProject }>(
      `/projects/${encodeURIComponent(projectId)}/versions/${version}/rollback`,
      { method: 'POST' }
    ).then((res) => ('project' in res ? res.project : res));
  },

  publishChangeOrder(
    projectId: string,
    payload: PublishChangeOrderPayload
  ): Promise<PublishedChangeOrderLink> {
    return request<PublishedChangeOrderLink>(
      `/projects/${encodeURIComponent(projectId)}/change-orders/publish`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': generateIdempotencyKey() },
        body: JSON.stringify(payload),
      }
    );
  },

  publishChangeOrderLink(
    projectId: string,
    payload: PublishChangeOrderPayload
  ): Promise<PublishedChangeOrderLink> {
    return this.publishChangeOrder(projectId, payload);
  },

  createCollaboratorInvite(
    projectId: string,
    role: 'editor' | 'viewer' = 'editor'
  ): Promise<{ token: string; url: string; expiresAt: string; role?: 'editor' | 'viewer' }> {
    return request<{ token: string; url: string; expiresAt: string; role?: 'editor' | 'viewer' }>(
      `/projects/${encodeURIComponent(projectId)}/collaborators/invite`,
      {
        method: 'POST',
        body: JSON.stringify({ role }),
      }
    );
  },

  joinProjectByInviteToken(token: string): Promise<WorkspaceProject> {
    return request<{ project: WorkspaceProject }>(
      `/projects/join/${encodeURIComponent(token)}`,
      { method: 'POST' }
    ).then((r) => r.project);
  },

  listProjectCollaborators(projectId: string): Promise<ProjectCollaboratorsResponse> {
    return request<ProjectCollaboratorsResponse>(
      `/projects/${encodeURIComponent(projectId)}/collaborators`,
      { method: 'GET', cache: 'no-store' }
    );
  },

  removeProjectCollaborator(projectId: string, userId: string): Promise<void> {
    return request<void>(
      `/projects/${encodeURIComponent(projectId)}/collaborators/${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
  },

  register(email: string, password: string, name: string): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    });
  },

  login(email: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  async logout(): Promise<void> {
    try {
      await request<void>('/auth/logout', { method: 'POST' });
    } finally {
      clearStoredAuthToken();
      clearStoredSessionToken();
    }
  },

  async logoutAll(): Promise<void> {
    try {
      await request<void>('/auth/logout-all', { method: 'POST' });
    } finally {
      clearStoredAuthToken();
      clearStoredSessionToken();
    }
  },

  changePassword(currentPassword: string, newPassword: string): Promise<{ ok: boolean; tokenVersion?: number }> {
    return request<{ ok: boolean; tokenVersion?: number }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  listSessions(): Promise<{ sessions: AuthSessionInfo[]; currentSessionId: string | null }> {
    return request<{ sessions: AuthSessionInfo[]; currentSessionId: string | null }>('/auth/sessions', {
      method: 'GET',
      cache: 'no-store',
    });
  },

  async getMe(): Promise<AuthUser | null> {
    const res = await request<AuthMeResponse>('/auth/me', {
      method: 'GET',
      cache: 'no-store',
    });
    return res.user ?? null;
  },

  async downloadProjectDocx(projectId: string, fallbackSlug = 'BriefReady_Scope'): Promise<void> {
    const url = `${API_BASE}/projects/${encodeURIComponent(projectId)}/export/docx`;
    const response = await fetch(url, {
      method: 'GET',
      headers: withSessionHeader(),
      credentials: 'include',
    });
    persistSessionToken(response);
    if (!response.ok) {
      throw new ApiError('Could not compile .docx export.', response.status, undefined, undefined, 'DOCX_EXPORT_FAILED');
    }
    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') ?? '';
    const match = /filename="([^"]+)"/.exec(disposition);
    const filename = match?.[1] ?? `${fallbackSlug}.docx`;

    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objectUrl);
  },

  async getProjectSyncCursor(
    projectId: string,
    etag?: string | null
  ): Promise<{
    notModified: boolean;
    etag: string | null;
    cursor: {
      version: number;
      status: 'draft' | 'locked';
      updatedAt: string;
      latestMessageId: string | null;
      collaboratorCount: number;
      activeClarityCount: number;
    } | null;
  }> {
    const headers = withSessionHeader();
    if (etag) {
      headers.set('If-None-Match', etag);
    }
    const response = await fetch(
      `${API_BASE}/projects/${encodeURIComponent(projectId)}/sync-cursor`,
      {
        method: 'GET',
        headers,
        credentials: 'include',
        cache: 'no-store',
      }
    );
    persistSessionToken(response);
    const nextEtag = response.headers.get('ETag') ?? etag ?? null;
    if (response.status === 304) {
      return { notModified: true, etag: nextEtag, cursor: null };
    }
    if (!response.ok) {
      throw new ApiError(`Sync cursor failed (${response.status})`, response.status);
    }
    const cursor = (await response.json()) as {
      version: number;
      status: 'draft' | 'locked';
      updatedAt: string;
      latestMessageId: string | null;
      collaboratorCount: number;
      activeClarityCount: number;
    };
    return { notModified: false, etag: nextEtag, cursor };
  },
};

export function workspaceProjectToBriefDetail(project: WorkspaceProject): BriefDetail {
  return normalizeBriefDetail({
    id: project.id,
    title: project.title,
    rawMessage: project.rawMessage,
    detectedLanguage: 'en',
    outputLanguage: project.outputLanguage,
    isLocked: project.status === 'locked' || Boolean(project.briefData.isLocked),
    lockedAt: project.briefData.lockedAt ?? null,
    items: project.briefData.items,
    vagueTerms: project.briefData.vagueTerms,
    unsettledDecisions: project.briefData.unsettledDecisions,
    checklist: project.briefData.checklist,
    questions: project.briefData.questions,
    rubricCoverage: project.briefData.rubricCoverage,
    collisions: project.briefData.collisions,
    explicitExclusions: project.briefData.explicitExclusions,
    acceptanceCriteria: project.briefData.acceptanceCriteria,
    readinessBreakdown: project.briefData.readinessBreakdown,
    clarityDraft: project.briefData.clarityDraft,
    activeClarityLink: project.activeClarityLink,
    clarityReceipt: project.clarityReceipt,
    provenanceLogs: project.provenanceLogs,
    scopeChecks: project.briefData.scopeChecks,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  });
}
