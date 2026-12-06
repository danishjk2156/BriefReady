'use client';

import React, { useMemo } from 'react';
import { LazyAtlas } from '@/components/atlas/LazyAtlas';
import {
  CANONICAL_DEMO_TITLE,
  DEMO_EXAMPLES,
} from '@/components/landing/demoData';
import { buildSampleAtlas } from '@/lib/atlas/sampleAtlas';
import { summarizeReadiness } from '@/lib/readiness';

const EXAMPLE = DEMO_EXAMPLES[0];

export function HeroAtlas() {
  const graph = useMemo(buildSampleAtlas, []);
  const readiness = useMemo(() => summarizeReadiness(EXAMPLE.items), []);

  return (
    <div className="space-y-3">
      <div className="rounded-[14px] border border-[var(--ink-border)] bg-[var(--ink-raised)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-display text-[13.5px] font-semibold tracking-[-0.01em] text-[#F1F2EE]">
              {CANONICAL_DEMO_TITLE}
            </span>
            <span className="rounded-full border border-[#2F3A3D] bg-[#14191B] px-2 py-0.5 text-[10.5px] font-medium text-[#9DA8A5]">
              Illustrative sample
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-medium">
            <span className="inline-flex items-center gap-1.5 text-[#7AE0CE]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#26845D]" aria-hidden="true" />
              {readiness.confirmedCount} Confirmed
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#E8C589]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C58B3B]" aria-hidden="true" />
              {readiness.unclearCount} Unclear
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#A5B0AD]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#818A87]" aria-hidden="true" />
              {readiness.missingCount} Missing
            </span>
          </div>
        </div>

        <p className="mt-3 border-s-2 border-[#14A392] ps-3.5 text-[14px] font-normal leading-[1.6] text-[#E6ECEA]">
          &ldquo;{EXAMPLE.message}&rdquo;
        </p>
      </div>

      <LazyAtlas
        eager
        graph={graph}
        variant="hero"
        badge={`Sample 3D Atlas · ${CANONICAL_DEMO_TITLE}`}
      />
    </div>
  );
}
