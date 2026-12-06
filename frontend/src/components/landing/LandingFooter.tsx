import React from 'react';
import Link from 'next/link';
import { BrandMark } from '@/components/ui/BrandMark';
import { LANDING_LINKS } from '@/components/landing/landingLinks';

export function LandingFooter() {
  return (
    <footer className="ink-section">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="flex flex-col gap-10 md:flex-row md:justify-between">
          <div className="max-w-xs">
            <BrandMark tone="onInk" />
            <p className="mt-4 text-sm leading-[1.6] text-[var(--on-ink-muted)]">
              Every requirement should have evidence. Every item should say where it came from.
            </p>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-3 text-sm sm:grid-cols-3">
            {LANDING_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-[var(--on-ink-muted)] hover:text-[var(--on-ink)]"
              >
                {link.label}
              </a>
            ))}
            <Link href="/start" className="font-semibold text-[var(--on-ink)] hover:underline">
              Start Your Brief
            </Link>
            <Link href="/new" className="text-[var(--on-ink-muted)] hover:text-[var(--on-ink)]">
              Skip to intake
            </Link>
          </nav>
        </div>

        <p className="mt-12 border-t border-[var(--ink-border)] pt-6 text-xs text-[var(--on-ink-muted)]">
          &copy; 2026 BriefReady
        </p>
      </div>
    </footer>
  );
}
