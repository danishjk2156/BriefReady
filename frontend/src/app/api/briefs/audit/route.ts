import { NextResponse } from 'next/server';
import { z } from 'zod';
import { analyzeClientRequestAsync } from '@/lib/server/analyzer';
import { generateId, saveBrief } from '@/lib/server/store';

const auditSchema = z.object({
  rawMessage: z
    .string()
    .transform((s) => s.trim())
    .refine((s) => s.length >= 10, 'Client message must be at least 10 characters.')
    .refine((s) => s.length <= 10000, 'Client message must be 10,000 characters or fewer.'),
  sourceLanguage: z.string().default('auto'),
  outputLanguage: z.string().default('en'),
  inputMethod: z.enum(['paste', 'voice', 'sample']).default('paste'),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = auditSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid request payload.';
      return NextResponse.json({ error: firstIssue, issues: parsed.error.issues }, { status: 400 });
    }

    const { rawMessage, sourceLanguage, outputLanguage } = parsed.data;
    const brief = await analyzeClientRequestAsync(rawMessage, sourceLanguage, outputLanguage);
    saveBrief(brief);

    const response = NextResponse.json(brief, { status: 201 });
    response.cookies.set('br_session', generateId('sess'), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: 'Unable to parse audit request. Please try again.' },
      { status: 400 }
    );
  }
}
