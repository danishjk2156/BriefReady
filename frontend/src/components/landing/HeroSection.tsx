import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { HeroAtlas } from '@/components/landing/HeroAtlas';

export function HeroSection() {
  return (
    <section id="hero" className="ink-section relative overflow-hidden">
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-24 sm:px-6 sm:pt-28 lg:pb-24 lg:pt-32">
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-[minmax(0,5.2fr)_minmax(0,6.3fr)] lg:gap-12">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-[var(--ink-border)] bg-[var(--ink-raised)] px-3.5 py-1.5 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#35CCB8]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#35CCB8]" aria-hidden="true" />
              Evidence-Backed Scope Blueprints
            </p>
            <h1 className="mt-5 font-display text-[36px] font-bold leading-[1.06] tracking-[-0.03em] text-[var(--on-ink)] sm:text-[46px] lg:text-[46px] xl:text-[54px]">
              Every project starts with a conversation. Make sure it ends with{' '}
              <span className="font-serif text-[1.12em] font-normal italic tracking-[-0.01em] text-[#45D6C3]">
                clarity.
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-[16.5px] leading-[1.7] text-[#B3BCB9]">
              Turn informal client messages into evidence-backed project blueprints. Understand
              every requirement, clarify missing decisions and protect your agreed scope.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/new"
                className="inline-flex h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-[var(--brand)] px-6 text-[15px] font-semibold text-[var(--on-brand)] transition-colors duration-200 hover:bg-[var(--brand-hover)]"
              >
                Build Your Scope Atlas
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="#flow"
                className="inline-flex h-12 shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] border border-[var(--ink-border)] bg-[var(--ink-raised)] px-6 text-[15px] font-semibold text-[var(--on-ink)] transition-colors duration-200 hover:border-[#3B4649]"
              >
                Explore the Experience
              </a>
            </div>
            <p className="mt-5 text-[12.5px] text-[#8E9895]">
              Direct intake at{' '}
              <Link href="/new" className="font-medium text-[#C9D2CF] hover:text-white">
                /new
              </Link>{' '}
              · Optional personalisation at{' '}
              <Link href="/start" className="font-medium text-[#C9D2CF] underline decoration-[#4C585B] underline-offset-4 hover:text-white">
                /start
              </Link>
            </p>
          </div>

          <HeroAtlas />
        </div>
      </div>
    </section>
  );
}
