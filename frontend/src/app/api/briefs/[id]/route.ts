import { NextResponse } from 'next/server';
import { z } from 'zod';
import { summarizeReadiness } from '@/lib/readiness';
import { deleteBriefById, generateId, getBriefById, saveBrief } from '@/lib/server/store';

const patchSchema = z.object({
  title: z.string().min(2).max(160).optional(),
  itemEdit: z
    .object({
      itemId: z.string().min(1),
      value: z.string().max(2000),
      tier: z.enum(['CONFIRMED', 'UNCLEAR', 'MISSING']).optional(),
      asAssumption: z.boolean().optional(),
      leaveUndecided: z.boolean().optional(),
      confirmationState: z
        .enum(['CLIENT_CONFIRMED', 'FREELANCER_ASSUMPTION', 'UNDECIDED'])
        .optional(),
    })
    .optional(),
  checklist: z
    .array(
      z.object({
        id: z.string(),
        text: z.string(),
        isConfirmed: z.boolean(),
        completed: z.boolean(),
      })
    )
    .optional(),
  questions: z
    .array(
      z.object({
        id: z.string(),
        itemId: z.string(),
        priority: z.enum(['HIGH', 'MEDIUM', 'LOW']),
        question: z.string(),
        whyItMatters: z.string().optional(),
        quotedContext: z.string().nullable().optional(),
        inputType: z.enum(['date_picker', 'option_pills', 'binary_toggle', 'text']),
        options: z.array(z.string()).optional(),
        deferred: z.boolean().optional(),
        isFollowUp: z.boolean().optional(),
      })
    )
    .optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const brief = getBriefById(id);
  if (!brief) {
    return NextResponse.json({ error: 'Brief not found.' }, { status: 404 });
  }
  return NextResponse.json(brief);
}

export async function PATCH(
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
        error:
          'This brief baseline is locked. Locked baselines cannot be edited directly — use ScopeGuard for mid-project changes.',
        code: 'BASELINE_LOCKED',
      },
      { status: 409 }
    );
  }

  try {
    const body = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const data = parsed.data;
    if (!brief.events) brief.events = [];

    if (data.title) {
      brief.title = data.title.trim();
    }

    if (data.itemEdit) {
      const target = brief.items.find((item) => item.id === data.itemEdit?.itemId);
      if (!target) {
        return NextResponse.json({ error: 'Audit item not found.' }, { status: 404 });
      }

      const previousValue = target.value;

      if (data.itemEdit.leaveUndecided) {
        // Explicit deferral: never fabricate a value or mark confirmed
        target.confirmationState = 'UNDECIDED';
        brief.questions = brief.questions.map((q) =>
          q.itemId === target.id ? { ...q, deferred: true } : q
        );
        brief.events.push({
          id: generateId('evt'),
          at: now,
          source: 'Manual Edit',
          kind: 'DEFERRED',
          itemId: target.id,
          title: `Left undecided: ${target.label}`,
          previousValue,
          newValue: 'To be confirmed (deferred)',
          note: 'Explicitly left open for later client sign-off.',
        });
      } else {
        const trimmed = data.itemEdit.value.trim();
        if (!trimmed) {
          return NextResponse.json({ error: 'Value cannot be empty.' }, { status: 400 });
        }

        target.value = trimmed;

        if (data.itemEdit.asAssumption) {
          // CRITICAL: Never mark freelancer assumptions as client-confirmed requirements
          target.tier = 'UNCLEAR';
          target.confirmationState = 'FREELANCER_ASSUMPTION';
          target.provenance = {
            source: 'Freelancer Draft',
            timestamp: now,
          };
          brief.questions = brief.questions.filter((q) => q.itemId !== target.id);
          brief.events.push({
            id: generateId('evt'),
            at: now,
            source: 'Freelancer Draft',
            kind: 'ASSUMPTION',
            itemId: target.id,
            title: `Freelancer proposed answer: ${target.label}`,
            previousValue,
            newValue: trimmed,
            note: 'Saved as a freelancer draft — still requires client confirmation via Clarity Link.',
          });
        } else {
          if (data.itemEdit.tier) {
            target.tier = data.itemEdit.tier;
          } else if (trimmed.toLowerCase() !== 'to be confirmed') {
            target.tier = 'CONFIRMED';
          }
          target.confirmationState =
            data.itemEdit.confirmationState ??
            (target.tier === 'CONFIRMED' ? 'FREELANCER_ASSUMPTION' : 'UNDECIDED');
          target.provenance = {
            source: 'Manual Edit',
            timestamp: now,
          };

          if (target.tier === 'CONFIRMED') {
            brief.unsettledDecisions = brief.unsettledDecisions.filter(
              (dec) => dec.relatedItemId !== target.id
            );
            brief.questions = brief.questions.filter((q) => q.itemId !== target.id);
          }

          brief.events.push({
            id: generateId('evt'),
            at: now,
            source: 'Manual Edit',
            kind: 'EDIT',
            itemId: target.id,
            title: `${target.label} updated`,
            previousValue,
            newValue: trimmed,
          });
        }
      }

      brief.readinessScore = summarizeReadiness(brief.items).score;
    }

    if (data.checklist) {
      brief.checklist = data.checklist;
    }

    if (data.questions) {
      brief.questions = data.questions;
    }

    saveBrief(brief);
    return NextResponse.json(brief);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const deleted = deleteBriefById(id);
  if (!deleted) {
    return NextResponse.json({ error: 'Brief not found.' }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
