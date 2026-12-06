import { describe, expect, it } from 'vitest';
import type { ProjectSummary, WorkspaceProject } from '@/types/brief';
import {
  computeLifecycleStages,
  computeWorkspaceMetrics,
  isEmptyUntitledDraft,
  partitionSidebarProjects,
} from './workspaceMetrics';

const BASE_SUMMARY: ProjectSummary = {
  id: 'prj_1',
  title: 'Boutique E-Commerce Website',
  status: 'draft',
  version: 2,
  outputLanguage: 'en',
  readinessScore: 54,
  openCount: 3,
  confirmedCount: 4,
  itemCount: 7,
  chats: [{ id: 'c1', projectId: 'prj_1', title: 'Initial Request', createdAt: '', updatedAt: '' }],
  updatedAt: '2026-12-07T00:00:00.000Z',
  createdAt: '2026-12-07T00:00:00.000Z',
};

const PROV = { source: 'Original Request' as const, timestamp: '2026-12-07T00:00:00.000Z' };

function makeProject(overrides: Partial<WorkspaceProject> = {}): WorkspaceProject {
  return {
    id: 'prj_main',
    title: 'Clothing Boutique Website',
    status: 'draft',
    version: 1,
    outputLanguage: 'en',
    rawMessage: 'Need a clothing boutique website with homepage and cart.',
    chats: [{ id: 'c1', projectId: 'prj_main', title: 'Initial Request', createdAt: '', updatedAt: '' }],
    briefData: {
      items: [
        { id: 'i1', category: 'DELIVERABLE', label: 'Homepage', value: 'Homepage', tier: 'CONFIRMED', verbatimQuote: 'homepage', provenance: PROV },
        { id: 'i2', category: 'FEATURE', label: 'Payment', value: 'To be confirmed', tier: 'UNCLEAR', verbatimQuote: 'if possible', provenance: PROV },
        { id: 'i3', category: 'RESPONSIBILITY', label: 'Images', value: 'To be confirmed', tier: 'MISSING', verbatimQuote: null, provenance: PROV },
      ],
      vagueTerms: [],
      unsettledDecisions: [],
      checklist: [],
      questions: [
        { id: 'q1', itemId: 'i2', priority: 'HIGH', question: 'Include payments?', inputType: 'binary_toggle' },
        { id: 'q2', itemId: 'i3', priority: 'MEDIUM', question: 'Who provides images?', inputType: 'text' },
      ],
      readinessBreakdown: {
        confirmedCount: 1,
        unclearCount: 1,
        missingCount: 1,
        basePercent: 33,
        openCriticalCount: 0,
        openWarningCount: 1,
        cappedAt79: false,
        finalScore: 28,
      },
    },
    activeClarityLink: null,
    lockedSnapshot: null,
    clarityReceipt: [
      {
        itemId: 'i0',
        label: 'Brand name',
        question: 'What is the store brand name?',
        answer: 'Aarav Clothing',
        isCustom: false,
        answeredAt: '2026-12-07T00:00:00.000Z',
      },
    ],
    provenanceLogs: [],
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

describe('workspaceMetrics', () => {
  it('partitions empty untitled 0% drafts separately without removing any projects', () => {
    const list: ProjectSummary[] = [
      BASE_SUMMARY,
      { ...BASE_SUMMARY, id: 'prj_d1', title: 'Untitled Scope Brief', readinessScore: 0 },
      { ...BASE_SUMMARY, id: 'prj_d2', title: 'Untitled Scope Brief', readinessScore: 0 },
      { ...BASE_SUMMARY, id: 'prj_active', title: 'Untitled Scope Brief', readinessScore: 0 },
    ];
    expect(isEmptyUntitledDraft(list[1])).toBe(true);
    expect(isEmptyUntitledDraft(list[0])).toBe(false);

    const { activeProjects, emptyDrafts } = partitionSidebarProjects(list, 'prj_active');
    expect(activeProjects.map((p) => p.id)).toEqual(['prj_1']);
    expect(emptyDrafts.map((p) => p.id)).toEqual(['prj_d1', 'prj_d2']);
  });

  it('distinguishes server Scope Readiness from Clarification Progress explicitly', () => {
    const metrics = computeWorkspaceMetrics(makeProject());
    expect(metrics.scopeReadiness).toBe(28);
    expect(metrics.openQuestionsCount).toBe(2);
    expect(metrics.resolvedQuestionsCount).toBe(1);
    expect(metrics.totalApplicableQuestions).toBe(3);
    expect(metrics.clarificationProgressText).toBe('1/3 (33%)');
    expect(metrics.questionSummaryText).toBe('3 questions · 2 open');
    expect(metrics.questionTabLabel).toBe('Questions (2)');
    expect(metrics.readinessExplanation).toContain('Scope Readiness (28%)');
  });

  it('computes the 5 lifecycle stages accurately from project state', () => {
    const stages = computeLifecycleStages(makeProject(), []);
    expect(stages.map((s) => `${s.label}:${s.state}`)).toEqual([
      'Capture:done',
      'Audit:done',
      'Clarify:current',
      'Approve:upcoming',
      'Protect:upcoming',
    ]);
  });
});
