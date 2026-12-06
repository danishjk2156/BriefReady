import {
  type ClarifyingQuestion,
  type LlmAuditOutput,
  type QuoteMatchStatus,
  type VerifiedAuditItem,
  type VerifiedOffset,
  type VerifiedVagueTerm
} from '../schemas/audit.schema.js';

const SMART_QUOTE_MAP: Record<string, string> = {
  '\u201C': '"',
  '\u201D': '"',
  '\u201E': '"',
  '\u201F': '"',
  '\u00AB': '"',
  '\u00BB': '"',
  '\u2018': "'",
  '\u2019': "'",
  '\u201A': "'",
  '\u201B': "'",
  '\u2013': '-',
  '\u2014': '-'
};

interface NormalizedTextWithMap {
  text: string;
  origStarts: number[];
  origEnds: number[];
}

function normalizeWithIndexMap(nfcInput: string): NormalizedTextWithMap {
  const chars: string[] = [];
  const origStarts: number[] = [];
  const origEnds: number[] = [];

  let inWhitespace = false;
  let wsStart = -1;

  for (let i = 0; i < nfcInput.length; i++) {
    const ch = nfcInput[i]!;
    if (/\s/.test(ch)) {
      if (chars.length === 0) {
        continue;
      }
      if (!inWhitespace) {
        inWhitespace = true;
        wsStart = i;
      }
      continue;
    }

    if (inWhitespace) {
      chars.push(' ');
      origStarts.push(wsStart);
      origEnds.push(i);
      inWhitespace = false;
    }

    const unquoted = SMART_QUOTE_MAP[ch] ?? ch;
    const lowered = unquoted.toLowerCase();
    for (let j = 0; j < lowered.length; j++) {
      chars.push(lowered[j]!);
      origStarts.push(i);
      origEnds.push(i + 1);
    }
  }

  return {
    text: chars.join(''),
    origStarts,
    origEnds
  };
}

export interface QuoteMatchResult {
  offset: VerifiedOffset | null;
  matchStatus: QuoteMatchStatus | null;
}

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'want',
  'need',
  'have',
  'make',
  'please'
]);

function tokenizeWords(input: string): string[] {
  return input
    .normalize('NFC')
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u097f\u0b80-\u0bff]+/i)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

function charBigrams(word: string): Set<string> {
  const padded = ` ${word} `;
  const set = new Set<string>();
  for (let i = 0; i < padded.length - 1; i++) {
    set.add(padded.slice(i, i + 2));
  }
  return set;
}

function diceSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 3 || b.length < 3) return a === b ? 1 : 0;
  const bigA = charBigrams(a);
  const bigB = charBigrams(b);
  let shared = 0;
  for (const bg of bigA) {
    if (bigB.has(bg)) shared += 1;
  }
  return (2 * shared) / (bigA.size + bigB.size);
}

function locateParaphrasedSpan(nfcRaw: string, nfcQuote: string): VerifiedOffset | null {
  const quoteTokens = tokenizeWords(nfcQuote);
  if (quoteTokens.length < 2) return null;

  const segments = nfcRaw
    .split(/(?<=[.!?\n])/)
    .map((s) => s.trim())
    .filter(Boolean);

  let bestScore = 0;
  let bestSegment: string | null = null;

  for (const segment of segments.length > 0 ? segments : [nfcRaw]) {
    const segTokens = tokenizeWords(segment);
    if (segTokens.length === 0) continue;

    let matchedCount = 0;
    for (const qt of quoteTokens) {
      let bestWordSim = 0;
      for (const st of segTokens) {
        const sim = diceSimilarity(qt, st);
        if (sim > bestWordSim) bestWordSim = sim;
      }
      if (bestWordSim >= 0.6) {
        matchedCount += bestWordSim;
      }
    }

    const overlapRatio = matchedCount / quoteTokens.length;
    if (matchedCount >= 1.3 && overlapRatio >= 0.65 && overlapRatio > bestScore) {
      bestScore = overlapRatio;
      bestSegment = segment;
    }
  }

  if (!bestSegment) return null;
  const start = nfcRaw.indexOf(bestSegment);
  if (start === -1) return null;
  return { start, end: start + bestSegment.length };
}

/**
 * 3-tier Resilient Quote Matcher:
 * 1. `exact` — exact Unicode NFC substring offset
 * 2. `normalized` — NFC + collapsed whitespace + ASCII quotes/dashes + lowercase
 * 3. `paraphrased` — token-overlap threshold (>= 0.65) for typo-cleaned WhatsApp text
 */
