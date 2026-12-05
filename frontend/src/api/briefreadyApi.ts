import type {
  BaselineSnapshot,
  ClarityAnswerSubmission,
  ClarityLinkInfo,
  DeliverableItem,
  ProjectBrief,
  RequirementItem,
  ScopeCreepAnalysis,
} from '../types/briefready'
import { apiRequest } from './client'

/**
 * Isolated backend integration contract map.
 * NOTE: The repository backend/ folder currently contains no implemented routes.
 * Update paths/payloads here once backend API contracts are finalized.
 */
export const BACKEND_CAPABILITIES = {
  ANALYSE_REQUEST: 'AI Three-Tier Audit (Gemini Request Analysis)',
  GET_BRIEF: 'Fetch Project Brief',
  UPDATE_REQUIREMENT: 'Update Requirement Card',
  UPDATE_DELIVERABLE: 'Update Deliverable Checklist',
  GENERATE_CLARITY_LINK: 'Generate Interactive Clarity Link',
  GET_CLARITY_LINK_BY_TOKEN: 'Fetch Client Clarification Questions (/c/:token)',
  SUBMIT_CLARITY_ANSWERS: 'Submit Client Clarification Answers (/c/:token)',
  LOCK_BASELINE: 'Persist Project Baseline Lock & Snapshot',
  GET_BASELINE_SNAPSHOT: 'Fetch Locked Baseline Snapshot',
  COMPARE_SCOPE_CREEP: 'Scope Creep Guard Comparison Against Locked Baseline',
} as const

const API_PATHS = {
  analyse: '/api/briefs/analyse',
  briefById: (briefId: string) => `/api/briefs/${encodeURIComponent(briefId)}`,
  requirementById: (briefId: string, reqId: string) =>
    `/api/briefs/${encodeURIComponent(briefId)}/requirements/${encodeURIComponent(reqId)}`,
  deliverableById: (briefId: string, delivId: string) =>
    `/api/briefs/${encodeURIComponent(briefId)}/deliverables/${encodeURIComponent(delivId)}`,
  clarityGenerate: (briefId: string) =>
    `/api/briefs/${encodeURIComponent(briefId)}/clarity-link`,
  clarityByToken: (token: string) => `/api/clarity/${encodeURIComponent(token)}`,
  claritySubmit: (token: string) => `/api/clarity/${encodeURIComponent(token)}/submit`,
  baselineLock: (briefId: string) => `/api/briefs/${encodeURIComponent(briefId)}/baseline/lock`,
  baselineSnapshot: (briefId: string) => `/api/briefs/${encodeURIComponent(briefId)}/baseline`,
  scopeCompare: (briefId: string) =>
    `/api/briefs/${encodeURIComponent(briefId)}/scope-creep/compare`,
}

export const briefreadyApi = {
  analyseClientRequest(originalMessage: string, title?: string): Promise<ProjectBrief> {
    return apiRequest<ProjectBrief>(API_PATHS.analyse, {
      method: 'POST',
      body: JSON.stringify({ originalMessage, title }),
      missingCapability: BACKEND_CAPABILITIES.ANALYSE_REQUEST,
    })
  },

  getBrief(briefId: string): Promise<ProjectBrief> {
    return apiRequest<ProjectBrief>(API_PATHS.briefById(briefId), {
      method: 'GET',
      missingCapability: BACKEND_CAPABILITIES.GET_BRIEF,
    })
  },

  updateRequirement(
    briefId: string,
    requirementId: string,
    patch: Partial<Pick<RequirementItem, 'title' | 'description' | 'tier'>>
  ): Promise<RequirementItem> {
    return apiRequest<RequirementItem>(API_PATHS.requirementById(briefId, requirementId), {
      method: 'PATCH',
      body: JSON.stringify(patch),
      missingCapability: BACKEND_CAPABILITIES.UPDATE_REQUIREMENT,
    })
  },

  updateDeliverable(
    briefId: string,
    deliverableId: string,
    patch: Partial<Pick<DeliverableItem, 'title' | 'completed'>>
  ): Promise<DeliverableItem> {
    return apiRequest<DeliverableItem>(API_PATHS.deliverableById(briefId, deliverableId), {
      method: 'PATCH',
      body: JSON.stringify(patch),
      missingCapability: BACKEND_CAPABILITIES.UPDATE_DELIVERABLE,
    })
  },

  generateClarityLink(briefId: string): Promise<ClarityLinkInfo> {
    return apiRequest<ClarityLinkInfo>(API_PATHS.clarityGenerate(briefId), {
      method: 'POST',
      missingCapability: BACKEND_CAPABILITIES.GENERATE_CLARITY_LINK,
    })
  },

  getClarityLinkByToken(token: string): Promise<ClarityLinkInfo> {
    return apiRequest<ClarityLinkInfo>(API_PATHS.clarityByToken(token), {
      method: 'GET',
      missingCapability: BACKEND_CAPABILITIES.GET_CLARITY_LINK_BY_TOKEN,
    })
  },

  submitClarityAnswers(
    token: string,
    answers: ClarityAnswerSubmission[]
  ): Promise<ClarityLinkInfo> {
    return apiRequest<ClarityLinkInfo>(API_PATHS.claritySubmit(token), {
      method: 'POST',
      body: JSON.stringify({ answers }),
      missingCapability: BACKEND_CAPABILITIES.SUBMIT_CLARITY_ANSWERS,
    })
  },

  lockBaseline(briefId: string): Promise<BaselineSnapshot> {
    return apiRequest<BaselineSnapshot>(API_PATHS.baselineLock(briefId), {
      method: 'POST',
      missingCapability: BACKEND_CAPABILITIES.LOCK_BASELINE,
    })
  },

  getBaselineSnapshot(briefId: string): Promise<BaselineSnapshot> {
    return apiRequest<BaselineSnapshot>(API_PATHS.baselineSnapshot(briefId), {
      method: 'GET',
      missingCapability: BACKEND_CAPABILITIES.GET_BASELINE_SNAPSHOT,
    })
  },

  compareScopeCreep(briefId: string, newRequestText: string): Promise<ScopeCreepAnalysis> {
    return apiRequest<ScopeCreepAnalysis>(API_PATHS.scopeCompare(briefId), {
      method: 'POST',
      body: JSON.stringify({ newRequestText }),
      missingCapability: BACKEND_CAPABILITIES.COMPARE_SCOPE_CREEP,
    })
  },
}
