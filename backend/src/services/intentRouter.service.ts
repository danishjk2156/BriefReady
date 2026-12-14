import { z } from 'zod';
import { env } from '../config/env.js';
import type { MessageSourceType, WorkspaceMessage, WorkspaceProject } from '../schemas/project.schema.js';
import type { StreamingTextRunner } from './adaptionClient.js';

export type SemanticChatRoute =
  | 'chitchat_or_help'
  | 'brief_qa'
  | 'clarity_action'
  | 'brief_intake'
  | 'brief_edit'
  | 'scope_guard';

export type ChatIntent = 'chat_qa' | 'brief_update' | 'scope_guard';

export interface RouteDecision {
  route: SemanticChatRoute;
  intent: ChatIntent;
  confidence: number;
  reason: string;
  usedLlm: boolean;
}

export const GREETING_ACK_REGEX =
  /^(?:(?:hi+|hello+|hey+|helo+)(?:\s+there)?|yo|sup|hiya|good\s+(?:morning|afternoon|evening)|how\s+are\s+you(?:\s+doing)?|how(?:'s|\s+is)\s+(?:it\s+going|everything)|what(?:'s|\s+is)\s+up|thanks?(?:\s+you)?|thx|ok(?:ay)?|got\s+it|cool|great|awesome|sounds\s+good|sure|nice|bye|goodbye)[!.?,\s]*$/i;

const META_ABOUT_APP_REGEX =
  /^(?:how\s+does\s+(?:this|briefready)\s+work|what\s+(?:can|does)\s+(?:this|briefready|you)\s+do|who\s+are\s+you|help)\b[?!.\s]*$/i;

const WHATSAPP_EMAIL_PASTE_REGEX =
  /\[\d{1,2}:\d{2}(?:\s*(?:AM|PM))?\]|\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}|\b\d{1,2}:\d{2}\s*(?:AM|PM)\s*[-–]\s*[^:\n]+:|^(?:from|to|subject|sent|dear|hi\s+[a-z]+,|client\s*:|customer\s*:)/im;

const QA_QUESTION_START_REGEX =
  /^(?:what(?:'s|\s+is|\s+are|\s+did|\s+was|\s+should)?|why(?:'s|\s+is|\s+are)?|how(?:\s+should|\s+do|\s+can|\s+much|\s+many)?|who|when|which|where|is\s+there|are\s+there|do\s+we|did\s+we|can\s+you|could\s+you|would\s+you|please\s+(?:summarize|explain|list|tell|show|help)|summarize|explain|list\s+the|tell\s+me|show\s+me|help\s+me)\b/i;

const BRIEF_EDIT_COMMAND_REGEX =
  /^(?:please\s+)?(?:exclude|remove|delete|drop|add|set|shift|move|change|update|rename)\b/i;

const CLARITY_ACTION_REGEX =
  /\b(?:generate|create|make|send|build|prepare|publish)\b.*\bclarity\s*link\b|\bclarity\s*link\b.*\b(?:above|accept|criteria|question|blocker)/i;

