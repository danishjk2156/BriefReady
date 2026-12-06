import {
  type ClarifyingQuestion,
  type LlmAuditOutput,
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
  '\u201B': "'"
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

/**
 * Normalizes both `rawMessage` and `quote` to Unicode NFC (required for
 * Tamil/Hindi combining vowel signs), then locates `quote` via:
 * 1. Exact substring match.
 * 2. Normalized match (smart quotes -> ASCII, collapsed whitespace,
 *    case-insensitive) mapped back to NFC `rawMessage` UTF-16 offsets.
 */
export function verifyQuoteOffset(
  rawMessage: string,
  quote: string | null | undefined
): VerifiedOffset | null {
  if (!quote || quote.trim().length === 0) {
    return null;
  }

  const nfcRaw = rawMessage.normalize('NFC');
  const nfcQuote = quote.normalize('NFC');

  const exactIndex = nfcRaw.indexOf(nfcQuote);
  if (exactIndex !== -1) {
    return {
      start: exactIndex,
      end: exactIndex + nfcQuote.length
    };
  }

  const trimmedQuote = nfcQuote.trim();
  const exactTrimmedIndex = nfcRaw.indexOf(trimmedQuote);
  if (exactTrimmedIndex !== -1) {
    return {
      start: exactTrimmedIndex,
      end: exactTrimmedIndex + trimmedQuote.length
    };
  }

  const normSource = normalizeWithIndexMap(nfcRaw);
  const normQuote = normalizeWithIndexMap(trimmedQuote).text;
  if (normQuote.length === 0) {
    return null;
  }

  const matchIdx = normSource.text.indexOf(normQuote);
  if (matchIdx === -1) {
    return null;
  }

  const start = normSource.origStarts[matchIdx];
  const end = normSource.origEnds[matchIdx + normQuote.length - 1];
  if (start === undefined || end === undefined || end <= start) {
    return null;
  }

  return { start, end };
}

export interface VerifiedAuditResult {
  nfcRawMessage: string;
  items: VerifiedAuditItem[];
  vagueTerms: VerifiedVagueTerm[];
  questions: ClarifyingQuestion[];
  downgradedCount: number;
  strippedVagueTermsCount: number;
}

/**
 * Zero-Fabrication Scoping Firewall:
 * - Normalizes `rawMessage` to NFC so all verified offsets slice accurately.
 * - Downgrades any CONFIRMED item whose `verbatimQuote` cannot be verified to UNCLEAR.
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

    const offset = verifyQuoteOffset(nfcRawMessage, item.verbatimQuote);
    if (offset) {
      return {
        ...item,
        verbatimQuote: nfcRawMessage.slice(offset.start, offset.end),
        verifiedOffset: offset,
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
        vagueTerm: item.vagueTerm ?? null,
        provenance
      };
    }

    return {
      ...item,
      value: 'To be confirmed',
      verbatimQuote: null,
      verifiedOffset: null,
      vagueTerm: item.vagueTerm ?? null,
      provenance
    };
  });

  const vagueTerms: VerifiedVagueTerm[] = [];
  for (const vt of audit.vagueTerms) {
    const quoteOffset = verifyQuoteOffset(nfcRawMessage, vt.quote);
    if (quoteOffset) {
      vagueTerms.push({
        term: vt.term,
        quote: nfcRawMessage.slice(quoteOffset.start, quoteOffset.end),
        risk: vt.risk,
        verifiedOffset: quoteOffset
      });
      continue;
    }

    const termOffset = verifyQuoteOffset(nfcRawMessage, vt.term);
    if (termOffset) {
      vagueTerms.push({
        term: vt.term,
        quote: nfcRawMessage.slice(termOffset.start, termOffset.end),
        risk: vt.risk,
        verifiedOffset: termOffset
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
