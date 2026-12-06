import { NextResponse } from 'next/server';
import { getBriefByToken, saveBrief } from '@/lib/server/store';

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const brief = getBriefByToken(token);

  if (!brief || !brief.activeClarityLink || brief.activeClarityLink.token !== token) {
    return NextResponse.json(
      { error: 'This Clarity Link has expired or been revoked.' },
      { status: 410 }
    );
  }

  const link = brief.activeClarityLink;
  if (link.status === 'EXPIRED' || link.status === 'REVOKED') {
    return NextResponse.json(
      { error: 'This Clarity Link has expired or been revoked.' },
      { status: 410 }
    );
  }

  if (Date.now() > new Date(link.expiresAt).getTime()) {
    link.status = 'EXPIRED';
    saveBrief(brief);
    return NextResponse.json(
      { error: 'This Clarity Link has expired.' },
      { status: 410 }
    );
  }

  return NextResponse.json({
    token: link.token,
    briefId: brief.id,
    briefTitle: brief.title,
    outputLanguage: brief.outputLanguage,
    detectedLanguage: brief.detectedLanguage,
    status: link.status,
    expiresAt: link.expiresAt,
    submittedAt: link.submittedAt ?? null,
    questions: brief.questions,
    receipt: brief.clarityReceipt ?? [],
  });
}
