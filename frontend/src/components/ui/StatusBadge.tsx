import React from 'react'

export interface StatusBadgeProps {
  tier: 'CONFIRMED' | 'UNCLEAR' | 'MISSING' | 'IN_SCOPE' | 'GREY_AREA' | 'OUT_OF_SCOPE'
  label?: string
}

const BADGE_STYLE_MAP: Record<StatusBadgeProps['tier'], { defaultLabel: string; style: React.CSSProperties }> = {
  CONFIRMED: {
    defaultLabel: 'Confirmed',
    style: {
      backgroundColor: 'var(--tier-confirmed-bg)',
      color: 'var(--tier-confirmed-text)',
      borderColor: 'var(--tier-confirmed-border)',
    },
  },
  IN_SCOPE: {
    defaultLabel: 'In-Scope',
    style: {
      backgroundColor: 'var(--tier-confirmed-bg)',
      color: 'var(--tier-confirmed-text)',
      borderColor: 'var(--tier-confirmed-border)',
    },
  },
  UNCLEAR: {
    defaultLabel: 'Unclear',
    style: {
      backgroundColor: 'var(--tier-unclear-bg)',
      color: 'var(--tier-unclear-text)',
      borderColor: 'var(--tier-unclear-border)',
    },
  },
  GREY_AREA: {
    defaultLabel: 'Grey Area',
    style: {
      backgroundColor: 'var(--tier-unclear-bg)',
      color: 'var(--tier-unclear-text)',
      borderColor: 'var(--tier-unclear-border)',
    },
  },
  MISSING: {
    defaultLabel: 'To be confirmed',
    style: {
      backgroundColor: 'var(--tier-missing-bg)',
      color: 'var(--tier-missing-text)',
      borderColor: 'var(--tier-missing-border)',
    },
  },
  OUT_OF_SCOPE: {
    defaultLabel: 'Out-of-Scope',
    style: {
      backgroundColor: 'var(--tier-missing-bg)',
      color: 'var(--tier-missing-text)',
      borderColor: 'var(--tier-missing-border)',
    },
  },
}

export function StatusBadge({ tier, label }: StatusBadgeProps) {
  const meta = BADGE_STYLE_MAP[tier]
  return (
    <span
      style={meta.style}
      className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[12px] font-medium leading-[1.5]"
    >
      {label ?? meta.defaultLabel}
    </span>
  )
}
