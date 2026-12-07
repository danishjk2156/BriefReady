import React from 'react';
import { CheckCircle2, Lock, UserCheck } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import type { ClarityLanguage, ClarityReceiptEntry } from '@/types/brief';

export interface ReceiptSummaryProps {
  briefTitle: string;
  submittedAt: string;
  receipt: ClarityReceiptEntry[];
  signerName?: string | null;
  signerRole?: string | null;
  language?: ClarityLanguage;
}

function getThankYouCopy(language: ClarityLanguage, briefTitle: string, signerName?: string | null) {
  const name = signerName?.trim();
  if (language === 'ta') {
    return {
      title: name
        ? `நன்றி, ${name}! உங்கள் பதில்கள் அனுப்பப்பட்டுவிட்டன.`
        : 'நன்றி! உங்கள் பதில்கள் அனுப்பப்பட்டுவிட்டன.',
      subtitle: name
        ? `நன்றி, ${name}! உங்கள் பதில்கள் அனுப்பப்பட்டுவிட்டன, இந்த இணைப்பு இப்போது மூடப்பட்டுள்ளது.`
        : 'உங்கள் பதில்கள் அனுப்பப்பட்டுவிட்டன, இந்த இணைப்பு இப்போது மூடப்பட்டுள்ளது.',
      receiptTitle: 'சரிபார்க்கப்பட்ட உறுதிப்படுத்தல் ரசீது',
      closedBadge: 'இணைப்பு மூடப்பட்டது · மாற்ற முடியாதது',
      delegatedLabel: '(ஃப்ரீலான்ஸர் முடிவுக்கு விடப்பட்டது)',
      footer: 'BriefReady மூலம் சரிபார்க்கப்பட்டது · ஒருங்கிணைந்த திட்ட வரைவு',
    };
  }
  if (language === 'hi') {
    return {
      title: name
        ? `धन्यवाद, ${name}! आपके उत्तर भेज दिए गए हैं।`
        : 'धन्यवाद! आपके उत्तर भेज दिए गए हैं।',
      subtitle: name
        ? `धन्यवाद, ${name}! आपके उत्तर भेज दिए गए हैं और यह लिंक अब बंद हो गया है।`
        : 'आपके उत्तर भेज दिए गए हैं और यह लिंक अब बंद हो गया है।',
      receiptTitle: 'सत्यापित पुष्टिकरण रसीद',
      closedBadge: 'लिंक बंद · केवल पढ़ने योग्य',
      delegatedLabel: '(फ्रीलांसर के विवेक पर)',
      footer: 'BriefReady द्वारा सत्यापित · संरेखित स्कोप बेसलाइन',
    };
  }
  return {
    title: name
      ? `Thank you, ${name}! Your responses have been sent and this link is now closed.`
      : 'Thank you! Your responses have been sent and this link is now closed.',
    subtitle: `Your answers for ${briefTitle} have been recorded and synced to the project brief. This Clarity Link is now permanently closed as an immutable read-only receipt.`,
    receiptTitle: 'Verified Confirmation Receipt',
    closedBadge: 'Link Closed · Read-Only',
    delegatedLabel: '(Client delegated)',
    footer: 'Verified with BriefReady · Aligned Scope Baseline (not a legal contract)',
  };
}

export function ReceiptSummary({
  briefTitle,
  submittedAt,
  receipt,
  signerName,
  signerRole,
  language = 'en',
}: ReceiptSummaryProps) {
  const copy = getThankYouCopy(language, briefTitle, signerName);

  return (
    <div className="space-y-5">
      <div className="rounded-[12px] border border-emerald-200 bg-emerald-50/90 p-5 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100">
        <div className="flex items-start gap-3.5">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white dark:bg-emerald-500">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wide text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300">
              <Lock className="h-3 w-3" aria-hidden="true" />
              {copy.closedBadge}
            </span>
            <h1 className="mt-2 text-xl font-bold leading-snug">{copy.title}</h1>
            <p className="mt-1.5 text-sm leading-relaxed opacity-90">{copy.subtitle}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-xs opacity-85">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Submitted {new Date(submittedAt).toLocaleString()}
              </span>
              {signerName ? (
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Confirmed by {signerName}
                  {signerRole ? ` (${signerRole})` : ''}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <Card title={copy.receiptTitle}>
        <dl className="divide-y divide-[var(--border)]">
          {receipt.map((entry) => {
            const isDelegated =
              entry.englishGloss === '[Client Delegated]' ||
              /delegated to freelancer/i.test(entry.answer || entry.value || '');
            return (
              <div key={entry.questionId ?? entry.itemId} className="py-3.5 first:pt-0 last:pb-0">
                <dt className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  <span>{entry.label ?? entry.itemId}</span>
                  {isDelegated ? (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium normal-case text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-400">
                      {copy.delegatedLabel}
                    </span>
                  ) : null}
                </dt>
                <dd className="mt-1 text-xs text-[var(--text-secondary)]">{entry.question}</dd>
                <dd
                  dir="auto"
                  className="mt-2 rounded-[8px] px-3 py-2 font-mono text-sm font-medium text-[var(--text-primary)] quote-block-confirmed"
                >
                  {entry.answer || entry.value}
                </dd>
                {entry.englishGloss && entry.englishGloss !== '[Client Delegated]' ? (
                  <dd className="mt-1.5 text-xs italic text-[var(--text-secondary)]">
                    English gloss: {entry.englishGloss}
                  </dd>
                ) : null}
              </div>
            );
          })}
        </dl>
      </Card>

      <p className="text-center font-mono text-[11px] text-[var(--text-muted)]">
        {copy.footer}
      </p>
    </div>
  );
}
