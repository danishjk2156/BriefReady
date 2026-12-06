import { NextResponse } from 'next/server';
import { getBriefById } from '@/lib/server/store';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const brief = getBriefById(id);
  if (!brief) {
    return NextResponse.json({ error: 'Brief not found.' }, { status: 404 });
  }

  return NextResponse.json({ scopeChecks: brief.scopeChecks ?? [] });
}
