import React from 'react'

export interface CardProps {
  title?: string
  badge?: React.ReactNode
  children: React.ReactNode
  className?: string
}

export function Card({ title, badge, children, className = '' }: CardProps) {
  return (
    <section className={`br-surface-card p-5 ${className}`}>
      {(title || badge) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && (
            <h2 className="text-[18px] font-bold leading-[1.3] text-[var(--text-primary)]">
              {title}
            </h2>
          )}
          {badge}
        </div>
      )}
      {children}
    </section>
  )
}
