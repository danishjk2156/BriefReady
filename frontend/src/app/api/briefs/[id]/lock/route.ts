import { NextResponse } from 'next/server';
import { generateId, getBriefById, saveBrief } from '@/lib/server/store';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const brief = getBriefById(id);
  if (!brief) {
    return NextResponse.json({ error: 'Brief not found.' }, { status: 404 });
  }

  const lockedAt = new Date().toISOString();
  brief.isLocked = true;
  brief.lockedAt = lockedAt;
  if (brief.activeClarityLink?.status === 'ACTIVE') {
    brief.activeClarityLink.status = 'REVOKED';
  }
  if (!brief.events) brief.events = [];
  brief.events.push({
    id: generateId('evt'),
    at: lockedAt,
    source: 'Baseline Lock',
    kind: 'LOCK',
    title: 'Baseline locked for ScopeGuard',
    note: `Locked at ${brief.readinessScore}% readiness. Further direct edits are blocked (HTTP 409).`,
  });
  saveBrief(brief);

  return NextResponse.json(brief);
}
