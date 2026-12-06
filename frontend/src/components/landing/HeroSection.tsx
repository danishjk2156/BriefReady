import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { HeroAtlas } from '@/components/landing/HeroAtlas';

export function HeroSection() {
  return (
    <section id="hero" className="ink-section relative overflow-hidden">
      <div className="mx-auto max-w-[1280px] px-4 pb-20 pt-24 sm:px-6 sm:pt-28 lg:px-8 lg:pb-24 lg:pt-32">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Deliberate 5-column editorial hierarchy */}
          <div className="lg:col-span-5">
            <p className="font-mono text-xs font-medium tracking-[0.08em] text-[#83B49B]">
              BriefReady · Scope Architecture
            </p>
            <h1 className="mt-4 font-editorial text-[42px] font-medium leading-[1.04] tracking-[-0.02em] text-[#F3EFE5] sm:text-[52px] lg:text-[54px] xl:text-[60px]">
              Every project starts with a conversation.
              <span className="mt-2 block">
                Make sure it ends with{' '}
                <em className="font-normal italic text-[#D2AD70]">clarity.</em>
              </span>
            </h1>
            <p className="mt-6 max-w-md font-sans text-[16px] leading-[1.65] text-[#B4C2BC]">
              Turn informal client messages into structured, evidence-backed project blueprints.
              Verify every requirement against exact source wording, resolve open decisions, and
              protect your approved baseline.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/workspace"
                className="inline-flex h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B6B58] px-6 font-sans text-[15px] font-semibold text-[#FFFCF6] transition-colors duration-200 hover:bg-[#145445]"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="#atlas"
                className="inline-flex h-12 shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] border border-[#2C423B] bg-[#1B2A25] px-6 font-sans text-[15px] font-medium text-[#F3EFE5] transition-colors duration-200 hover:border-[#83B49B]"
              >
                Explore Scope Atlas
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#263832] pt-5 font-mono text-[11.5px] text-[#8FA099]">
              <span>Exact quote offsets</span>
              <span>Six scope clusters</span>
              <Link
                href="/workspace/new"
                className="text-[#D2AD70] underline decoration-[#D2AD70]/45 underline-offset-4 hover:text-[#F3EFE5]"
              >
                Start blank audit →
              </Link>
            </div>
          </div>

          {/* Deliberate 7-column expansive architectural 3D Scope Atlas */}
          <div className="lg:col-span-7">
            <HeroAtlas />
          </div>
        </div>
      </div>
    </section>
  );
}
