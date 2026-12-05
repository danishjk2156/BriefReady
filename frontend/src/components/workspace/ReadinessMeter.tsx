import type { RequirementItem } from '../../types/briefready'
import { calculateReadiness } from '../../utils/readiness'

interface ReadinessMeterProps {
  requirements: RequirementItem[]
}

export function ReadinessMeter({ requirements }: ReadinessMeterProps) {
  const { confirmedCount, unclearCount, missingCount, totalCount, percentage } =
    calculateReadiness(requirements)

  const radius = 44
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (percentage / 100) * circumference

  return (
    <section
      aria-label="Scope Readiness Meter"
      className="br-glass-card-glow rounded-2xl p-5 sm:p-6"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-5">
          <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
            <svg className="h-28 w-28 -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
              <circle
                cx="56"
                cy="56"
                r={radius}
                stroke="rgba(56, 107, 255, 0.2)"
                strokeWidth="10"
                fill="none"
              />
              <circle
                cx="56"
                cy="56"
                r={radius}
                stroke="url(#readinessGradient)"
                strokeWidth="10"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-500 ease-out"
              />
              <defs>
                <linearGradient id="readinessGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#386BFF" />
                  <stop offset="100%" stopColor="#00D9FF" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-2xl font-extrabold text-[#F5F7FF]">
                {percentage}%
              </span>
              <span className="text-[10px] font-medium tracking-wider text-[#94A3C8] uppercase">
                Ready
              </span>
            </div>
          </div>

          <div>
            <h2 className="text-lg font-bold text-[#F5F7FF]">Scope Readiness Meter</h2>
            <p className="mt-1 text-xs text-[#94A3C8]">
              Formula:{' '}
              <code className="rounded bg-[#080B1E] px-1.5 py-0.5 font-mono text-[#00D9FF]">
                Confirmed / (Confirmed + Unclear + Missing) × 100
              </code>
            </p>
            <p className="mt-1.5 font-mono text-xs text-[#CBD5F5]">
              {totalCount === 0
                ? 'Awaiting analysed requirements'
                : `${confirmedCount} confirmed out of ${totalCount} total audited items`}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:min-w-[260px]">
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2.5 text-center">
            <p className="font-mono text-lg font-bold text-emerald-300">{confirmedCount}</p>
            <p className="text-[11px] font-medium text-emerald-200/85">Confirmed</p>
          </div>
          <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2.5 text-center">
            <p className="font-mono text-lg font-bold text-amber-300">{unclearCount}</p>
            <p className="text-[11px] font-medium text-amber-200/85">Unclear</p>
          </div>
          <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2.5 text-center">
            <p className="font-mono text-lg font-bold text-rose-300">{missingCount}</p>
            <p className="text-[11px] font-medium text-rose-200/85">Missing</p>
          </div>
        </div>
      </div>
    </section>
  )
}
