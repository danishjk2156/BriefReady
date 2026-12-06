import React from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle } from 'lucide-react';

export interface StatusBadgeProps {
  tier: 'CONFIRMED' | 'UNCLEAR' | 'MISSING' | 'IN_SCOPE' | 'GREY_AREA' | 'OUT_OF_SCOPE';
  label?: string;
}

const CONFIG: Record<
  StatusBadgeProps['tier'],
  { defaultLabel: string; className: string; icon: 'check' | 'warn' | 'missing' }
> = {
  CONFIRMED: { defaultLabel: 'Confirmed', className: 'tier-confirmed', icon: 'check' },
  IN_SCOPE: { defaultLabel: 'In-Scope', className: 'tier-confirmed', icon: 'check' },
  UNCLEAR: { defaultLabel: 'Unclear', className: 'tier-unclear', icon: 'warn' },
  GREY_AREA: { defaultLabel: 'Grey Area', className: 'tier-unclear', icon: 'warn' },
  MISSING: { defaultLabel: 'Missing', className: 'tier-missing', icon: 'missing' },
  OUT_OF_SCOPE: { defaultLabel: 'Out-of-Scope', className: 'tier-danger', icon: 'missing' },
};

export function StatusBadge({ tier, label }: StatusBadgeProps) {
  const cfg = CONFIG[tier];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-5 ${cfg.className}`}
    >
      {cfg.icon === 'check' ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : cfg.icon === 'warn' ? (
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{label ?? cfg.defaultLabel}</span>
    </span>
  );
}