const SCOPE_ASSUMPTION_OR_ADDITION_RE =
  /\b(assume|assuming|included|part of|also add|already building|right\?|throw in|while you're|can we add|could you also|would also like|use\s+(?:react|next|vue|angular|svelte|node|express|django|flask|rails|laravel|python|php|postgres|mysql|mongo|aws|tailwind|wordpress|shopify|webflow)|tech\s*stack|stack\b|framework\b|host(?:ing)?\s+on\b|add(?:ing)?\s+(?:a|an|the)?\s*(?:sso|audit|blog|checkout|payment|login|auth|dark mode|cms|analytics|mobile app|loyalty))\b/i;

const READ_ONLY_META_QUESTION_RE =
  /^(?:what|which|summarize|list|show|tell me)\b.*\b(exclud|excluded|missing|unclear|risks?|brief|baseline|status|blocker)\b/i;

const VERSION_DIFF_REGEX =
  /^(?:from\s+)?v\d+\s+(?:to|->|-|and)\s+v\d+\b[?.!\s]*$/i;

const DIFF_COMMAND_REGEX =
  /\b(?:show|compare|check|see)\s+(?:the\s+)?(?:diff|changes|versions?)\b/i;

const LLM_ROUTE_SCHEMA = z.object({
  route: z.enum([
    'chitchat_or_help',
    'brief_qa',
    'clarity_action',
    'brief_intake',
    'brief_edit',
    'scope_guard'
  ]),
  confidence: z.number().min(0).max(1),
  reason: z.string().max(160)
});

export function mapRouteToLegacyIntent(
  route: SemanticChatRoute,
  isLocked: boolean
): ChatIntent {
  if (
    route === 'chitchat_or_help' ||
    route === 'brief_qa' ||
    route === 'clarity_action'
  ) {
    return 'chat_qa';
  }
  if (route === 'brief_intake' || route === 'brief_edit') {
    return isLocked ? 'scope_guard' : 'brief_update';
  }
  return isLocked ? 'scope_guard' : 'brief_update';
}

function makeDecision(
  route: SemanticChatRoute,
  isLocked: boolean,
  confidence: number,
  reason: string,
  usedLlm: boolean
): RouteDecision {
  return {
    route,
    intent: mapRouteToLegacyIntent(route, isLocked),
    confidence,
    reason,
    usedLlm
  };
}

function runDeterministicFallback(input: {
  trimmed: string;
  isLocked: boolean;
  project: WorkspaceProject;
}): RouteDecision {
  const { trimmed, isLocked, project } = input;

  if (!isLocked && CLARITY_ACTION_REGEX.test(trimmed)) {
    return makeDecision('clarity_action', isLocked, 0.85, 'Clarity Link drafting request', false);
  }

  if (
    isLocked &&
    SCOPE_ASSUMPTION_OR_ADDITION_RE.test(trimmed) &&
    !READ_ONLY_META_QUESTION_RE.test(trimmed)
  ) {
    return makeDecision('scope_guard', isLocked, 0.85, 'Locked baseline assumption or addition', false);
  }

  if (project.briefData.items.length === 0) {
    if (META_ABOUT_APP_REGEX.test(trimmed)) {
      return makeDecision('chitchat_or_help', isLocked, 0.85, 'Meta question about BriefReady', false);
    }
    return makeDecision(
      isLocked ? 'scope_guard' : 'brief_intake',
      isLocked,
      0.75,
      'Empty project intake fallback',
      false
    );
  }

  if (BRIEF_EDIT_COMMAND_REGEX.test(trimmed) && !trimmed.endsWith('?')) {
    return makeDecision(
      isLocked ? 'scope_guard' : 'brief_edit',
      isLocked,
      0.8,
      'Imperative brief edit command',
      false
    );
  }

  const looksLikeQuestion =
    QA_QUESTION_START_REGEX.test(trimmed) ||
    (trimmed.endsWith('?') &&
      trimmed.length < 180 &&
      !/\b(?:can you also|please add|we also need)\b/i.test(trimmed));

  if (looksLikeQuestion) {
    return makeDecision('brief_qa', isLocked, 0.8, 'Question about the brief', false);
  }

  if (trimmed.length < 18 && !/\d/.test(trimmed)) {
    return makeDecision('brief_qa', isLocked, 0.7, 'Short non-numeric follow-up', false);
  }

  return makeDecision(
    isLocked ? 'scope_guard' : 'brief_edit',
    isLocked,
    0.7,
    'Default workspace update fallback',
    false
  );
}

export async function routeWorkspaceMessage(input: {
  content: string;
  project: WorkspaceProject;
  sourceType: MessageSourceType;
  applyChangeOrder?: boolean;
  runner: StreamingTextRunner;
  useLlm?: boolean;
  recentMessages?: WorkspaceMessage[];
}): Promise<RouteDecision> {
  const { content, project, sourceType, applyChangeOrder, runner, useLlm } = input;
  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);
  const trimmed = content.trim();

  // Tier 0 — Unambiguous structural fast-paths ONLY
  if (applyChangeOrder) {
    return makeDecision(
      isLocked ? 'scope_guard' : 'brief_edit',
      isLocked,
      1,
      'Explicit Change Order application',
      false
    );
  }

  if (sourceType === 'ocr' || sourceType === 'dictate') {
    return makeDecision(
      isLocked ? 'scope_guard' : 'brief_intake',
      isLocked,
      1,
      `Structured ${sourceType} intake`,
      false
    );
  }

  if (GREETING_ACK_REGEX.test(trimmed)) {
    return makeDecision('chitchat_or_help', isLocked, 1, 'Short greeting or acknowledgment', false);
  }

  if (WHATSAPP_EMAIL_PASTE_REGEX.test(trimmed)) {
    return makeDecision(
      isLocked ? 'scope_guard' : 'brief_intake',
      isLocked,
      0.98,
      'Explicit WhatsApp/email paste header',
      false
    );
  }

  if (VERSION_DIFF_REGEX.test(trimmed) || DIFF_COMMAND_REGEX.test(trimmed)) {
    return makeDecision('brief_qa', isLocked, 0.95, 'Version diff or comparison query', false);
  }

  // Tier 1 — Lightweight LLM Semantic Router (up to 1,200 chars)
  const llmEnabled = useLlm ?? Boolean(env.ADAPTION_API_KEY);
  if (llmEnabled && trimmed.length <= 1200) {
    try {
      const snippet = trimmed.length > 800 ? trimmed.slice(0, 800) : trimmed;
      const contextPayload = {
        projectStatus: isLocked ? 'locked' : 'draft',
        itemCount: project.briefData.items.length,
        openQuestionCount: project.briefData.questions.length,
        hasUrl: /(?:https?:\/\/|www\.)\S+/i.test(trimmed),
        recentMessages: (input.recentMessages ?? []).slice(-3).map((m) => ({
          role: m.role,
          content: m.content.slice(0, 200)
        })),
        message: snippet
      };

      const raw = await runner.generateText({
        model: env.ADAPTION_MODEL,
        temperature: 0,
        reasoningEffort: 'none',
        maxOutputTokens: 150,
        textFormat: { type: 'json_object' },
        systemInstruction: `You are BriefReady's semantic intent router for a freelance scoping workspace.
Classify the user's message into ONE route and return STRICT JSON ONLY:
{"route":"chitchat_or_help"|"brief_qa"|"clarity_action"|"brief_intake"|"brief_edit"|"scope_guard","confidence":0.0-1.0,"reason":"short reason"}

Routes & examples:
- "chitchat_or_help": Casual talk, app usage questions, or general freelancing advice on an empty OR active project (e.g. "How are you?", "Can I paste Tamil text?", "What should I ask a bakery client?").
- "brief_qa": Read-only questions about the current brief, gaps, exclusions, or versions (e.g. "What's still missing?", "What did we exclude?").
- "clarity_action": Requests to stage, draft, or generate a Clarity Link or client sign-off questions (e.g. "Generate a clarity link for the open blockers").
- "brief_intake": New project descriptions, client requirements, or pasted client scope messages (e.g. "Make a bakery website", "Build a portfolio with 5 pages", "Can you also add a blog and Stripe checkout?").
- "brief_edit": Explicit edits, updates, exclusions, or additions to an existing draft brief (e.g. "Exclude tax calculation", "Change budget to $5k", "Can you also add a blog and Stripe checkout?").
- "scope_guard": ONLY when projectStatus is "locked" AND the message asks for a new feature, change, or polite assumption (e.g. "Quick question — Google SSO is included, right?", "Can we use Next.js?").`,
        input: JSON.stringify(contextPayload)
      });

      const cleaned = raw
        .trim()
        .replace(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```$/i, '$1')
        .trim();
      const parsed = LLM_ROUTE_SCHEMA.safeParse(JSON.parse(cleaned));

      if (parsed.success) {
        let { route, confidence } = parsed.data;

        // Confidence gate for empty projects
        if (project.briefData.items.length === 0 && route === 'brief_intake' && confidence < 0.65) {
          route = 'chitchat_or_help';
        }

        // Lock guard
        if (isLocked && (route === 'brief_intake' || route === 'brief_edit')) {
          route = 'scope_guard';
        } else if (!isLocked && route === 'scope_guard') {
          route = 'brief_intake';
        }

        return makeDecision(route, isLocked, confidence, parsed.data.reason, true);
      }
    } catch {
      // Fall through to Tier 2 deterministic fallback
    }
  }

  // Tier 2 — Deterministic Heuristic Fallback
  return runDeterministicFallback({ trimmed, isLocked, project });
}
