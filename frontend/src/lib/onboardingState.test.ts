import { describe, expect, it } from 'vitest';
import type { WorkspaceProject } from '@/types/brief';
import {
  deriveOnboardingProgress,
  isDemoProject,
  loadChecklistUiState,
  loadTourUiState,
  markDemoProject,
  resetOnboardingState,
  saveChecklistUiState,
  saveTourUiState,
  syncMonotonicOnboardingSteps,
  unmarkDemoProject,
} from './onboardingState';

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

function makeProject(overrides: Partial<WorkspaceProject> = {}): WorkspaceProject {
  const now = new Date().toISOString();
  return {
    id: 'prj_onboard_1',
    title: 'Bakery Store',
    status: 'draft',
    version: 1,
    outputLanguage: 'en',
    rawMessage: '',
    briefData: {
      projectType: 'ECOMMERCE',
      items: [],
      vagueTerms: [],
      unsettledDecisions: [],
      checklist: [],
      questions: [],
      rubricCoverage: {
        deliverables: 'missing',
        features_pages: 'missing',
        content_ownership: 'missing',
        timeline: 'missing',
        budget_revisions: 'missing',
        definition_of_done: 'missing',
      },
      collisions: [],
      explicitExclusions: [],
      acceptanceCriteria: [],
      readinessBreakdown: {
        basePercent: 0,
        confirmedCount: 0,
        unclearCount: 0,
        missingCount: 5,
        openCriticalCount: 0,
        openWarningCount: 0,
        cappedAt79: false,
        finalScore: 0,
      },
      clarityDraft: null,
      formattedDocument: null,
      isLocked: false,
      lockedAt: null,
      scopeChecks: [],
    },
    lockedSnapshot: null,
    chats: [],
    provenanceLogs: [],
    activeClarityLink: null,
    clarityReceipt: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('onboardingState', () => {
  it('derives progress across all 4 project states (empty -> audited -> clarity -> locked -> scope checked)', () => {
    const storage = makeMemoryStorage();
    const empty = makeProject();
    const p0 = deriveOnboardingProgress(empty, undefined, []);
    expect(p0.completedCount).toBe(0);
    expect(p0.percent).toBe(0);
    expect(p0.activeStepId).toBe('audit');
    expect(p0.isAllDone).toBe(false);

    const audited = makeProject({
      briefData: {
        ...empty.briefData,
        items: [
          {
            id: 'itm_1',
            category: 'DELIVERABLE',
            label: 'Bakery store',
            value: '12 product pages',
            tier: 'CONFIRMED',
            confirmationState: 'CLIENT_CONFIRMED',
            verbatimQuote: '12 product pages',
            verifiedOffset: { start: 0, end: 16 },
            matchStatus: 'exact',
            translatedGloss: null,
            provenance: { source: 'Original Request', timestamp: new Date().toISOString() },
          },
        ],
      },
    });
    const p1 = deriveOnboardingProgress(audited, undefined, []);
    expect(p1.completedCount).toBe(1);
    expect(p1.percent).toBe(25);
    expect(p1.activeStepId).toBe('clarity');

    const withClarity = makeProject({
      ...audited,
      activeClarityLink: {
        token: 'tok_1',
        url: 'http://localhost:3000/c/tok_1',
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 86400_000).toISOString(),
        createdAt: new Date().toISOString(),
        submittedAt: null,
      },
    });
    const p2 = deriveOnboardingProgress(withClarity, undefined, []);
    expect(p2.completedCount).toBe(2);
    expect(p2.percent).toBe(50);
    expect(p2.activeStepId).toBe('lock');

    const lockedWithoutActiveLink = makeProject({
      ...audited,
      activeClarityLink: null,
      status: 'locked',
      briefData: {
        ...audited.briefData,
        isLocked: true,
      },
    });
    const p3 = deriveOnboardingProgress(lockedWithoutActiveLink, undefined, []);
    expect(p3.completedCount).toBe(3);
    expect(p3.percent).toBe(75);
    expect(p3.activeStepId).toBe('guard');

    const guarded = makeProject({
      ...lockedWithoutActiveLink,
      briefData: {
        ...lockedWithoutActiveLink.briefData,
        scopeChecks: [
          {
            briefId: 'prj_onboard_1',
            checkedAt: new Date().toISOString(),
            tone: 'collaborative',
            summary: { inScopeCount: 0, greyAreaCount: 0, outOfScopeCount: 1 },
            diffs: [],
            changeOrderReply: 'Option 1...',
          },
        ],
      },
    });
    const p4 = syncMonotonicOnboardingSteps(guarded, undefined, storage);
    expect(p4.completedCount).toBe(4);
    expect(p4.percent).toBe(100);
    expect(p4.activeStepId).toBeNull();
    expect(p4.isAllDone).toBe(true);
    expect(loadChecklistUiState(storage).completedStepsByProject['prj_onboard_1']).toEqual([
      'audit',
      'clarity',
      'lock',
      'guard',
    ]);
  });

  it('persists demo project tagging and checklist collapse/dismiss state', () => {
    const storage = makeMemoryStorage();

    expect(isDemoProject('prj_demo', storage)).toBe(false);
    markDemoProject('prj_demo', storage);
    expect(isDemoProject('prj_demo', storage)).toBe(true);
    unmarkDemoProject('prj_demo', storage);
    expect(isDemoProject('prj_demo', storage)).toBe(false);

    expect(loadChecklistUiState(storage)).toEqual({
      dismissed: false,
      collapsed: true,
      completedAt: null,
      dismissedInlineStepIds: [],
      completedStepsByProject: {},
    });

    saveChecklistUiState({ collapsed: false, dismissedInlineStepIds: ['clarity'] }, storage);
    expect(loadChecklistUiState(storage).collapsed).toBe(false);
    expect(loadChecklistUiState(storage).dismissedInlineStepIds).toEqual(['clarity']);

    saveChecklistUiState({ dismissed: true }, storage);
    expect(loadChecklistUiState(storage).dismissed).toBe(true);

    saveTourUiState({ tourActive: true, tourStepIndex: 3, explainMode: true }, storage);
    expect(loadTourUiState(storage)).toEqual({
      tourActive: true,
      tourStepIndex: 3,
      explainMode: true,
    });

    resetOnboardingState(storage);
    expect(loadChecklistUiState(storage)).toEqual({
      dismissed: false,
      collapsed: true,
      completedAt: null,
      dismissedInlineStepIds: [],
      completedStepsByProject: {},
    });
    expect(loadTourUiState(storage)).toEqual({
      tourActive: false,
      tourStepIndex: 0,
      explainMode: false,
    });
  });
});
