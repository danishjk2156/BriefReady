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

/**
 * Composed, uncluttered Hero 3D Scope Atlas showcase.
 * One restrained editorial header strip above the full 6-cluster architectural blueprint.
 */
export function HeroAtlas() {
  const graph = useMemo(buildSampleAtlas, []);
  const readiness = useMemo(() => summarizeReadiness(EXAMPLE.items), []);

  return (
    <div className="space-y-3">
      <div className="rounded-[12px] border border-[#2B3E38] bg-[#1B2A25] px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="font-sans text-[13.5px] font-semibold text-[#F2EEE3]">
              {CANONICAL_DEMO_TITLE}
            </span>
            <span className="font-mono text-[11px] text-[#90A19A]">Sample blueprint</span>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-[#92AE9B]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#246B59]" aria-hidden="true" />
              {readiness.confirmedCount} Confirmed
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#D0B17C]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D0B17C]" aria-hidden="true" />
              {readiness.unclearCount} Unclear
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#B7C4BE]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#7C7E77]" aria-hidden="true" />
              {readiness.missingCount} Missing
            </span>
          </div>
        </div>

        <p className="mt-2.5 border-s-2 border-[#92AE9B] ps-3 font-sans text-[13.5px] leading-[1.55] text-[#E6E2D8]">
          &ldquo;{EXAMPLE.message}&rdquo;
        </p>
      </div>

      <LazyAtlas
        eager
        graph={graph}
        variant="hero"
        badge={`Scope Atlas · ${CANONICAL_DEMO_TITLE}`}
      />
    </div>
  );
}
