'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Menu, X } from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { LANDING_LINKS } from '@/components/landing/landingLinks';

export function LandingNav() {
  const [isOpen, setIsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  const close = () => setIsOpen(false);

  return (
    <header className="fixed inset-x-0 top-3 z-40 px-3 sm:top-4 sm:px-5">
      <nav
        aria-label="Primary"
        className={`mx-auto max-w-6xl rounded-[14px] border transition-colors duration-200 ${
          isScrolled || isOpen
            ? 'border-[#2D3537] bg-[#141819] shadow-[0_12px_32px_rgba(0,0,0,0.36)]'
            : 'border-[#262E30] bg-[#141819]/95'
        }`}
      >
        <div className="flex h-[58px] items-center justify-between gap-2 pe-2 ps-3 sm:gap-3 sm:pe-2.5 sm:ps-4">
          <div className="shrink-0">
            <BrandMark tone="onInk" />
          </div>

          <ul className="hidden items-center gap-1 lg:flex">
            {LANDING_LINKS.map((link) => (
              <li key={link.href} className="shrink-0">
                <Link
                  href={link.href}
                  className="inline-flex whitespace-nowrap rounded-[8px] px-3 py-2 text-[13.5px] font-medium text-[#B8C1BE] transition-colors duration-200 hover:bg-white/[0.06] hover:text-[#F1F2EE]"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle className="hidden !border-[#2E3638] !bg-[#1B2123] !text-[#D7DFDC] hover:!bg-[#242C2E] sm:inline-flex" />
            <Link
              href="/workspace"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[var(--brand)] px-3 text-xs font-semibold text-[var(--on-brand)] transition-colors duration-200 hover:bg-[var(--brand-hover)] sm:px-4 sm:text-[13.5px]"
            >
              <span>Start Brief</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <button
              type="button"
              aria-label={isOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={isOpen}
              aria-controls="landing-mobile-menu"
              onClick={() => setIsOpen((open) => !open)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[9px] text-[#F1F2EE] hover:bg-white/[0.08] lg:hidden"
            >
              {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <div
          id="landing-mobile-menu"
          className={`grid overflow-hidden transition-[grid-template-rows] duration-200 lg:hidden ${
            isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
          }`}
        >
          <ul className="min-h-0 overflow-hidden border-t border-[#262E30] px-2 py-1.5" inert={!isOpen}>
            {LANDING_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={close}
                  className="flex min-h-[44px] items-center rounded-[8px] px-3 text-[15px] font-medium text-[#E5EAE8] hover:bg-white/[0.06]"
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/workspace"
                onClick={close}
                className="flex min-h-[44px] items-center rounded-[8px] px-3 text-[15px] font-medium text-[#A7AFAB] hover:bg-white/[0.06] hover:text-[#F1F2EE]"
              >
                Open Workspace
              </Link>
            </li>
            <li className="flex items-center justify-between border-t border-[#262E30] px-3 py-3 sm:hidden">
              <span className="text-sm text-[#A7AFAB]">Theme</span>
              <ThemeToggle className="!border-[#2E3638] !bg-[#1B2123] !text-[#D7DFDC]" />
            </li>
          </ul>
        </div>
      </nav>
    </header>
  );
}
