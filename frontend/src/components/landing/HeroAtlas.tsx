'use client';

import React, { useMemo } from 'react';
import { LazyAtlas } from '@/components/atlas/LazyAtlas';
import { CANONICAL_DEMO_TITLE, DEMO_EXAMPLES } from '@/components/landing/demoData';
import { buildSampleAtlas } from '@/lib/atlas/sampleAtlas';
import { summarizeReadiness } from '@/lib/readiness';

const EXAMPLE = DEMO_EXAMPLES[0];

/**
 * Prominent architectural 3D Scope Atlas for the landing hero.
 * Zero overlapping callout cards; one quiet caption ledger sits below the 3D stage.
 */
export function HeroAtlas() {
  const graph = useMemo(buildSampleAtlas, []);
  const readiness = useMemo(() => summarizeReadiness(EXAMPLE.items), []);

  return (
    <div className="space-y-3">
      <LazyAtlas
        eager
        graph={graph}
        variant="hero"
        badge={`Scope Atlas · ${CANONICAL_DEMO_TITLE}`}
      />

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[#3B2C26] pt-3">
        <p className="max-w-md font-mono text-[11.5px] leading-[1.5] text-[#BFB0A6]">
          &ldquo;{EXAMPLE.message}&rdquo;
        </p>

        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[#D8DC79]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#D8DC79]" aria-hidden="true" />
            {readiness.confirmedCount} Confirmed
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#D5B46A]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#D5B46A]" aria-hidden="true" />
            {readiness.unclearCount} Unclear
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#A8988E]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#827871]" aria-hidden="true" />
            {readiness.missingCount} Missing
          </span>
        </div>
      </div>
    </div>
  );
}
