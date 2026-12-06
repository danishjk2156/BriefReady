import type { ClientQuestion, PriorityLevel } from '../../types/brief';

const RANK: Record<PriorityLevel, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

/** Priority order for the interview; equal priorities keep the analyser's order. */
export function orderQuestions(questions: readonly ClientQuestion[]): ClientQuestion[] {
  return [...questions].sort((a, b) => RANK[a.priority] - RANK[b.priority]);
}
