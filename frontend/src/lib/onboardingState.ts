import type { ClarityLinkHistoryItem, WorkspaceProject } from '@/types/brief';
import { EMPTY_PREFERENCES, loadPreferences, savePreferences } from './preferences';

export const ONBOARDING_CHECKLIST_KEY = 'br_onboarding_checklist_v1';
export const ONBOARDING_TOUR_KEY = 'br_onboarding_tour_v1';
export const DEMO_PROJECT_IDS_KEY = 'br_demo_project_ids_v1';

export const SAMPLE_SCOPE_CREEP_ASK =
  'Quick question — can we also add a loyalty rewards portal and automated GST tax calculation before launch?';

export type OnboardingStepId = 'audit' | 'clarity' | 'lock' | 'guard';

export interface OnboardingStepItem {
  id: OnboardingStepId;
  title: string;
  subtitle: string;
  completed: boolean;
}

export interface OnboardingProgress {
  steps: OnboardingStepItem[];
  activeStepId: OnboardingStepId | null;
  completedCount: number;
  totalCount: 4;
  percent: number;
  isAllDone: boolean;
}

export interface ChecklistUiState {
  dismissed: boolean;
  collapsed: boolean;
  completedAt: string | null;
  dismissedInlineStepIds: string[];
  completedStepsByProject: Record<string, OnboardingStepId[]>;
}

export const DEFAULT_CHECKLIST_UI_STATE: ChecklistUiState = {
  dismissed: false,
  collapsed: true,
  completedAt: null,
  dismissedInlineStepIds: [],
  completedStepsByProject: {},
};

export interface TourUiState {
  tourActive: boolean;
  tourStepIndex: number;
  explainMode: boolean;
}

export const DEFAULT_TOUR_UI_STATE: TourUiState = {
  tourActive: false,
  tourStepIndex: 0,
  explainMode: false,
};

function getStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function deriveOnboardingProgress(
  project: WorkspaceProject,
  clarityLinks?: ClarityLinkHistoryItem[],
  persistedCompletedIds?: OnboardingStepId[]
): OnboardingProgress {
  const persisted =
    persistedCompletedIds ??
    loadChecklistUiState().completedStepsByProject[project.id] ??
    [];
  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);
  const isAudited = project.briefData.items.length > 0 || persisted.includes('audit');
  const hasClarity =
    Boolean(project.activeClarityLink) ||
    Boolean(clarityLinks?.length) ||
    isLocked ||
    persisted.includes('clarity');
  const hasLocked = isLocked || persisted.includes('lock');
  const hasScopeGuardCheck =
    (project.briefData.scopeChecks?.length ?? 0) > 0 || persisted.includes('guard');

  const steps: OnboardingStepItem[] = [
    {
      id: 'audit',
      title: 'Audit messy client input',
      subtitle: 'Paste a client email, chat thread, or URL to extract quoted scope.',
      completed: isAudited,
    },
    {
      id: 'clarity',
      title: 'Send or preview Clarity Link',
      subtitle: 'Let your client confirm open gaps with zero-login sign-off.',
      completed: hasClarity,
    },
    {
      id: 'lock',
      title: 'Lock agreed baseline',
      subtitle: 'Freeze the signed-off scope and arm Scope Creep Guard.',
      completed: hasLocked,
    },
    {
      id: 'guard',
      title: 'Test Scope Creep Guard',
      subtitle: 'Paste a new client ask after locking to generate a Change-Order reply.',
      completed: hasScopeGuardCheck,
    },
  ];

  const completedCount = steps.filter((s) => s.completed).length;
  const activeStep = steps.find((s) => !s.completed) ?? null;

  return {
    steps,
    activeStepId: activeStep ? activeStep.id : null,
    completedCount,
    totalCount: 4,
    percent: Math.round((completedCount / 4) * 100),
    isAllDone: completedCount === 4,
  };
}

export function loadChecklistUiState(storage: Storage | undefined = getStorage()): ChecklistUiState {
  if (!storage) return DEFAULT_CHECKLIST_UI_STATE;
  try {
    const raw = storage.getItem(ONBOARDING_CHECKLIST_KEY);
    if (!raw) return DEFAULT_CHECKLIST_UI_STATE;
    const parsed = JSON.parse(raw) as Partial<ChecklistUiState>;
    return {
      dismissed: Boolean(parsed.dismissed),
      collapsed: Boolean(parsed.collapsed),
      completedAt: typeof parsed.completedAt === 'string' ? parsed.completedAt : null,
      dismissedInlineStepIds: Array.isArray(parsed.dismissedInlineStepIds)
        ? parsed.dismissedInlineStepIds.filter((x): x is string => typeof x === 'string')
        : [],
      completedStepsByProject:
        parsed.completedStepsByProject && typeof parsed.completedStepsByProject === 'object'
          ? (parsed.completedStepsByProject as Record<string, OnboardingStepId[]>)
          : {},
    };
  } catch {
    return DEFAULT_CHECKLIST_UI_STATE;
  }
}

