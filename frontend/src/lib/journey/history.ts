import type { BriefDetail, ProvenanceSource } from '../../types/brief';

export type HistorySource = ProvenanceSource | 'Baseline Lock' | 'ScopeGuard';

export interface HistoryEvent {
  id: string;
  at: string;
  source: HistorySource;
  title: string;
  detail?: string;
}

const valid = (iso: string | null | undefined): iso is string => Boolean(iso) && !Number.isNaN(Date.parse(iso as string));

/**
 * Uses the append-only `brief.events` log when present so overwritten values and ScopeGuard
 * checks are preserved. Falls back to timestamp reconstruction for older briefs.
 */
export function buildHistory(brief: BriefDetail): HistoryEvent[] {
  // Prefer authoritative PostgreSQL provenanceLogs when returned by the Express backend
  if (brief.provenanceLogs && brief.provenanceLogs.length > 0) {
    const labelById = new Map(brief.items.map((i) => [i.id, i.label]));
    const out: HistoryEvent[] = brief.provenanceLogs
      .filter((p) => valid(p.createdAt))
      .map((p) => {
        const label = p.itemId === 'title' ? 'Brief title' : labelById.get(p.itemId) ?? p.itemId;
        const changeText =
          p.previousValue && p.previousValue !== p.newValue
            ? `${p.previousValue} → ${p.newValue}`
            : p.newValue;
        const glossPart = p.englishGloss ? ` · English gloss: ${p.englishGloss}` : '';
        return {
          id: `prov:${p.id}`,
          at: p.createdAt,
          source: p.sourceTag,
          title:
            p.sourceTag === 'Original Request'
              ? `Extracted: ${label}`
              : p.sourceTag === 'Clarity Link'
              ? `Client confirmed: ${label}`
              : `Updated: ${label}`,
          detail: `${changeText}${glossPart}`,
        };
      });

    if (valid(brief.lockedAt)) {
      out.push({ id: 'lock', at: brief.lockedAt, source: 'Baseline Lock', title: 'Baseline locked' });
    }
    for (const sc of brief.scopeChecks ?? []) {
      if (!valid(sc.checkedAt)) continue;
      out.push({
        id: `scope:${sc.checkedAt}`,
        at: sc.checkedAt,
        source: 'ScopeGuard',
        title: `Scope check: ${sc.summary.outOfScopeCount} out-of-scope · ${sc.summary.greyAreaCount} grey · ${sc.summary.inScopeCount} in-scope`,
        detail: `${sc.diffs.length} client clause${sc.diffs.length === 1 ? '' : 's'} checked against baseline`,
      });
    }
    return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }

  if (brief.events && brief.events.length > 0) {
    return brief.events
      .filter((e) => valid(e.at))
      .map((e) => {
        let detail: string | undefined;
        if (e.previousValue && e.newValue && e.previousValue !== e.newValue) {
          detail = `${e.previousValue} → ${e.newValue}${e.note ? ` · ${e.note}` : ''}`;
        } else if (e.newValue) {
          detail = `${e.newValue}${e.note ? ` · ${e.note}` : ''}`;
        } else if (e.note) {
          detail = e.note;
        }
        return {
          id: e.id,
          at: e.at,
          source: e.source,
          title: e.title,
          detail,
        };
      })
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }

  const events: HistoryEvent[] = [];
  const receipts = brief.clarityReceipt ?? [];
  const receiptIds = new Set(receipts.map((r) => r.itemId));

  const originalTimes: string[] = [];
  for (const item of brief.items) {
    const { source, timestamp } = item.provenance;
    if (!valid(timestamp)) continue;
    if (source === 'Original Request') {
      originalTimes.push(timestamp);
    } else if (!(source === 'Clarity Link' && receiptIds.has(item.id))) {
      events.push({ id: `item:${item.id}`, at: timestamp, source, title: `${item.label} updated`, detail: item.value });
    }
  }
  // Every item came from the one audit, but edits overwrite provenance, so the audit time is
  // read from the items that still carry it and the count is every item.
  if (originalTimes.length > 0) {
    const at = originalTimes.reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a));
    const count = brief.items.length;
    events.push({
      id: `orig:${at}`, at, source: 'Original Request',
      title: `${count} requirement${count === 1 ? '' : 's'} extracted from the original message`,
    });
  }

  for (const r of receipts) {
    if (!valid(r.answeredAt)) continue;
    events.push({
      id: `rcpt:${r.itemId}:${r.answeredAt}`, at: r.answeredAt, source: 'Clarity Link',
      title: `Client answered: ${r.label}`, detail: `${r.question} → ${r.answer}`,
    });
  }

  const link = brief.activeClarityLink;
  if (link?.status === 'SUBMITTED' && valid(link.submittedAt)) {
    events.push({ id: 'link:submitted', at: link.submittedAt, source: 'Clarity Link', title: 'Client submitted the Clarity Link' });
  }
  if (valid(brief.lockedAt)) {
    events.push({ id: 'lock', at: brief.lockedAt, source: 'Baseline Lock', title: 'Baseline locked' });
  }

  return events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
