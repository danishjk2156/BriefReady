'use client'

import React from 'react'
import Link from 'next/link'
import { Moon, ShieldCheck, Sun } from 'lucide-react'
import { useTheme } from './ThemeContext'

interface AppHeaderProps {
  rightSlot?: React.ReactNode
}

export function AppHeader({ rightSlot }: AppHeaderProps) {
  const { theme, toggleTheme } = useTheme()

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--brand-soft)] text-[var(--brand)]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <span className="text-base font-bold tracking-tight text-[var(--text-primary)]">
            Brief<span className="text-[var(--brand)]">Ready</span>
          </span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          {rightSlot}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  )
}
