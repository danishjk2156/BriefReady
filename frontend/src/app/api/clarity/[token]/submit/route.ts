import { NextResponse } from 'next/server';
import { z } from 'zod';
import { summarizeReadiness } from '@/lib/readiness';
import { generateId, getBriefByToken, saveBrief } from '@/lib/server/store';
import type { ClarityReceiptEntry } from '@/types/brief';

const submitSchema = z.object({
  answers: z
    .array(
      z.object({
        itemId: z.string().min(1),
        value: z.string().transform((s) => s.trim()).refine((s) => s.length > 0, 'Answer cannot be empty.'),
        isCustom: z.boolean().default(false),
      })
    )
    .min(1, 'Please answer at least one open question before submitting.'),
});

export async function POST(
  request: Request,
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
  if (link.status === 'EXPIRED' || link.status === 'REVOKED' || Date.now() > new Date(link.expiresAt).getTime()) {
    link.status = 'EXPIRED';
    saveBrief(brief);
    return NextResponse.json({ error: 'This Clarity Link has expired.' }, { status: 410 });
  }

  if (link.status === 'SUBMITTED') {
    return NextResponse.json({
      status: 'SUBMITTED',
      submittedAt: link.submittedAt ?? new Date().toISOString(),
      receipt: brief.clarityReceipt ?? [],
    });
  }

  try {
    const body = await request.json();
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid clarity submission.' },
        { status: 400 }
      );
    }

    const submittedAt = new Date().toISOString();
    const receipt: ClarityReceiptEntry[] = [];
    const answeredItemIds = new Set<string>();

    for (const answer of parsed.data.answers) {
      const item = brief.items.find((i) => i.id === answer.itemId);
      const question = brief.questions.find((q) => q.itemId === answer.itemId);
      if (!item) continue;

      answeredItemIds.add(item.id);
      const previousValue = item.value;
      item.value = answer.value;
      item.tier = 'CONFIRMED';
      item.confirmationState = 'CLIENT_CONFIRMED';
      item.provenance = {
        source: 'Clarity Link',
        timestamp: submittedAt,
      };
      if (!brief.events) brief.events = [];
      brief.events.push({
        id: generateId('evt'),
        at: submittedAt,
        source: 'Clarity Link',
        kind: 'CLIENT_ANSWER',
        itemId: item.id,
        title: `Client confirmed: ${item.label}`,
        previousValue,
        newValue: answer.value,
        note: question?.question,
      });

      // Update corresponding checklist line if present
      const matchingChecklist = brief.checklist.find(
        (c) => !c.isConfirmed && c.text.toLowerCase().includes(item.label.toLowerCase())
      );
      if (matchingChecklist) {
        matchingChecklist.text = `${item.label} — ${answer.value}`;
        matchingChecklist.isConfirmed = true;
      }

      receipt.push({
        itemId: item.id,
        label: item.label,
        question: question?.question ?? item.label,
        answer: answer.value,
        isCustom: answer.isCustom,
        answeredAt: submittedAt,
      });
    }

    brief.unsettledDecisions = brief.unsettledDecisions.filter(
      (dec) => !dec.relatedItemId || !answeredItemIds.has(dec.relatedItemId)
    );
    brief.questions = brief.questions.filter((q) => !answeredItemIds.has(q.itemId));
    brief.readinessScore = summarizeReadiness(brief.items).score;
    brief.clarityReceipt = receipt;
    link.status = 'SUBMITTED';
    link.submittedAt = submittedAt;

    saveBrief(brief);

    return NextResponse.json({
      status: 'SUBMITTED',
      submittedAt,
      receipt,
    });
  } catch {
    return NextResponse.json({ error: 'Unable to process submission.' }, { status: 400 });
  }
}
