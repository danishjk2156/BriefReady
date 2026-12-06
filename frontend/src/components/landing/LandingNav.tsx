'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandMark';
import { ButtonLink, getButtonClasses } from '@/components/ui/Button';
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
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-colors duration-200 ${
        isScrolled || isOpen
          ? 'border-b border-[#382923] bg-[#171311]/95 backdrop-blur-md'
          : 'border-b border-transparent bg-transparent'
      }`}
    >
      <nav aria-label="Primary" className="mx-auto max-w-[1320px] px-5 sm:px-8 lg:px-10">
        <div className="flex h-[72px] items-center justify-between gap-4">
          {/* Brand upper left */}
          <div className="shrink-0">
            <BrandMark tone="onInk" />
          </div>

          {/* Restrained navigation upper right */}
          <div className="flex items-center gap-6">
            <ul className="hidden items-center gap-1 lg:flex">
              {LANDING_LINKS.map((link) => (
                <li key={link.href} className="shrink-0">
                  <Link
                    href={link.href}
                    className="inline-flex h-10 items-center whitespace-nowrap rounded-[8px] px-3.5 font-sans text-[14px] font-medium text-[#CBBDB3] transition-colors duration-200 hover:text-[#F4EFE8]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>

            <div className="flex shrink-0 items-center gap-2.5">
              <ThemeToggle surface="dark" size="sm" className="hidden sm:inline-flex" />
              <ButtonLink
                href="/workspace"
                variant="secondary"
                surface="dark"
                size="sm"
                className="h-10 px-4 text-[13.5px]"
              >
                Open Workspace
              </ButtonLink>
              <button
                type="button"
                aria-label={isOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={isOpen}
                aria-controls="landing-mobile-menu"
                onClick={() => setIsOpen((open) => !open)}
                className={`${getButtonClasses({ variant: 'icon', size: 'sm', surface: 'dark' })} lg:hidden`}
              >
                {isOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        <div
          id="landing-mobile-menu"
          className={`grid overflow-hidden transition-[grid-template-rows] duration-200 lg:hidden ${
            isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
          }`}
        >
          <ul className="min-h-0 overflow-hidden border-t border-[#382923] pb-4 pt-2" inert={!isOpen}>
            {LANDING_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={close}
                  className="flex min-h-[44px] items-center rounded-[8px] px-3 font-sans text-[15px] font-medium text-[#F4EFE8] hover:bg-white/[0.06]"
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li className="mt-2 flex items-center justify-between border-t border-[#382923] px-3 pt-3 sm:hidden">
              <span className="text-sm text-[#BFB0A6]">Theme</span>
              <ThemeToggle surface="dark" size="sm" />
            </li>
          </ul>
        </div>
      </nav>
    </header>
  );
}
