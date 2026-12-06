import type { BriefDetail, ClientQuestion } from '@/types/brief';

export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function formatQuestionsForCopy(questions: ClientQuestion[], briefTitle?: string): string {
  const header = briefTitle
    ? `Quick scope clarifications for "${briefTitle}":\n\n`
    : 'Quick scope clarifications before we finalize your quote:\n\n';

  const body = questions
    .map((q, index) => {
      const quoteLine = q.quotedContext ? `\n   (Context: "${q.quotedContext}")` : '';
      return `${index + 1}. [${q.priority}] ${q.question}${quoteLine}`;
    })
    .join('\n\n');

  return `${header}${body}\n\nReply inline or use our Clarity Link (${questions.length} open item${questions.length === 1 ? '' : 's'}) to lock these in.`;
}

export function formatBriefMarkdown(brief: BriefDetail): string {
  const lines: string[] = [
    `# ${brief.title}`,
    '',
    `- **Scope Readiness:** ${brief.readinessScore}%`,
    `- **Status:** ${brief.isLocked ? `Baseline Locked (${brief.lockedAt ?? ''})` : 'Draft Audit'}`,
    '',
    '## Confirmed & Audited Requirements',
    '',
  ];

  for (const item of brief.items) {
    const quote = item.verbatimQuote ? ` — Quote: "${item.verbatimQuote}"` : '';
    lines.push(
      `- **[${item.tier}] ${item.category} — ${item.label}:** ${item.value}${quote} _[${item.provenance.source}]_`
    );
  }

  lines.push('', '## Deliverables Checklist', '');
  for (const entry of brief.checklist) {
    const check = entry.completed ? 'x' : ' ';
    const statusTag = entry.isConfirmed ? '' : ' *(To be confirmed)*';
    lines.push(`- [${check}] ${entry.text}${statusTag}`);
  }

  if (brief.questions.length > 0) {
    lines.push('', '## Open Clarifying Questions', '');
    brief.questions.forEach((q, idx) => {
      lines.push(`${idx + 1}. **[${q.priority}]** ${q.question}`);
    });
  }

  return lines.join('\n');
}
