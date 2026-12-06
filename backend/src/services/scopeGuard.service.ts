import crypto from 'node:crypto';
import type {
  BriefDetail,
  ScopeCheckResult,
  ScopeDiffItem,
  ScopeReplyTone
} from '../schemas/audit.schema.js';

const GREETING_FILLER_REGEX =
  /^(?:hey|hi|hello|dear\b.*|good\s+(?:morning|afternoon|evening)|quick\s+update|hey\s+quick\s+update|just\s+(?:checking|following)\s+in|hope\s+(?:you(?:'re|\s+are)\s+(?:doing\s+)?well|all\s+is\s+well|this\s+finds\s+you\s+well)|thanks(?:\s+(?:so\s+much|in\s+advance|a\s+lot))?|thank\s+you(?:\s+(?:so\s+much|very\s+much))?|best(?:\s+regards)?|warm\s+regards|cheers|talk\s+soon|let\s+me\s+know)[!,.\s:-]*$/i;

const ACTION_CUE_REGEX =
  /\b(add|build|create|include|need|want|change|update\s+(?:the|our|to|with)|move|extend|remove|page|feature|form|app|blog|cms|menu|seo|payment|tax|shipping|deadline|launch|design|logo|photo)\b/i;

export function isConversationalFiller(clause: string): boolean {
  const cleaned = clause.trim();
  if (!cleaned || cleaned.length < 8) return true;
  if (GREETING_FILLER_REGEX.test(cleaned)) return true;
  const subParts = cleaned
    .split(/[,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (
    subParts.length > 1 &&
    subParts.every((p) => GREETING_FILLER_REGEX.test(p) || p.length < 4)
  ) {
    return true;
  }
  if (
    /^(?:hey|hi|hello|thanks|thank\s+you|best|regards|hope\s+(?:you|all)|quick\s+(?:update|question|note)|just\s+(?:checking|wanted\s+to\s+say))\b/i.test(
      cleaned
    ) &&
    cleaned.split(/\s+/).length <= 12 &&
    !ACTION_CUE_REGEX.test(cleaned)
  ) {
    return true;
  }
  return false;
}

const BUSINESS_DOMAIN_STOPWORDS = new Set([
  'bakery',
  'cafe',
  'coffee',
  'restaurant',
  'store',
  'shop',
  'boutique',
  'studio',
  'agency',
  'brand',
  'business',
  'company',
  'client',
  'clinic',
  'salon',
  'project',
  'online',
  'build',
  'create',
  'make',
  'need',
  'want',
  'also',
  'with',
  'that',
  'this',
  'from',
  'your',
  'their',
]);

const SEPARATE_PLATFORM_REGEX =
  /\b(?:native\s+)?(?:ios|iphone|ipad|android)\s+(?:app(?:lication)?|build|client)|native\s+mobile\s+app(?:lication)?|\bmobile\s+app(?:lication)?\b|\bdesktop\s+app(?:lication)?\b/i;

const WEBSITE_BASELINE_REGEX =
  /\b(website|web\s+site|storefront|landing\s+page|web\s+app|brochure\s+site|portfolio\s+site)\b/i;

const MOBILE_BASELINE_REGEX =
  /\b(ios|iphone|ipad|android|mobile\s+app|native\s+app|app\s+store|play\s+store|react\s+native|flutter)\b/i;

function isWebsiteOnlyBaseline(brief: BriefDetail): boolean {
  const confirmedText = brief.items
    .filter((i) => i.tier === 'CONFIRMED')
    .map((i) => `${i.label} ${i.value} ${i.verbatimQuote ?? ''}`)
    .join(' ');
  const combined = `${brief.title} ${confirmedText}`;
  return WEBSITE_BASELINE_REGEX.test(combined) && !MOBILE_BASELINE_REGEX.test(combined);
}

function isSeparateProductRequest(clause: string, websiteOnly: boolean): boolean {
  return websiteOnly && SEPARATE_PLATFORM_REGEX.test(clause);
}

function tokenizeScope(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 3 && !BUSINESS_DOMAIN_STOPWORDS.has(w));
}

export function buildThreeOptionReply(
  brief: BriefDetail,
  diffs: ScopeDiffItem[],
  tone: ScopeReplyTone
) {
  const inScopeCount = diffs.filter((d) => d.verdict === 'IN_SCOPE').length;
  const outDiffs = diffs.filter((d) => d.verdict === 'OUT_OF_SCOPE');
  const greyDiffs = diffs.filter((d) => d.verdict === 'GREY_AREA');
  const websiteOnly = isWebsiteOnlyBaseline(brief);
  const hasSeparateProduct = outDiffs.some((d) =>
    isSeparateProductRequest(d.requestedText, websiteOnly)
  );
  const flaggedLines = [...outDiffs, ...greyDiffs]
    .map((d) =>
      d.matchedExclusionText
        ? `- "${d.newMessageQuote}" (Explicitly excluded: "${d.matchedExclusionText}")`
        : `- "${d.newMessageQuote}"`
    )
    .join('\n');

  const option1Phase2 = hasSeparateProduct
    ? 'Option 1 — Scope as a separate project proposal: Keep our approved website baseline and launch schedule completely untouched, and prepare a standalone scope and quote for the separate product.'
    : 'Option 1 — Park as a Phase 2 add-on: We keep our current launch date and locked budget untouched, and schedule these items right after v1 ships.';
  const option2Swap = hasSeparateProduct
    ? 'Option 2 — Defer to a future roadmap phase: Complete and launch the approved website baseline first, then plan the separate application as its own engagement afterward.'
    : 'Option 2 — Trade-off swap: We fit one new request into the existing timeline by swapping out an equal-effort feature from the current sprint.';
  const option3AddNow = hasSeparateProduct
    ? 'Option 3 — Pause & draft a separate agreement: Hold the current schedule if you want to formally scope and contract this separate platform before continuing.'
    : 'Option 3 — Add to Phase 1 now: I will send a brief Change Order with updated fee and target launch date before starting those items.';

  const header =
    tone === 'concise'
      ? `Scope check for "${brief.title}":`
      : tone === 'formal'
        ? `Re: Scope Alignment Update for "${brief.title}"`
        : `Hi! Thanks for sharing this message regarding "${brief.title}". I reviewed it against our approved baseline:`;

  const body =
    flaggedLines.length > 0
      ? [
          header,
          ...(inScopeCount > 0
            ? [`- Covered in current baseline: ${inScopeCount} item(s) — happy to proceed.`]
            : []),
          '',
          hasSeparateProduct
            ? 'Separate product outside our approved website-only baseline (your approved website scope remains preserved and untouched):'
            : 'Needs scope alignment (outside baseline or explicitly excluded):',
          flaggedLines,
          '',
          'Three clean ways forward:',
          `1. ${option1Phase2}`,
          `2. ${option2Swap}`,
          `3. ${option3AddNow}`,
          '',
          tone === 'formal'
            ? 'Please confirm which option you would like to proceed with.'
            : 'Which option feels right for your launch goals?'
        ]
      : [
          header,
          `- All ${inScopeCount} item(s) align with our agreed baseline — proceeding as planned.`
        ];

  return {
    changeOrderReply: body.join('\n'),
    optionsReply: {
      option1Phase2,
      option2Swap,
      option3AddNow
    }
  };
}

export function evaluateScopeDiff(
  brief: BriefDetail,
  newMessage: string,
  tone: ScopeReplyTone = 'collaborative'
): ScopeCheckResult {
  const checkedAt = new Date().toISOString();
  const clauses = newMessage
    .split(/(?:[.!?\n]+|\b(?:also|plus|and also|oh and|by the way)\b)/i)
    .map((s) => s.trim())
    .filter((s) => !isConversationalFiller(s));

  const exclusions = (brief.explicitExclusions ?? []).map((exc) => ({
    exc,
    tokens: exc.text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3)
  }));

  const websiteOnly = isWebsiteOnlyBaseline(brief);
  const primaryDeliverable = brief.items.find(
    (i) => i.tier === 'CONFIRMED' && i.category === 'DELIVERABLE'
  ) ?? brief.items.find((i) => i.tier === 'CONFIRMED');

  const normalizedBaseline = brief.items
    .filter((i) => i.tier === 'CONFIRMED')
    .map((i) => ({
      item: i,
      tokens: tokenizeScope(`${i.label} ${i.value} ${i.verbatimQuote ?? ''}`)
    }));

  const targetClauses =
    clauses.length > 0
      ? clauses
      : isConversationalFiller(newMessage)
        ? []
        : [newMessage.trim()];
  const diffs: ScopeDiffItem[] = [];

  for (const clause of targetClauses) {
    const rawClauseWords = clause
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3);
    const clauseWords = tokenizeScope(clause);

    let matchedExclusion: { id: string; text: string; overlap: number } | null = null;
    for (const entry of exclusions) {
      const overlap = rawClauseWords.filter((w) => entry.tokens.includes(w)).length;
      if (overlap >= 2 || (entry.tokens.length === 1 && overlap === 1)) {
        if (!matchedExclusion || overlap > matchedExclusion.overlap) {
          matchedExclusion = { id: entry.exc.id, text: entry.exc.text, overlap };
        }
      }
    }

    if (matchedExclusion) {
      diffs.push({
        id: `dif_${crypto.randomBytes(4).toString('hex')}`,
        requestedText: clause,
        verdict: 'OUT_OF_SCOPE',
        newMessageQuote: clause,
        baselineQuote: `Explicit Exclusion: ${matchedExclusion.text}`,
        matchedExclusionId: matchedExclusion.id,
        matchedExclusionText: matchedExclusion.text,
        rationale: `Matches explicit exclusion "${matchedExclusion.text}" recorded in your baseline.`,
        suggestedImpact: 'Quote as a separate Change Order or schedule into Phase 2.'
      });
      continue;
    }

    // Separate native/mobile/desktop application against a website-only baseline is ALWAYS a distinct product, never an addition to the website.
    if (isSeparateProductRequest(clause, websiteOnly)) {
      const websiteBaselineQuote =
        primaryDeliverable?.verbatimQuote ??
        (primaryDeliverable
          ? `${primaryDeliverable.label}: ${primaryDeliverable.value}`
          : `${brief.title} (website-only baseline)`);
      diffs.push({
        id: `dif_${crypto.randomBytes(4).toString('hex')}`,
        requestedText: clause,
        verdict: 'OUT_OF_SCOPE',
        newMessageQuote: clause,
        baselineQuote: websiteBaselineQuote,
        matchedExclusionId: null,
        matchedExclusionText: null,
        rationale:
          'This requests a distinct separate product/platform (native mobile application) rather than a website feature. Sharing the same business does not make it part of the approved website-only baseline, which remains preserved untouched.',
        suggestedImpact:
          'Scope as a separate project proposal — approved website baseline remains preserved.'
      });
      continue;
    }

    let bestMatch: { item: BriefDetail['items'][number]; overlap: number } | null = null;
    for (const entry of normalizedBaseline) {
      const overlap = clauseWords.filter((w) => entry.tokens.includes(w)).length;
      if (overlap > (bestMatch?.overlap ?? 0)) {
        bestMatch = { item: entry.item, overlap };
      }
    }

    const explicitAdditionCue =
      /\b(add|extra|new page|blog|cms|dark mode|admin panel|analytics|multi-language|translations|subscription|loyalty|push notifications|mobile app|redesign|change the deadline|earlier)\b/i.test(
        clause
      );

    let verdict: ScopeDiffItem['verdict'];
    let rationale: string;
    let suggestedImpact: string;
    let baselineQuote: string | null = null;

    if (bestMatch && bestMatch.overlap >= 2 && !explicitAdditionCue) {
      verdict = 'IN_SCOPE';
      baselineQuote =
        bestMatch.item.verbatimQuote ?? `${bestMatch.item.label}: ${bestMatch.item.value}`;
      rationale = `Directly aligns with agreed requirement "${bestMatch.item.label}".`;
      suggestedImpact = 'Included in current baseline — no change order required.';
    } else if (bestMatch && bestMatch.overlap >= 1) {
      verdict = 'GREY_AREA';
      baselineQuote =
        bestMatch.item.verbatimQuote ?? `${bestMatch.item.label}: ${bestMatch.item.value}`;
      rationale = `Touches existing requirement "${bestMatch.item.label}", but adds details not explicitly confirmed.`;
      suggestedImpact = 'Confirm effort boundary before starting.';
    } else {
      verdict = 'OUT_OF_SCOPE';
      baselineQuote = null;
      rationale = 'Not present anywhere in the confirmed baseline or original client wording.';
      suggestedImpact = 'Quote as a separate Change Order or schedule into Phase 2.';
    }

    diffs.push({
      id: `dif_${crypto.randomBytes(4).toString('hex')}`,
      requestedText: clause,
      verdict,
      newMessageQuote: clause,
      baselineQuote,
      matchedExclusionId: null,
      matchedExclusionText: null,
      rationale,
      suggestedImpact
    });
  }

  const inScopeCount = diffs.filter((d) => d.verdict === 'IN_SCOPE').length;
  const greyAreaCount = diffs.filter((d) => d.verdict === 'GREY_AREA').length;
  const outOfScopeCount = diffs.filter((d) => d.verdict === 'OUT_OF_SCOPE').length;
  const { changeOrderReply, optionsReply } = buildThreeOptionReply(brief, diffs, tone);

  return {
    briefId: brief.id,
    checkedAt,
    tone,
    summary: { inScopeCount, greyAreaCount, outOfScopeCount },
    diffs,
    changeOrderReply,
    optionsReply
  };
}