export function saveChecklistUiState(
  patch: Partial<ChecklistUiState>,
  storage: Storage | undefined = getStorage()
): ChecklistUiState {
  const current = loadChecklistUiState(storage);
  const next: ChecklistUiState = {
    ...current,
    ...patch,
    dismissedInlineStepIds: patch.dismissedInlineStepIds ?? current.dismissedInlineStepIds,
    completedStepsByProject: patch.completedStepsByProject ?? current.completedStepsByProject,
  };
  if (storage) {
    try {
      storage.setItem(ONBOARDING_CHECKLIST_KEY, JSON.stringify(next));
    } catch {
      // ignore quota / private mode errors
    }
  }
  return next;
}

export function syncMonotonicOnboardingSteps(
  project: WorkspaceProject,
  clarityLinks?: ClarityLinkHistoryItem[],
  storage: Storage | undefined = getStorage()
): OnboardingProgress {
  const current = loadChecklistUiState(storage);
  const prevIds = current.completedStepsByProject[project.id] ?? [];
  const progress = deriveOnboardingProgress(project, clarityLinks, prevIds);
  const nextIds = progress.steps.filter((s) => s.completed).map((s) => s.id);
  const changed =
    nextIds.length !== prevIds.length || nextIds.some((id) => !prevIds.includes(id));
  if (changed) {
    saveChecklistUiState(
      {
        completedStepsByProject: {
          ...current.completedStepsByProject,
          [project.id]: nextIds,
        },
        ...(progress.isAllDone && !current.completedAt
          ? { completedAt: new Date().toISOString() }
          : {}),
      },
      storage
    );
  }
  return progress;
}

function loadDemoIds(storage: Storage | undefined = getStorage()): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(DEMO_PROJECT_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveDemoIds(ids: string[], storage: Storage | undefined = getStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(DEMO_PROJECT_IDS_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore storage errors
  }
}

export function markDemoProject(id: string, storage: Storage | undefined = getStorage()): void {
  if (!id) return;
  const ids = loadDemoIds(storage);
  if (!ids.includes(id)) {
    saveDemoIds([...ids, id], storage);
  }
}

export function isDemoProject(id: string | undefined, storage: Storage | undefined = getStorage()): boolean {
  if (!id) return false;
  return loadDemoIds(storage).includes(id);
}

export function unmarkDemoProject(id: string, storage: Storage | undefined = getStorage()): void {
  if (!id) return;
  saveDemoIds(
    loadDemoIds(storage).filter((x) => x !== id),
    storage
  );
}

export function loadTourUiState(storage: Storage | undefined = getStorage()): TourUiState {
  if (!storage) return DEFAULT_TOUR_UI_STATE;
  try {
    const raw = storage.getItem(ONBOARDING_TOUR_KEY);
    if (!raw) return DEFAULT_TOUR_UI_STATE;
    const parsed = JSON.parse(raw) as Partial<TourUiState>;
    return {
      tourActive: Boolean(parsed.tourActive),
      tourStepIndex:
        typeof parsed.tourStepIndex === 'number' && parsed.tourStepIndex >= 0
          ? Math.min(5, Math.floor(parsed.tourStepIndex))
          : 0,
      explainMode: Boolean(parsed.explainMode),
    };
  } catch {
    return DEFAULT_TOUR_UI_STATE;
  }
}

export function saveTourUiState(
  patch: Partial<TourUiState>,
  storage: Storage | undefined = getStorage()
): TourUiState {
  const current = loadTourUiState(storage);
  const next: TourUiState = {
    ...current,
    ...patch,
  };
  if (storage) {
    try {
      storage.setItem(ONBOARDING_TOUR_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function resetOnboardingState(storage: Storage | undefined = getStorage()): void {
  const currentPrefs = loadPreferences(storage);
  savePreferences(
    {
      ...EMPTY_PREFERENCES,
      outputLanguage: currentPrefs.outputLanguage,
      projectTypes: currentPrefs.projectTypes,
      skipped: false,
      completedAt: null,
    },
    storage
  );
  if (storage) {
    try {
      storage.setItem(ONBOARDING_CHECKLIST_KEY, JSON.stringify(DEFAULT_CHECKLIST_UI_STATE));
      storage.setItem(ONBOARDING_TOUR_KEY, JSON.stringify(DEFAULT_TOUR_UI_STATE));
    } catch {
      // ignore storage errors
    }
  }
}
