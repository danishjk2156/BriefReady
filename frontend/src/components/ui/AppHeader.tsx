'use client';

import React from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export interface AppHeaderProps {
  variant?: 'workspace' | 'client';
}

export function AppHeader({ variant = 'workspace' }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#252C2E] bg-[#141819]/95 text-[#F1F2EE] backdrop-blur-md">
      <div className="mx-auto flex h-15 max-w-7xl items-center justify-between px-4 py-1.5 sm:px-6">
        <BrandMark tagline={variant === 'workspace'} tone="onInk" />

        <div className="flex items-center gap-2">
          {variant === 'workspace' ? (
            <>
              <Link
                href="/"
                className="hidden rounded-[8px] px-3 py-1.5 text-xs font-medium text-[#A7AFAB] transition-colors hover:bg-white/[0.06] hover:text-[#F1F2EE] md:inline-flex"
              >
                Title
              </Link>
              <Link
                href="/#how-it-works"
                className="hidden rounded-[8px] px-3 py-1.5 text-xs font-medium text-[#A7AFAB] transition-colors hover:bg-white/[0.06] hover:text-[#F1F2EE] lg:inline-flex"
              >
                Details
              </Link>
              <Link
                href="/workspace"
                className="hidden rounded-[8px] px-3 py-1.5 text-xs font-medium text-[#E5EAE8] transition-colors hover:bg-white/[0.06] hover:text-[#2BC0AE] sm:inline-flex"
              >
                Main
              </Link>
              <Link
                href="/workflow-3d"
                className="hidden rounded-[8px] px-3 py-1.5 text-xs font-medium text-[#E5EAE8] transition-colors hover:bg-white/[0.06] hover:text-[#2BC0AE] sm:inline-flex"
              >
                3D Workflow
              </Link>
              <Link
                href="/#trust"
                className="hidden rounded-[8px] px-3 py-1.5 text-xs font-medium text-[#A7AFAB] transition-colors hover:bg-white/[0.06] hover:text-[#F1F2EE] lg:inline-flex"
              >
                Extra Details
              </Link>
              <Link
                href="/workspace/new"
                className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-[var(--brand)] px-3.5 text-xs font-semibold text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Project</span>
              </Link>
            </>
          ) : (
            <span className="rounded-full border border-[#2C3538] bg-[#1B2123] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#9BB9E4]">
              Clarity Link · Client Sign-Off
            </span>
          )}
          <ThemeToggle className="!border-[#2E3638] !bg-[#1B2123] !text-[#D7DFDC] hover:!bg-[#242C2E]" />
        </div>
      </div>
    </header>
  );
}
