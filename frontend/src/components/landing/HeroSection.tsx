import React from 'react';
import { HeroAtlas } from '@/components/landing/HeroAtlas';
import { ButtonLink } from '@/components/ui/Button';

const WORKFLOW_STAGES = [
  {
    number: '01',
    title: 'Capture',
    detail: 'Paste raw client messages, PDFs, or voice notes without losing wording.',
  },
  {
    number: '02',
    title: 'Understand',
    detail: 'Separate confirmed facts, subjective phrasing, and unstated gaps.',
  },
  {
    number: '03',
    title: 'Verify',
    detail: 'Resolve open decisions through a no-login Clarity Link.',
  },
  {
    number: '04',
    title: 'Protect',
    detail: 'Lock your baseline and evaluate mid-project requests with ScopeGuard.',
  },
] as const;

export function HeroSection() {
  return (
    <section id="hero" className="hero-ember-surface relative overflow-hidden">
      <div className="mx-auto flex min-h-[min(100svh,900px)] max-w-[1320px] flex-col justify-between px-5 pb-10 pt-24 sm:px-8 sm:pt-28 lg:px-10 lg:pb-12 lg:pt-28">
        {/* Asymmetrical editorial split: oversized display left, architectural 3D right */}
        <div className="my-auto grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-6 lg:pr-4">
            <p className="font-mono text-[11.5px] font-medium uppercase tracking-[0.16em] text-[#E5A18D]">
              BriefReady · Architectural Scope Intelligence
            </p>

            <h1 className="mt-5 font-editorial text-[52px] font-medium leading-[0.94] tracking-[-0.03em] text-[#F4EFE8] sm:text-[68px] lg:text-[82px] xl:text-[92px]">
              Verified scope,
              <br />
              before work
              <br />
              <em className="font-normal italic text-[#E5A18D]">begins.</em>
            </h1>

            <p className="mt-6 max-w-[440px] font-sans text-[16px] leading-[1.65] text-[#CBBDB3]">
              Turn informal client messages into structured, evidence-backed blueprints. Anchor
              every requirement to exact source quotes, clarify open decisions, and protect your
              approved baseline.
            </p>

            <div className="mt-7 flex flex-col items-start gap-3.5 sm:flex-row sm:items-center">
              <ButtonLink href="/workspace" variant="marketingPrimary" size="md">
                Build Your Scope Atlas
              </ButtonLink>
              <ButtonLink href="#flow" variant="secondary" surface="dark" size="lg" className="h-[52px]">
                Explore 3D Workflow
              </ButtonLink>
            </div>
          </div>

          <div className="lg:col-span-6">
            <HeroAtlas />
          </div>
        </div>

        {/* Four numbered workflow stages along the hero floor */}
        <div
          aria-label="BriefReady workflow stages"
          className="mt-10 grid grid-cols-1 gap-5 border-t border-[#3B2C26] pt-6 sm:grid-cols-2 lg:mt-10 lg:grid-cols-4 lg:gap-8"
        >
          {WORKFLOW_STAGES.map((stage) => (
            <div key={stage.number} className="group flex flex-col">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-[11.5px] font-medium tracking-[0.08em] text-[#F05A36]">
                  {stage.number}
                </span>
                <span className="font-sans text-[16px] font-semibold tracking-[-0.015em] text-[#F4EFE8]">
                  {stage.title}
                </span>
              </div>
              <p className="mt-2 font-sans text-[13.5px] leading-[1.55] text-[#A8988E]">
                {stage.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