export function verifyQuoteMatch(
  rawMessage: string,
  quote: string | null | undefined
): QuoteMatchResult {
  if (!quote || quote.trim().length === 0) {
    return { offset: null, matchStatus: null };
  }

  const nfcRaw = rawMessage.normalize('NFC');
  const nfcQuote = quote.normalize('NFC');

  const exactIndex = nfcRaw.indexOf(nfcQuote);
  if (exactIndex !== -1) {
    return {
      offset: { start: exactIndex, end: exactIndex + nfcQuote.length },
      matchStatus: 'exact'
    };
  }

  const trimmedQuote = nfcQuote.trim();
  const exactTrimmedIndex = nfcRaw.indexOf(trimmedQuote);
  if (exactTrimmedIndex !== -1) {
    return {
      offset: { start: exactTrimmedIndex, end: exactTrimmedIndex + trimmedQuote.length },
      matchStatus: 'exact'
    };
  }

  const normSource = normalizeWithIndexMap(nfcRaw);
  const normQuote = normalizeWithIndexMap(trimmedQuote).text;
  if (normQuote.length > 0) {
    const matchIdx = normSource.text.indexOf(normQuote);
    if (matchIdx !== -1) {
      const start = normSource.origStarts[matchIdx];
      const end = normSource.origEnds[matchIdx + normQuote.length - 1];
      if (start !== undefined && end !== undefined && end > start) {
        return {
          offset: { start, end },
          matchStatus: 'normalized'
        };
      }
    }
  }

  const fuzzySpan = locateParaphrasedSpan(nfcRaw, trimmedQuote);
  if (fuzzySpan) {
    return {
      offset: fuzzySpan,
      matchStatus: 'paraphrased'
    };
  }

  return { offset: null, matchStatus: null };
}

/**
 * Normalizes both `rawMessage` and `quote` to Unicode NFC (required for
 * Tamil/Hindi combining vowel signs), then locates `quote` via exact or
 * normalized substring matching.
 */
export function verifyQuoteOffset(
  rawMessage: string,
  quote: string | null | undefined
): VerifiedOffset | null {
  const match = verifyQuoteMatch(rawMessage, quote);
  if (match.matchStatus === 'exact' || match.matchStatus === 'normalized') {
    return match.offset;
  }
  return null;
}

export interface VerifiedAuditResult {
  nfcRawMessage: string;
  items: VerifiedAuditItem[];
  vagueTerms: VerifiedVagueTerm[];
  questions: ClarifyingQuestion[];
  downgradedCount: number;
  strippedVagueTermsCount: number;
}

const CONDITIONAL_HEDGE_RE =
  /\b(would be great if possible|if possible|nice to have|if budget allows|if time permits|if it goes well|maybe|might want|could also|possibly|perhaps|optional)\b/i;

const APPROXIMATE_DATE_RE =
  /\b(within the next month|within a month|next month|in a few weeks|few weeks|asap|as soon as possible|soon|before the holiday|sometime)\b/i;

const EXPLICIT_CALENDAR_DATE_RE =
  /\b(20\d{2}-\d{2}-\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|\d{1,2}\/\d{1,2}\/\d{2,4})\b/i;

const APPROXIMATE_BUDGET_RE =
  /\b(around|approx(?:imately)?|roughly|about|ballpark|maybe around)\s*(?:₹|rs\.?|inr|\$|€|£)?\s*\d/i;

function extractContainingClause(nfcRaw: string, start: number, end: number): string {
  const before = nfcRaw.slice(0, start);
  const after = nfcRaw.slice(end);
  const leftBoundary = Math.max(
    before.lastIndexOf('.'),
    before.lastIndexOf('!'),
    before.lastIndexOf('?'),
    before.lastIndexOf('\n'),
    before.lastIndexOf(';')
  );
  const clauseStart = leftBoundary >= 0 ? leftBoundary + 1 : 0;
  const rightMatch = /[.!?\n;]/.exec(after);
  const clauseEnd = rightMatch ? end + rightMatch.index : nfcRaw.length;
  return nfcRaw.slice(clauseStart, clauseEnd).trim();
}

function detectConditionalOrApproximateTerm(
  item: LlmAuditOutput['items'][number],
  matchedQuote: string,
  containingClause: string
): string | null {
  const quoteAndClause = `${matchedQuote} ${containingClause}`;
  const hedge = CONDITIONAL_HEDGE_RE.exec(matchedQuote) ?? CONDITIONAL_HEDGE_RE.exec(containingClause);
  if (hedge?.[1]) {
    // Only apply clause-level hedge if the quote itself is inside a conditional/optional clause
    // (avoid downgrading unrelated firm items in the same long sentence unless the clause is short or directly hedged)
    if (CONDITIONAL_HEDGE_RE.test(matchedQuote) || containingClause.length <= 160) {
      return hedge[1];
    }
  }

  if (item.category === 'DATE') {
    const approxDate = APPROXIMATE_DATE_RE.exec(quoteAndClause);
    if (approxDate?.[1] && !EXPLICIT_CALENDAR_DATE_RE.test(quoteAndClause)) {
      return approxDate[1];
    }
  }

  if (/(budget|cost|price|fee)/i.test(`${item.label} ${item.value} ${matchedQuote}`)) {
    const approxBudget = APPROXIMATE_BUDGET_RE.exec(quoteAndClause);
    if (approxBudget?.[1]) {
      return approxBudget[1];
    }
  }

  return null;
}

