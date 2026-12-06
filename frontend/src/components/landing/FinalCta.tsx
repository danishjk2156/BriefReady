import React from 'react';
import { ButtonLink } from '@/components/ui/Button';

export function FinalCta() {
  return (
    <section className="ink-section border-t border-[#3B2C26]">
      <div className="mx-auto max-w-[1320px] px-5 py-20 sm:px-8 sm:py-28 lg:px-10">
        <p className="font-mono text-[11.5px] font-medium uppercase tracking-[0.16em] text-[#E5A18D]">
          BriefReady — See the Scope. Understand the Details. Protect the Agreement.
        </p>
        <h2 className="mt-5 max-w-3xl font-editorial text-[42px] font-medium leading-[1.02] tracking-[-0.025em] text-[#F4EFE8] sm:text-[56px] lg:text-[64px]">
          From one informal client message to a scope you can{' '}
          <em className="font-normal italic text-[#D5B46A]">defend.</em>
        </h2>
        <p className="mt-5 max-w-xl font-sans text-[16.5px] leading-[1.65] text-[#CBBDB3]">
          Start with what your client actually said — map every requirement into a live 3D Scope Atlas in seconds.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-3.5">
          <ButtonLink href="/workspace" variant="marketingPrimary" size="md">
            Build Your Scope Atlas
          </ButtonLink>
          <ButtonLink href="/workspace/new" variant="secondary" surface="dark" size="lg" className="h-[52px]">
            Start Blank Audit
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
