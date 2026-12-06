import { NextResponse } from 'next/server';
import {
  generateToken,
  getBriefById,
  registerClarityToken,
  saveBrief,
} from '@/lib/server/store';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const brief = getBriefById(id);
  if (!brief) {
    return NextResponse.json({ error: 'Brief not found.' }, { status: 404 });
  }

  if (brief.isLocked) {
    return NextResponse.json(
      {
        error: 'Cannot generate a new Clarity Link for a locked baseline.',
        code: 'BASELINE_LOCKED',
      },
      { status: 409 }
    );
  }

  const origin =
    request.headers.get('origin') ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'http://localhost:3000';

  const token = generateToken();
  const createdAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const clarityLink = {
    token,
    url: `${origin.replace(/\/$/, '')}/c/${token}`,
    status: 'ACTIVE' as const,
    createdAt,
    expiresAt,
    submittedAt: null,
  };

  brief.activeClarityLink = clarityLink;
  saveBrief(brief);
  registerClarityToken(token, brief.id);

  return NextResponse.json(clarityLink, { status: 201 });
}
