import { NavLink } from 'react-router-dom'
import {
  FileSearch,
  History,
  LayoutDashboard,
  Link2,
  Lock,
  ShieldAlert,
} from 'lucide-react'
import { useBriefContext } from '../../context/BriefContext'
import { calculateReadiness } from '../../utils/readiness'

interface SidebarProps {
  open: boolean
  onClose: () => void
}

const NAV_ITEMS = [
  {
    to: '/workspace',
    label: 'Workspace Audit',
    subtitle: 'Three-Tier & Readiness',
    icon: LayoutDashboard,
  },
  {
    to: '/clarity-link',
    label: 'Clarity Link',
    subtitle: 'Client Clarification',
    icon: Link2,
  },
  {
    to: '/baseline',
    label: 'Baseline Lock',
    subtitle: 'Snapshot & Sign-Off',
    icon: Lock,
  },
  {
    to: '/scope-guard',
    label: 'Scope Creep Guard',
    subtitle: 'Compare New Requests',
    icon: ShieldAlert,
  },
  {
    to: '/provenance',
    label: 'Provenance Trail',
    subtitle: 'Evidence & Audit Log',
    icon: History,
  },
]

export function Sidebar({ open, onClose }: SidebarProps) {
  const { brief } = useBriefContext()
  const readiness = brief ? calculateReadiness(brief.requirements) : null

  return (
    <>
      {open && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-30 bg-[#040614]/70 backdrop-blur-sm lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 mt-16 flex w-68 flex-col border-r border-[#386BFF]/20 bg-[#0D1330]/95 px-4 py-6 backdrop-blur-xl transition-transform duration-200 lg:static lg:z-auto lg:mt-0 lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="mb-5 rounded-xl border border-[#386BFF]/25 bg-[#111B38]/80 p-3.5">
          <div className="flex items-center justify-between text-xs text-[#94A3C8]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <FileSearch className="h-3.5 w-3.5 text-[#00D9FF]" />
              Active Brief
            </span>
            {brief?.baselineLocked && (
              <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                LOCKED
              </span>
            )}
          </div>
          <p className="mt-1.5 truncate text-sm font-semibold text-[#F5F7FF]">
            {brief ? brief.title : 'No Brief Analysed Yet'}
          </p>
          <p className="mt-1 font-mono text-xs text-[#94A3C8]">
            {readiness
              ? `Readiness: ${readiness.percentage}% (${readiness.confirmedCount}/${readiness.totalCount})`
              : 'Paste a client request to start'}
          </p>
        </div>

        <nav aria-label="Workspace sections" className="flex flex-1 flex-col gap-1.5">
          {NAV_ITEMS.map(({ to, label, subtitle, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onClose}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-all ${
                  isActive
                    ? 'border-[#00D9FF]/45 bg-[#00D9FF]/10 text-[#F5F7FF] shadow-[0_0_20px_-10px_rgba(0,217,255,0.5)]'
                    : 'border-transparent text-[#94A3C8] hover:border-[#386BFF]/25 hover:bg-[#111B38]/60 hover:text-[#F5F7FF]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                      isActive
                        ? 'border-[#00D9FF]/40 bg-[#00D9FF]/15 text-[#00D9FF]'
                        : 'border-[#386BFF]/20 bg-[#111B38] text-[#94A3C8] group-hover:text-[#00D9FF]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{label}</span>
                    <span className="block truncate text-[11px] text-[#94A3C8]/85">{subtitle}</span>
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="mt-6 rounded-xl border border-[#386BFF]/20 bg-[#080B1E]/70 p-3 text-[11px] text-[#94A3C8]">
          <p className="font-semibold text-[#F5F7FF]">Zero-Fabrication Rule</p>
          <p className="mt-1 leading-relaxed">
            Every confirmed item stays linked to its client quotation and provenance record.
          </p>
        </div>
      </aside>
    </>
  )
}
