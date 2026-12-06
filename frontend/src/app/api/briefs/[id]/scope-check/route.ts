import { NextResponse } from 'next/server';
import { z } from 'zod';
import { evaluateScopeCreepAsync } from '@/lib/server/analyzer';
import { generateId, getBriefById, saveBrief } from '@/lib/server/store';

const scopeCheckSchema = z.object({
  newMessage: z
    .string()
    .transform((s) => s.trim())
    .refine((s) => s.length >= 10, 'Paste at least 10 characters from the client message.'),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const brief = getBriefById(id);
  if (!brief) {
    return NextResponse.json({ error: 'Brief not found.' }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = scopeCheckSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid scope check request.' },
        { status: 400 }
      );
    }

    const result = await evaluateScopeCreepAsync(brief, parsed.data.newMessage);
    if (!brief.scopeChecks) brief.scopeChecks = [];
    brief.scopeChecks.unshift(result);
    brief.scopeChecks = brief.scopeChecks.slice(0, 20);

    if (!brief.events) brief.events = [];
    brief.events.push({
      id: generateId('evt'),
      at: result.checkedAt,
      source: 'ScopeGuard',
      kind: 'SCOPE_CHECK',
      title: `ScopeGuard check: ${result.summary.outOfScopeCount} out-of-scope, ${result.summary.greyAreaCount} grey area`,
      note: `${result.summary.inScopeCount} in-scope across ${result.diffs.length} requested items.`,
    });
    saveBrief(brief);

    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
}
