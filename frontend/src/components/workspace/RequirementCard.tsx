import { useState } from 'react'
import { Check, Pencil, X } from 'lucide-react'
import type { RequirementItem, RequirementTier } from '../../types/briefready'
import { ProvenanceBadge } from '../ui/ProvenanceBadge'
import { EvidenceQuote } from './EvidenceQuote'

interface RequirementCardProps {
  item: RequirementItem
  isSaving?: boolean
  disabled?: boolean
  onSave: (
    requirementId: string,
    patch: Partial<Pick<RequirementItem, 'title' | 'description' | 'tier'>>
  ) => Promise<boolean>
}

export function RequirementCard({
  item,
  isSaving = false,
  disabled = false,
  onSave,
}: RequirementCardProps) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(item.title)
  const [description, setDescription] = useState(item.description)
  const [tier, setTier] = useState<RequirementTier>(item.tier)

  const handleCancel = () => {
    setTitle(item.title)
    setDescription(item.description)
    setTier(item.tier)
    setEditing(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    const ok = await onSave(item.id, {
      title: title.trim(),
      description: description.trim(),
      tier,
    })
    if (ok) {
      setEditing(false)
    }
  }

  return (
    <article className="br-glass-card rounded-xl p-4 transition-colors hover:border-[#00D9FF]/35">
      {editing ? (
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold text-[#00D9FF] uppercase">
              Edit Requirement
            </span>
            <select
              aria-label="Requirement tier"
              value={tier}
              onChange={(e) => setTier(e.target.value as RequirementTier)}
              className="br-input rounded-lg px-2.5 py-1 text-xs"
            >
              <option value="CONFIRMED">Confirmed</option>
              <option value="UNCLEAR">Unclear</option>
              <option value="MISSING">Missing</option>
            </select>
          </div>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            placeholder="Requirement title"
            className="br-input w-full rounded-lg px-3 py-2 text-sm font-medium"
          />

          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Requirement details"
            className="br-input w-full rounded-lg px-3 py-2 text-xs leading-relaxed"
          />

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCancel}
              disabled={isSaving}
              className="br-btn-secondary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || !title.trim()}
              className="br-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs"
            >
              <Check className="h-3.5 w-3.5" />
              {isSaving ? 'Saving…' : 'Save Edit'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-semibold text-[#F5F7FF]">{item.title}</h4>
              <p className="mt-1 text-xs leading-relaxed text-[#94A3C8]">{item.description}</p>
            </div>
            {!disabled && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                aria-label={`Edit ${item.title}`}
                className="br-btn-secondary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#94A3C8] hover:text-[#00D9FF]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <EvidenceQuote quote={item.evidenceQuote} />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <ProvenanceBadge source={item.provenance} timestamp={item.updatedAt} />
          </div>
        </>
      )}
    </article>
  )
}