/**
 * Zero-Fabrication Scoping Firewall:
 * - Normalizes `rawMessage` to NFC so all verified offsets slice accurately.
 * - Downgrades any CONFIRMED item whose `verbatimQuote` cannot be verified to UNCLEAR.
 * - Downgrades any CONFIRMED item wrapped in optional/conditional or approximate phrasing to UNCLEAR.
 * - Strips unverified quotes on UNCLEAR items and sets `value: "To be confirmed"`.
 * - Enforces MISSING items to have `value: "To be confirmed"` and `verbatimQuote: null`.
 */
export function verifyAuditOutput(
  rawMessage: string,
  audit: LlmAuditOutput,
  timestamp: string = new Date().toISOString()
): VerifiedAuditResult {
  const nfcRawMessage = rawMessage.normalize('NFC');
  let downgradedCount = 0;
  let strippedVagueTermsCount = 0;

  const items: VerifiedAuditItem[] = audit.items.map((item) => {
    const provenance = {
      source: 'Original Request' as const,
      timestamp
    };

    if (item.tier === 'MISSING') {
      return {
        ...item,
        value: 'To be confirmed',
        verbatimQuote: null,
        verifiedOffset: null,
        vagueTerm: item.vagueTerm ?? null,
        provenance
      };
    }

    const match = verifyQuoteMatch(nfcRawMessage, item.verbatimQuote);
    if (match.offset) {
      const matchedQuote =
        match.matchStatus === 'paraphrased'
          ? item.verbatimQuote
          : nfcRawMessage.slice(match.offset.start, match.offset.end);

      if (item.tier === 'CONFIRMED') {
        const containingClause = extractContainingClause(
          nfcRawMessage,
          match.offset.start,
          match.offset.end
        );
        const hedgedTerm = detectConditionalOrApproximateTerm(
          item,
          matchedQuote ?? '',
          containingClause
        );
        if (hedgedTerm) {
          downgradedCount += 1;
          return {
            ...item,
            tier: 'UNCLEAR',
            value: 'To be confirmed',
            verbatimQuote: matchedQuote,
            verifiedOffset: match.offset,
            matchStatus: match.matchStatus,
            vagueTerm: item.vagueTerm ?? hedgedTerm,
            provenance
          };
        }
      }

      const resolvedValue =
        item.tier === 'CONFIRMED' && item.value.trim().toLowerCase() === 'to be confirmed'
          ? item.translatedGloss?.trim() || matchedQuote || item.label
          : item.value;
      return {
        ...item,
        value: resolvedValue,
        verbatimQuote: matchedQuote,
        verifiedOffset: match.offset,
        matchStatus: match.matchStatus,
        vagueTerm: item.vagueTerm ?? null,
        provenance
      };
    }

    if (item.tier === 'CONFIRMED') {
      downgradedCount += 1;
      return {
        ...item,
        tier: 'UNCLEAR',
        value: 'To be confirmed',
        verbatimQuote: null,
        verifiedOffset: null,
        matchStatus: null,
        vagueTerm: item.vagueTerm ?? null,
        provenance
      };
    }

    return {
      ...item,
      value: 'To be confirmed',
      verbatimQuote: null,
      verifiedOffset: null,
      matchStatus: null,
      vagueTerm: item.vagueTerm ?? null,
      provenance
    };
  });

  const vagueTerms: VerifiedVagueTerm[] = [];
  for (const vt of audit.vagueTerms) {
    const quoteMatch = verifyQuoteMatch(nfcRawMessage, vt.quote);
    if (quoteMatch.offset) {
      vagueTerms.push({
        term: vt.term,
        quote:
          quoteMatch.matchStatus === 'paraphrased'
            ? vt.quote
            : nfcRawMessage.slice(quoteMatch.offset.start, quoteMatch.offset.end),
        risk: vt.risk,
        verifiedOffset: quoteMatch.offset,
        matchStatus: quoteMatch.matchStatus
      });
      continue;
    }

    const termMatch = verifyQuoteMatch(nfcRawMessage, vt.term);
    if (termMatch.offset) {
      vagueTerms.push({
        term: vt.term,
        quote: nfcRawMessage.slice(termMatch.offset.start, termMatch.offset.end),
        risk: vt.risk,
        verifiedOffset: termMatch.offset,
        matchStatus: termMatch.matchStatus
      });
      continue;
    }

    strippedVagueTermsCount += 1;
  }

  const questions: ClarifyingQuestion[] = audit.questions.map((q) => {
    if (!q.quotedContext) {
      return { ...q, quotedContext: null };
    }
    const offset = verifyQuoteOffset(nfcRawMessage, q.quotedContext);
    return {
      ...q,
      quotedContext: offset ? nfcRawMessage.slice(offset.start, offset.end) : null
    };
  });

  return {
    nfcRawMessage,
    items,
    vagueTerms,
    questions,
    downgradedCount,
    strippedVagueTermsCount
  };
}
