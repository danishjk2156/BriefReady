import { useState } from 'react'
import { Link } from 'react-router-dom'
import { History, Sparkles } from 'lucide-react'
import { WorkspaceLayout } from '../components/layout/WorkspaceLayout'
import { ProvenanceBadge } from '../components/ui/ProvenanceBadge'
import { EmptyState } from '../components/ui/StateViews'
import { EvidenceQuote } from '../components/workspace/EvidenceQuote'
import { useBriefContext } from '../context/BriefContext'
import type { ProvenanceSource } from '../types/briefready'

const PROVENANCE_FILTERS: Array<{ value: 'ALL' | ProvenanceSource; label: string }> = [
  { value: 'ALL', label: 'All Sources' },
  { value: 'ORIGINAL_REQUEST', label: 'Original Request' },
  { value: 'CLARITY_LINK', label: 'Clarity Link' },
  { value: 'CHANGE_ORDER', label: 'Change Order' },
  { value: 'MANUAL_EDIT', label: 'Manual Edit' },
]

export function ProvenancePage() {
  const { brief } = useBriefContext()
  const [filter, setFilter] = useState<'ALL' | ProvenanceSource>('ALL')

  const entries = brief
    ? [
        ...brief.requirements.map((req) => ({
          id: `req-${req.id}`,
          kind: 'Requirement' as const,
          title: req.title,
          detail: req.description,
          tier: req.tier,
          quote: req.evidenceQuote,
          provenance: req.provenance,
          timestamp: req.updatedAt,
        })),
        ...brief.deliverables.map((deliv) => ({
          id: `deliv-${deliv.id}`,
          kind: 'Deliverable' as const,
          title: deliv.title,
          detail: deliv.completed ? 'Marked completed' : 'Pending deliverable',
          tier: null,
          quote: null,
          provenance: deliv.provenance,
          timestamp: deliv.updatedAt,
        })),
      ].filter((item) => filter === 'ALL' || item.provenance === filter)
    : []

  return (
    <WorkspaceLayout
      title="Provenance Trail"
      subtitle="Verify the exact source and timestamp of every requirement and deliverable in your project brief."
    >
      {!brief ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="No Provenance Records Yet"
          description="Audit a client message in the Workspace Dashboard to populate source badges and timestamps."
          action={
            <Link to="/workspace" className="br-btn-primary inline-flex rounded-xl px-5 py-2.5 text-sm">
              Go to Workspace
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {PROVENANCE_FILTERS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFilter(opt.value)}
                className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                  filter === opt.value
                    ? 'border-[#00D9FF] bg-[#00D9FF]/15 text-[#00D9FF]'
                    : 'border-[#386BFF]/25 bg-[#111B38]/70 text-[#94A3C8] hover:text-[#F5F7FF]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {entries.length === 0 ? (
            <EmptyState
              icon={<History className="h-6 w-6" />}
              title="No Matching Provenance Entries"
              description="Try selecting a different source filter above."
            />
          ) : (
            <div className="space-y-3">
              {entries.map((entry) => (
                <article key={entry.id} className="br-glass-card rounded-2xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md border border-[#386BFF]/30 bg-[#080B1E] px-2 py-0.5 font-mono text-[10px] text-[#9EC0FF] uppercase">
                        {entry.kind}
                      </span>
                      {entry.tier && (
                        <span className="font-mono text-[11px] text-[#94A3C8]">{entry.tier}</span>
                      )}
                    </div>
                    <ProvenanceBadge source={entry.provenance} timestamp={entry.timestamp} />
                  </div>

                  <h3 className="mt-2.5 text-base font-semibold text-[#F5F7FF]">{entry.title}</h3>
                  <p className="mt-1 text-xs text-[#94A3C8]">{entry.detail}</p>
                  {entry.kind === 'Requirement' && <EvidenceQuote quote={entry.quote} />}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </WorkspaceLayout>
  )
}
