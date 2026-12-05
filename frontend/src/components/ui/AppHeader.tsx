'use client'

import React from 'react'
import Link from 'next/link'
import { Moon, ShieldCheck, Sun } from 'lucide-react'
import { useTheme } from './ThemeContext'

interface AppHeaderProps {
  showLandingNav?: boolean
  rightSlot?: React.ReactNode
}

export function AppHeader({ showLandingNav = false, rightSlot }: AppHeaderProps) {
  const { theme, toggleTheme } = useTheme()

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg-surface)]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--brand-soft)] text-[var(--brand)] dark:shadow-[0_0_18px_-6px_rgba(0,217,255,0.6)]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-base font-bold tracking-tight text-[var(--text-primary)]">
              Brief<span className="text-[var(--brand)]">Ready</span>
            </span>
            <span className="text-[10px] font-medium tracking-wider text-[var(--text-muted)] uppercase">
              Scoping Firewall
            </span>
          </span>
        </Link>

        {showLandingNav && (
          <nav
            aria-label="Primary"
            className="hidden items-center gap-6 text-sm font-medium text-[var(--text-secondary)] md:flex"
          >
            <a href="#how-it-works" className="transition-colors hover:text-[var(--text-primary)]">
              How It Works
            </a>
            <a href="#features" className="transition-colors hover:text-[var(--text-primary)]">
              Features
            </a>
            <a href="#benefits" className="transition-colors hover:text-[var(--text-primary)]">
              Benefits
            </a>
            <Link href="/workspace" className="transition-colors hover:text-[var(--brand)]">
              Workspace
            </Link>
          </nav>
        )}

        <div className="flex items-center gap-2 sm:gap-3">
          {rightSlot}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors hover:border-[var(--brand)] hover:text-[var(--text-primary)]"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  )
}
