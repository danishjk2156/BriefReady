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
      <div className={`mx-auto max-w-[1280px] px-4 py-16 sm:px-6 sm:py-24 lg:px-8 ${className}`}>{children}</div>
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
      <h2 className="font-editorial text-[36px] font-medium leading-[1.03] tracking-[-0.025em] sm:text-[48px] lg:text-[56px]">
        {title}
      </h2>
      {lead ? <p className={`mt-4 font-sans text-[16.5px] leading-[1.65] ${leadColor}`}>{lead}</p> : null}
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
