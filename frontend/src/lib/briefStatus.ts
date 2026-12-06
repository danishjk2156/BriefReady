import type { ActiveClarityLink, BriefDetail } from '@/types/brief';

const CLARITY_LABELS: Record<ActiveClarityLink['status'], string> = {
  ACTIVE: 'Clarity Link active',
  SUBMITTED: 'Client answered',
  EXPIRED: 'Clarity Link expired',
  REVOKED: 'Clarity Link revoked',
};

export function clarityStatusLabel(link: ActiveClarityLink | null | undefined): string {
  return link ? CLARITY_LABELS[link.status] : 'No Clarity Link';
}

/** Newest real timestamp on the brief; the API exposes no `updatedAt`, so this is derived. */
export function latestActivity(brief: BriefDetail): string | null {
  const stamps = [
    ...brief.items.map((i) => i.provenance.timestamp),
    ...(brief.clarityReceipt ?? []).map((r) => r.answeredAt),
    ...(brief.events ?? []).map((e) => e.at),
    ...(brief.scopeChecks ?? []).map((s) => s.checkedAt),
    brief.lockedAt,
  ].filter((s): s is string => Boolean(s) && !Number.isNaN(Date.parse(s as string)));

  if (stamps.length === 0) return null;
  return stamps.reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a));
}
