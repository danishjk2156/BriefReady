import { env } from '../config/env.js';
import type { NormalizedClarityAnswer } from '../schemas/clarity.schema.js';
import {
  defaultAdaptionClient,
  type StreamingTextRunner
} from './adaptionClient.js';
import {
  defaultBriefRepository,
  type BriefRepository,
  type ClarityGetResult,
  type ClaritySubmitResult
} from './brief.repository.js';
import {
  enrichAnswersWithEnglishGloss,
  translateQuestionsToThreeLanguages
} from './clarityTranslation.service.js';

export async function generateThreeLanguageClarityLink(
  briefId: string,
  sessionId: string,
  repo: BriefRepository = defaultBriefRepository,
  llmRunner: StreamingTextRunner = defaultAdaptionClient,
  ttlDays: number = env.CLARITY_LINK_TTL_DAYS
) {
  const { questions } = await repo.getUnresolvedQuestions(briefId, sessionId);
  const translations = await translateQuestionsToThreeLanguages(questions, llmRunner);

  return repo.createClarityLink(briefId, sessionId, ttlDays, {
    questions,
    translations
  });
}

export async function fetchClarityLink(
  token: string,
  repo: BriefRepository = defaultBriefRepository
): Promise<ClarityGetResult> {
  return repo.getClarityLink(token);
}

export async function submitClarityLinkAnswers(
  token: string,
  answers: NormalizedClarityAnswer[],
  repo: BriefRepository = defaultBriefRepository,
  llmRunner: StreamingTextRunner = defaultAdaptionClient
): Promise<ClaritySubmitResult> {
  // Check link status/expiry before invoking LLM for any Tamil/Hindi custom-answer glossing
  const current = await repo.getClarityLink(token);
  const enriched = await enrichAnswersWithEnglishGloss(
    answers,
    current.questions,
    current.translations,
    llmRunner
  );

  return repo.submitClarityAnswers(token, enriched);
}
