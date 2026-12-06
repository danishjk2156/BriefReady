import { NextResponse } from 'next/server';
import { z } from 'zod';
import { generateAdaptiveFollowUpAsync } from '@/lib/server/analyzer';
import { getBriefById, saveBrief } from '@/lib/server/store';

const followUpSchema = z.object({
  itemId: z.string().min(1),
  answer: z.string().min(1).max(2000),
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

  if (brief.isLocked) {
    return NextResponse.json(
      { error: 'Baseline is locked; follow-up questions cannot be added.' },
      { status: 409 }
    );
  }

  try {
    const body = await request.json();
    const parsed = followUpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid follow-up request.' },
        { status: 400 }
      );
    }

    const item = brief.items.find((i) => i.id === parsed.data.itemId);
    if (!item) {
      return NextResponse.json({ error: 'Requirement item not found.' }, { status: 404 });
    }

    const { questions: generated, engine } = await generateAdaptiveFollowUpAsync(
      brief,
      item,
      parsed.data.answer.trim()
    );

    const existingTexts = new Set(brief.questions.map((q) => q.question.toLowerCase()));
    const fresh = generated.filter((q) => !existingTexts.has(q.question.toLowerCase()));

    if (fresh.length > 0) {
      // Place fresh contextual follow-ups at the front so the interview surfaces them next.
      brief.questions = [...fresh, ...brief.questions];
      saveBrief(brief);
    }

    return NextResponse.json({
      questions: brief.questions,
      addedCount: fresh.length,
      engine,
    });
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
}
