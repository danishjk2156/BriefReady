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
        className={`mx-auto max-w-[1280px] rounded-[12px] border transition-colors duration-200 ${
          isScrolled || isOpen
            ? 'border-[#2B3E38] bg-[#15221F] shadow-[0_12px_32px_rgba(0,0,0,0.34)]'
            : 'border-[#253631] bg-[#15221F]/95'
        }`}
      >
        <div className="flex h-[60px] items-center justify-between gap-2 pe-2.5 ps-3 sm:gap-4 sm:pe-3 sm:ps-4">
          <div className="shrink-0">
            <BrandMark tone="onInk" />
          </div>

          <ul className="hidden items-center gap-1 lg:flex">
            {LANDING_LINKS.map((link) => (
              <li key={link.href} className="shrink-0">
                <Link
                  href={link.href}
                  className="inline-flex h-10 items-center whitespace-nowrap rounded-[8px] px-3 text-[13.5px] font-medium text-[#B4C2BC] transition-colors duration-200 hover:bg-white/[0.06] hover:text-[#F3EFE5]"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle className="hidden h-[42px] w-[42px] !border-[#2B3E38] !bg-[#1B2A25] !text-[#E6E2D8] hover:!bg-[#243831] sm:inline-flex" />
              <Link
                href="/workspace"
                className="inline-flex h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[#246B59] px-4 text-[13.5px] font-semibold text-[#FCFAF5] transition-colors duration-200 hover:bg-[#1B5546]"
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
              className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-[9px] text-[#F3EFE5] hover:bg-white/[0.08] lg:hidden"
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
