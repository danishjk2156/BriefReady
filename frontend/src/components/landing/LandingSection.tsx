import React from 'react';

export interface LandingSectionProps {
  id?: string;
  tone?: 'light' | 'surface' | 'ink';
  children: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<LandingSectionProps['tone']>, string> = {
  light: 'bg-[var(--bg-app)] text-[var(--text-primary)]',
  surface: 'bg-[var(--bg-surface)] text-[var(--text-primary)]',
  ink: 'ink-section',
};

export function LandingSection({
  id,
  tone = 'light',
  children,
  className = '',
}: LandingSectionProps) {
  return (
    <section id={id} className={TONE_CLASSES[tone]}>
      <div className={`mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-24 ${className}`}>{children}</div>
    </section>
  );
}

export interface SectionHeadingProps {
  title: string;
  lead?: string;
  tone?: 'light' | 'ink';
  className?: string;
}

export function SectionHeading({ title, lead, tone = 'light', className = '' }: SectionHeadingProps) {
  const leadColor = tone === 'ink' ? 'text-[var(--on-ink-muted)]' : 'text-[var(--text-secondary)]';
  return (
    <div className={`max-w-3xl ${className}`}>
      <h2 className="font-display text-[32px] font-extrabold leading-[1.1] tracking-tight sm:text-[44px]">
        {title}
      </h2>
      {lead ? <p className={`mt-4 text-[17px] leading-[1.65] ${leadColor}`}>{lead}</p> : null}
    </div>
  );
}

export function IllustrativeTag({ children = 'Illustrative example, not a live result' }: { children?: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
      {children}
    </span>
  );
}
