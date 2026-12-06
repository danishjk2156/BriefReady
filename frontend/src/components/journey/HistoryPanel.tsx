import React from 'react';
import { Card } from '@/components/ui/Card';
import { buildHistory } from '@/lib/journey/history';
import type { BriefDetail } from '@/types/brief';

const formatStamp = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function HistoryPanel({ brief }: { brief: BriefDetail }) {
  const events = buildHistory(brief);
  const hasServerLogs = Boolean(brief.provenanceLogs && brief.provenanceLogs.length > 0);
  const hasAppendOnly = hasServerLogs || Boolean(brief.events && brief.events.length > 0);

  return (
    <div id="history" className="scroll-mt-24">
      <Card title="Decision &amp; Provenance History">
        <p className="mb-3 text-xs text-[var(--text-muted)]">
          {hasServerLogs
            ? 'Authoritative PostgreSQL provenance log (Original Request, Manual Edit, Clarity Link with English glosses for Tamil/Hindi answers, and Baseline Lock) — newest first.'
            : hasAppendOnly
            ? 'Append-only log of extractions, freelancer drafts, undecided deferrals, client Clarity Link confirmations, baseline locks, and ScopeGuard checks — newest first.'
            : 'Rebuilt from timestamps stored on this brief, newest first.'}
        </p>
        {events.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No timestamped events yet.</p>
        ) : (
          <ol className="space-y-2.5">
            {events.map((e) => (
              <li key={e.id} className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)]/40 px-3 py-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="rounded-full border border-[var(--border)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                    {e.source}
                  </span>
                  <time dateTime={e.at} className="font-mono text-[11px] text-[var(--text-muted)]">
                    {formatStamp(e.at)}
                  </time>
                </div>
                <p dir="auto" className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                  {e.title}
                </p>
                {e.detail ? (
                  <p dir="auto" className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {e.detail}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
