import type { ProjectSummary, WorkspaceMessage, WorkspaceProject } from '@/types/brief';

export interface WorkspaceMetrics {
  scopeReadiness: number;
  readinessExplanation: string;
  confirmedItems: number;
  unclearItems: number;
  missingItems: number;
  totalItems: number;
  openQuestionsCount: number;
  resolvedQuestionsCount: number;
  totalApplicableQuestions: number;
  clarificationPercent: number;
  clarificationProgressText: string;
  questionSummaryText: string;
  questionTabLabel: string;
}

export interface LifecycleStage {
  id: 'capture' | 'audit' | 'clarify' | 'approve' | 'protect';
  label: string;
  state: 'done' | 'current' | 'upcoming';
  detail: string;
}

export function isEmptyUntitledDraft(project: Pick<ProjectSummary, 'title' | 'status' | 'readinessScore'>): boolean {
  const normalizedTitle = project.title.trim().toLowerCase();
  return (
    (normalizedTitle === 'untitled scope brief' || normalizedTitle === 'untitled brief' || normalizedTitle === '') &&
    project.status !== 'locked' &&
    project.readinessScore === 0
  );
}

export function partitionSidebarProjects(
  projects: ProjectSummary[],
  activeProjectId: string
): {
  activeProjects: ProjectSummary[];
  emptyDrafts: ProjectSummary[];
} {
  const activeProjects: ProjectSummary[] = [];
  const emptyDrafts: ProjectSummary[] = [];

  for (const project of projects) {
    if (project.id === activeProjectId) continue;
    if (isEmptyUntitledDraft(project)) {
      emptyDrafts.push(project);
    } else {
      activeProjects.push(project);
    }
  }

  return { activeProjects, emptyDrafts };
}

export function computeWorkspaceMetrics(project: WorkspaceProject): WorkspaceMetrics {
  const items = project.briefData.items ?? [];
  const questions = project.briefData.questions ?? [];
  const receipt = project.clarityReceipt ?? [];
  const bd = project.briefData.readinessBreakdown;

  const confirmedItems = items.filter((i) => i.tier === 'CONFIRMED').length;
  const unclearItems = items.filter((i) => i.tier === 'UNCLEAR').length;
  const missingItems = items.filter((i) => i.tier === 'MISSING').length;
  const totalItems = items.length;

  const openQuestionsCount = questions.length;
  const resolvedQuestionsCount = receipt.length;
  const totalApplicableQuestions = openQuestionsCount + resolvedQuestionsCount;

  const scopeReadiness = bd?.finalScore ?? (totalItems > 0 ? Math.round((confirmedItems / totalItems) * 100) : 0);

  const openCrit = bd?.openCriticalCount ?? 0;
  const openWarn = bd?.openWarningCount ?? 0;
  const readinessExplanation = bd
    ? `Scope Readiness (${bd.finalScore}%) = ${bd.confirmedCount} confirmed ÷ ${
        bd.confirmedCount + bd.unclearCount + bd.missingCount
      } total items (${bd.basePercent}%)${openCrit > 0 ? ` − ${15 * openCrit}% critical conflicts` : ''}${
        openWarn > 0 ? ` − ${5 * openWarn}% warnings` : ''
      }${bd.cappedAt79 ? ' (capped at 79% while critical conflicts remain open)' : ''}. Separate from Clarification Progress, which tracks answered questions.`
    : 'Scope Readiness reflects server-calculated item confirmation minus any open scope conflicts. Separate from Clarification Progress.';

  const clarificationPercent =
    totalApplicableQuestions > 0
      ? Math.round((resolvedQuestionsCount / totalApplicableQuestions) * 100)
      : totalItems > 0
        ? Math.round((confirmedItems / totalItems) * 100)
        : 0;

  const clarificationProgressText =
    totalApplicableQuestions > 0
      ? `${resolvedQuestionsCount}/${totalApplicableQuestions} (${clarificationPercent}%)`
      : totalItems > 0
        ? `${confirmedItems}/${totalItems} items`
        : '—';

  const questionSummaryText =
    totalApplicableQuestions > 0
      ? `${totalApplicableQuestions} question${totalApplicableQuestions === 1 ? '' : 's'} · ${openQuestionsCount} open`
      : '0 open questions';

  const questionTabLabel =
    openQuestionsCount > 0 ? `Questions (${openQuestionsCount})` : 'Questions';

  return {
    scopeReadiness,
    readinessExplanation,
    confirmedItems,
    unclearItems,
    missingItems,
    totalItems,
    openQuestionsCount,
    resolvedQuestionsCount,
    totalApplicableQuestions,
    clarificationPercent,
    clarificationProgressText,
    questionSummaryText,
    questionTabLabel,
  };
}

export function computeLifecycleStages(
  project: WorkspaceProject,
  messages: WorkspaceMessage[]
): LifecycleStage[] {
  const hasMessage = messages.some((m) => m.role === 'user') || project.rawMessage.trim().length > 0;
  const hasAudit = project.briefData.items.length > 0;
  const openQuestions = project.briefData.questions.length;
  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);
  const scopeChecksCount = project.briefData.scopeChecks?.length ?? 0;

  const captureState: LifecycleStage['state'] = hasMessage ? 'done' : 'current';
  const auditState: LifecycleStage['state'] = hasAudit ? 'done' : hasMessage ? 'current' : 'upcoming';
  const clarifyState: LifecycleStage['state'] = !hasAudit
    ? 'upcoming'
    : openQuestions === 0 || isLocked
      ? 'done'
      : 'current';
  const approveState: LifecycleStage['state'] = isLocked
    ? 'done'
    : hasAudit && openQuestions === 0
      ? 'current'
      : 'upcoming';
  const protectState: LifecycleStage['state'] = isLocked
    ? scopeChecksCount > 0
      ? 'done'
      : 'current'
    : 'upcoming';

  return [
    {
      id: 'capture',
      label: 'Capture',
      state: captureState,
      detail: hasMessage ? 'Source message recorded' : 'Paste client request',
    },
    {
      id: 'audit',
      label: 'Audit',
      state: auditState,
      detail: hasAudit ? `${project.briefData.items.length} items extracted` : 'Awaiting audit',
    },
    {
      id: 'clarify',
      label: 'Clarify',
      state: clarifyState,
      detail: hasAudit ? `${openQuestions} open` : 'Pending audit',
    },
    {
      id: 'approve',
      label: 'Approve',
      state: approveState,
      detail: isLocked ? 'Baseline locked' : 'Lock when ready',
    },
    {
      id: 'protect',
      label: 'Protect',
      state: protectState,
      detail: isLocked ? 'ScopeGuard active' : 'Requires lock',
    },
  ];
}
