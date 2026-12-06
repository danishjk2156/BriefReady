'use client';

import React from 'react';
import { CheckCircle2, Quote, RotateCcw } from 'lucide-react';
import { CLARIFICATION_OPTIONS } from './storyTimeline';

export interface StoryClarificationCardProps {
  selectedOption: string | null;
  onChooseOption: (option: string | null) => void;
}

/**
 * Interactive contextual clarification card rendered in Scene 04 (CLARIFY).
 * Selecting an option updates ONLY the Design requirement node and its evidence connector
 * while leaving every other project node fixed in place.
 */
export function ClarificationCard3D({
  selectedOption,
  onChooseOption,
}: StoryClarificationCardProps) {
  return (
    <div
      aria-label="Interactive design direction clarification"
      className="pointer-events-auto w-full max-w-sm rounded-[14px] border border-[#D2AD70]/55 bg-[#1B2A25]/95 p-4 text-[#F3EFE5] shadow-[0_20px_48px_rgba(0,0,0,0.45)]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-medium tracking-[0.08em] text-[#D2AD70]">
          Design Cluster · Open Question
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold ${
            selectedOption
              ? 'border-[#83B49B]/50 bg-[#1B6B58]/30 text-[#B2D6C3]'
              : 'border-[#D2AD70]/50 bg-[#D2AD70]/15 text-[#E6CB9A]'
          }`}
        >
          {selectedOption ? (
            <>
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Confirmed
            </>
          ) : (
            'Unclear'
          )}
        </span>
      </div>

      <h3 className="mt-2 font-sans text-[15px] font-semibold leading-snug text-[#F3EFE5]">
        What design direction should the website follow?
      </h3>

      <p className="mt-2 flex items-center gap-1.5 rounded-[8px] border border-[#2B3E38] bg-[#15221F] px-2.5 py-1.5 font-mono text-[11px] text-[#B4C2BC]">
        <Quote className="h-3 w-3 shrink-0 text-[#D2AD70]" aria-hidden="true" />
        <span>Source evidence: &ldquo;modern&rdquo; [7..13]</span>
      </p>

      <div className="mt-3 space-y-1.5" role="radiogroup" aria-label="Design direction options">
        {CLARIFICATION_OPTIONS.map((option) => {
          const active = selectedOption === option;
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChooseOption(option)}
              className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-[9px] border px-3 py-2 text-left font-sans text-xs font-medium transition-colors ${
                active
                  ? 'border-[#83B49B] bg-[#1B6B58] text-[#FFFCF6]'
                  : 'border-[#2C4039] bg-[#15221F] text-[#E6E2D8] hover:border-[#D2AD70]'
              }`}
            >
              <span>{option}</span>
              {active ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>

      {selectedOption ? (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#2A3D37] pt-2.5 font-mono text-[10.5px] text-[#83B49B]">
          <span>Design node &amp; connector updated</span>
          <button
            type="button"
            onClick={() => onChooseOption(null)}
            className="inline-flex items-center gap-1 text-[#D2AD70] hover:underline"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        </div>
      ) : null}
    </div>
  );
}
