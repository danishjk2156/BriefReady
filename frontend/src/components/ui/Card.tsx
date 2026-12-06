import React from 'react';

export interface CardProps {
  title?: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function Card({ title, badge, children, className = '' }: CardProps) {
  return (
    <section
      className={`rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-5 ${className}`}
    >
      {title || badge ? (
        <header className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          {title ? (
            <h3 className="text-[15px] font-semibold leading-[1.4] text-[var(--text-primary)]">
              {title}
            </h3>
          ) : (
            <span />
          )}
          {badge ? <div className="shrink-0">{badge}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}
