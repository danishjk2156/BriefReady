import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export function FinalCta() {
  return (
    <section className="ink-section border-t border-[var(--ink-border)]">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.16em] text-[#35CCB8]">
          BriefReady — See the Scope. Understand the Details. Protect the Agreement.
        </p>
        <h2 className="mt-4 max-w-3xl font-display text-[36px] font-bold leading-[1.08] tracking-[-0.03em] text-[var(--on-ink)] sm:text-[50px]">
          From one informal client message to a scope you can{' '}
          <span className="font-serif text-[1.12em] font-normal italic text-[#45D6C3]">
            defend.
          </span>
        </h2>
        <p className="mt-4 max-w-xl text-[17px] leading-[1.65] text-[var(--on-ink-muted)]">
          Start with what your client actually said — map every requirement into a live 3D Scope Atlas in seconds.
        </p>
        <div className="mt-9 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/new"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-[10px] bg-[var(--brand)] px-7 text-[15px] font-semibold text-[var(--on-brand)] transition-colors duration-200 hover:bg-[var(--brand-hover)]"
          >
            Build Your Scope Atlas
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/start"
            className="inline-flex h-12 items-center justify-center rounded-[10px] border border-[var(--ink-border)] bg-[var(--ink-raised)] px-7 text-[15px] font-semibold text-[var(--on-ink)] transition-colors duration-200 hover:border-[#3E4C4F]"
          >
            Personalise Workspace
          </Link>
        </div>
      </div>
    </section>
  );
}
