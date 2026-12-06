import React from 'react';
import { clarityStatusLabel, latestActivity } from '@/lib/briefStatus';
import type { BriefDetail } from '@/types/brief';

export interface BriefStatusStripProps {
  brief: BriefDetail;
}

const formatStamp = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function BriefStatusStrip({ brief }: BriefStatusStripProps) {
  const last = latestActivity(brief);
  const facts = [
    { label: 'Status', value: brief.isLocked ? 'Baseline locked' : 'Draft' },
    { label: 'Readiness', value: `${brief.readinessScore}%` },
    { label: 'Last change', value: last ? formatStamp(last) : 'No activity yet' },
    { label: 'Clarity', value: clarityStatusLabel(brief.activeClarityLink) },
  ];

  return (
    <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs">
      {facts.map((fact) => (
        <div key={fact.label} className="flex gap-1.5">
          <dt className="text-[var(--text-muted)]">{fact.label}</dt>
          <dd className="font-medium text-[var(--text-primary)]">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}
