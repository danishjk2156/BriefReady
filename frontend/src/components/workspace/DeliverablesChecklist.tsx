'use client'

import React, { useState } from 'react'
import { CheckSquare, Copy, Plus } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { StatusBadge } from '@/components/ui/StatusBadge'
import type { ChecklistItem } from '@/types/brief'

export interface DeliverablesChecklistProps {
  items: ChecklistItem[]
  disabled?: boolean
  onToggle: (id: string) => void
  onAdd: (text: string) => void
  onCopyBriefMarkdown: () => void
}

export function DeliverablesChecklist({
  items,
  disabled = false,
  onToggle,
  onAdd,
  onCopyBriefMarkdown,
}: DeliverablesChecklistProps) {
  const [newText, setNewText] = useState('')

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newText.trim()) return
    onAdd(newText.trim())
    setNewText('')
  }

  return (
    <Card
      title="Fact-Only Deliverables Checklist"
      badge={
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Copy className="h-3.5 w-3.5" />}
          onClick={onCopyBriefMarkdown}
        >
          Copy Brief Markdown
        </Button>
      }
    >
      {items.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">
          No deliverables extracted yet. Unresolved items stay marked To be confirmed.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] px-3.5 py-2.5"
            >
              <label className="flex flex-1 cursor-pointer items-center gap-3 text-sm text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={item.completed}
                  disabled={disabled}
                  onChange={() => onToggle(item.id)}
                  className="h-4 w-4 rounded accent-[var(--brand)]"
                />
                <span className={item.completed ? 'line-through opacity-65' : ''}>
                  {item.text}
                </span>
              </label>
              {!item.isConfirmed && <StatusBadge tier="MISSING" label="To be confirmed" />}
            </li>
          ))}
        </ul>
      )}

      {!disabled && (
        <form onSubmit={handleAdd} className="mt-4 flex gap-2">
          <input
            type="text"
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            placeholder="Add verified deliverable item…"
            className="flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg-app)] px-3 py-2 text-sm text-[var(--text-primary)]"
          />
          <Button
            type="submit"
            variant="secondary"
            size="md"
            leftIcon={<Plus className="h-4 w-4" />}
            disabled={!newText.trim()}
          >
            Add
          </Button>
        </form>
      )}

      <p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
        <CheckSquare className="h-3.5 w-3.5 text-[var(--brand)]" />
        Unconfirmed checklist items carry explicit To be confirmed badges until verified.
      </p>
    </Card>
  )
}
