'use client';

import React, { useMemo, useState } from 'react';
import { LazyAtlas } from '@/components/atlas/LazyAtlas';
import { ChangeOrderReplyCard } from '@/components/guard/ChangeOrderReplyCard';
import { ScopeDiffCard } from '@/components/guard/ScopeDiffCard';
import { EvidenceText, type EvidenceMark } from '@/components/landing/EvidenceText';
import { IllustrativeTag, SectionHeading } from '@/components/landing/LandingSection';
import { SCOPE_GUARD_DEMO } from '@/components/landing/demoData';
import { buildScopeGuardAtlas } from '@/components/landing/scopeGuardAtlas';

function marksFor(text: string, pick: (d: (typeof SCOPE_GUARD_DEMO.diffs)[number]) => string | null | undefined) {
  const marks: EvidenceMark[] = [];
  for (const diff of SCOPE_GUARD_DEMO.diffs) {
    const quote = pick(diff);
    if (!quote) continue;
    const start = text.indexOf(quote);
    if (start < 0) continue;
    marks.push({ id: diff.id, start, end: start + quote.length, tone: diff.verdict });
  }
  return marks;
}

const BASELINE_MARKS = marksFor(SCOPE_GUARD_DEMO.baseline, (d) => d.baselineQuote);
const NEW_MARKS = marksFor(SCOPE_GUARD_DEMO.newMessage, (d) => d.newMessageQuote);

type VerdictView = 'cards' | 'atlas';

export function ScopeGuardShowcase() {
  const [view, setView] = useState<VerdictView>('cards');
  const graph = useMemo(buildScopeGuardAtlas, []);

  return (
    <div id="scope-guard" className="scroll-mt-24">
      <SectionHeading
        title="After the agreement, every new request gets checked against it."
        lead="Lock the baseline, paste the client's next message, and see which parts are covered, which are unclear and which are new work. Each verdict shows the words from both sides."
      />

      <div className="mt-10 flex justify-end">
        <IllustrativeTag />
      </div>

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
          <p className="text-sm font-semibold">Locked baseline</p>
          <EvidenceText
            text={SCOPE_GUARD_DEMO.baseline}
            marks={BASELINE_MARKS}
            className="mt-3 text-[13px]"
          />
        </div>
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] p-5">
          <p className="text-sm font-semibold">New client message</p>
          <EvidenceText
            text={SCOPE_GUARD_DEMO.newMessage}
            marks={NEW_MARKS}
            className="mt-3 text-[13px]"
          />
        </div>
      </div>

      <div role="group" aria-label="Verdict view" className="mt-6 inline-flex rounded-full border border-[var(--border)] p-1">
        {(['cards', 'atlas'] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={view === option}
            onClick={() => setView(option)}
            className={`min-h-[44px] rounded-full px-4 text-sm font-semibold sm:min-h-9 ${
              view === option ? 'bg-[var(--brand)] text-[var(--on-brand)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            {option === 'cards' ? 'Cards' : 'Scope Atlas'}
          </button>
        ))}
      </div>

      {view === 'cards' ? (
        <div className="mt-4 space-y-3">
          {SCOPE_GUARD_DEMO.diffs.map((diff) => (
            <ScopeDiffCard key={diff.id} diff={diff} />
          ))}
        </div>
      ) : (
        <div className="mt-4">
          <LazyAtlas graph={graph} variant="section" badge="Sample data" />
        </div>
      )}

      <div className="mt-4">
        <ChangeOrderReplyCard initialReply={SCOPE_GUARD_DEMO.changeOrderReply} />
      </div>
      <p className="mt-3 text-sm text-[var(--text-muted)]">
        The reply is a draft. BriefReady never sends it for you.
      </p>
    </div>
  );
}
