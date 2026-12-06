import React from 'react';

export interface StepProgressProps {
  current: number;
  total: number;
}

export function StepProgress({ current, total }: StepProgressProps) {
  return (
    <div
      role="progressbar"
      aria-label="Setup progress"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={current}
      aria-valuetext={`Step ${current} of ${total}`}
      className="flex items-center gap-3"
    >
      <span className="font-mono text-xs font-semibold text-[var(--text-secondary)]">
        {String(current).padStart(2, '0')} / {String(total).padStart(2, '0')}
      </span>
      <div className="flex flex-1 gap-1.5">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
              i < current ? 'bg-[var(--brand)]' : 'bg-[var(--border)]'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
