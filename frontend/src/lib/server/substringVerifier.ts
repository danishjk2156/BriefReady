import type { AuditItem } from '../../types/brief';

export interface VerifiedQuote {
  quote: string;
  offset: { start: number; end: number };
  matchMode: 'exact' | 'normalized';
}

function normalizeChar(ch: string): string {
  switch (ch) {
    case '\u2018':
    case '\u2019':
    case '\u2032':
      return "'";
    case '\u201C':
    case '\u201D':
    case '\u2033':
      return '"';
    case '\u2013':
    case '\u2014':
      return '-';
    default:
      return ch.toLowerCase();
  }
}

interface NormalizedIndex {
  text: string;
  /** Maps each character index in `text` back to the start index in the original string. */
  map: number[];
}

function buildNormalizedIndex(input: string): NormalizedIndex {
  let out = '';
  const map: number[] = [];
  let inSpace = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      if (out.length > 0 && !inSpace) {
        out += ' ';
        map.push(i);
        inSpace = true;
      }
      continue;
    }
    inSpace = false;
    const norm = normalizeChar(ch);
    for (let k = 0; k < norm.length; k += 1) {
      out += norm[k];
      map.push(i);
    }
  }

  // Strip trailing space if any
  if (out.endsWith(' ')) {
    out = out.slice(0, -1);
    map.pop();
  }

  return { text: out, map };
}

/**
 * Deterministic two-pass substring verifier.
 * Pass 1: exact substring match in `rawMessage`.
 * Pass 2: smart-quote, dash, case, and whitespace-normalized match mapped back to exact
 * character offsets inside `rawMessage`. Never returns an offset that does not slice `rawMessage`.
 */
export function verifySubstringQuote(
  rawMessage: string,
  candidate: string | null | undefined
): VerifiedQuote | null {
  if (!candidate) return null;
  const trimmed = candidate.trim();
  if (!trimmed) return null;

  const exactIdx = rawMessage.indexOf(trimmed);
  if (exactIdx !== -1) {
    return {
      quote: rawMessage.slice(exactIdx, exactIdx + trimmed.length),
      offset: { start: exactIdx, end: exactIdx + trimmed.length },
      matchMode: 'exact',
    };
  }

  const normSource = buildNormalizedIndex(rawMessage);
  const normCandidate = buildNormalizedIndex(trimmed).text;
  if (!normCandidate) return null;

  const normIdx = normSource.text.indexOf(normCandidate);
  if (normIdx === -1) return null;

  const start = normSource.map[normIdx];
  const lastNormIdx = normIdx + normCandidate.length - 1;
  const end = normSource.map[lastNormIdx] + 1;

  if (start === undefined || end === undefined || end <= start || end > rawMessage.length) {
    return null;
  }

  return {
    quote: rawMessage.slice(start, end),
    offset: { start, end },
    matchMode: 'normalized',
  };
}

/**
 * Zero-Fabrication Guardrail:
 * - Every CONFIRMED item from the original message MUST have a verified verbatim quote inside `rawMessage`.
 *   If verification fails, it is downgraded to UNCLEAR and marked unverified rather than passed through.
 * - Every MISSING item is normalized to `value: "To be confirmed"` with null quote/offset.
 */
export function enforceZeroFabrication(rawMessage: string, items: AuditItem[]): AuditItem[] {
  return items.map((item) => {
    if (item.tier === 'MISSING') {
      return {
        ...item,
        value: 'To be confirmed',
        verbatimQuote: null,
        verifiedOffset: null,
        confirmationState: item.confirmationState ?? 'UNDECIDED',
      };
    }

    const verified = verifySubstringQuote(rawMessage, item.verbatimQuote);
    if (verified) {
      return {
        ...item,
        verbatimQuote: verified.quote,
        verifiedOffset: verified.offset,
        confirmationState:
          item.tier === 'CONFIRMED' && item.provenance.source === 'Original Request'
            ? 'CLIENT_CONFIRMED'
            : item.confirmationState,
      };
    }

    // Quote could not be verified in the source text: never pass through as CONFIRMED.
    if (item.provenance.source === 'Original Request') {
      return {
        ...item,
        tier: 'UNCLEAR',
        verbatimQuote: null,
        verifiedOffset: null,
        confirmationState: 'UNDECIDED',
      };
    }

    return item;
  });
}
