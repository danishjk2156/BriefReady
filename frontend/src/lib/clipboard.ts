import type { BriefDetail, ClientQuestion } from '@/types/brief'

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    return false
  }
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function formatQuestionsForClient(questions: ClientQuestion[]): string {
  if (questions.length === 0) return ''
  const lines = ['Hi! Quick questions to finalize your project scope:', '']
  questions.forEach((q, idx) => {
    lines.push(`${idx + 1}. [${q.priority}] ${q.question}`)
    if (q.quotedContext) {
      lines.push(`   Context: "${q.quotedContext}"`)
    }
  })
  return lines.join('\n')
}

export function formatBriefAsMarkdown(brief: BriefDetail): string {
  const confirmed = brief.items.filter((i) => i.tier === 'CONFIRMED')
  const unclear = brief.items.filter((i) => i.tier === 'UNCLEAR')
  const missing = brief.items.filter((i) => i.tier === 'MISSING')

  const sections: string[] = [
    `# ${brief.title}`,
    `Scope Readiness: ${brief.readinessScore}% | Status: ${brief.isLocked ? 'Baseline Locked' : 'Draft'}`,
    '',
    '## Confirmed Requirements',
    ...(confirmed.length > 0
      ? confirmed.map(
          (i) =>
            `- **[${i.category}] ${i.label}:** ${i.value}${
              i.verbatimQuote ? ` — _"${i.verbatimQuote}"_` : ''
            } (${i.provenance.source})`
        )
      : ['- None yet']),
    '',
    '## Unclear Requirements',
    ...(unclear.length > 0
      ? unclear.map(
          (i) =>
            `- **[${i.category}] ${i.label}:** ${i.value}${
              i.vagueTerm ? ` (Flagged: "${i.vagueTerm}")` : ''
            }`
        )
      : ['- None']),
    '',
    '## Missing (To be confirmed)',
    ...(missing.length > 0
      ? missing.map((i) => `- **[${i.category}] ${i.label}:** To be confirmed`)
      : ['- None']),
    '',
    '## Deliverables Checklist',
    ...brief.checklist.map(
      (c) => `- [${c.completed ? 'x' : ' '}] ${c.text}${c.isConfirmed ? '' : ' _(To be confirmed)_'}`
    ),
  ]

  return sections.join('\n')
}
