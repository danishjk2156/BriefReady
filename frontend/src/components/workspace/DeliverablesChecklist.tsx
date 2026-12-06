'use client';

import React, { useState } from 'react';
import { Copy, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { ChecklistItem } from '@/types/brief';

export interface DeliverablesChecklistProps {
  items: ChecklistItem[];
  onToggle: (id: string) => void;
  onAdd: (text: string) => void;
  onCopyBriefMarkdown: () => void;
}

export function DeliverablesChecklist({
  items,
  onToggle,
  onAdd,
  onCopyBriefMarkdown,
}: DeliverablesChecklistProps) {
  const [newItemText, setNewItemText] = useState('');

  const handleAdd = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newItemText.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setNewItemText('');
  };

  return (
    <Card
      title="Fact-Only Deliverables Checklist"
      badge={
        <Button
          size="sm"
          variant="secondary"
          leftIcon={<Copy className="h-3.5 w-3.5" />}
          onClick={onCopyBriefMarkdown}
        >
          Copy Brief Markdown
        </Button>
      }
    >
      <ul className="space-y-2">
        {items.map((entry) => (
          <li
            key={entry.id}
            className="flex items-start justify-between gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)]/40 px-3 py-2.5"
          >
            <label className="flex flex-1 cursor-pointer items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={entry.completed}
                onChange={() => onToggle(entry.id)}
                className="mt-1 h-4 w-4 rounded border-[var(--border)] accent-[var(--brand)]"
              />
              <span
                className={
                  entry.completed
                    ? 'text-[var(--text-muted)] line-through'
                    : 'text-[var(--text-primary)]'
                }
              >
                {entry.text}
              </span>
            </label>

            {!entry.isConfirmed ? (
              <span className="shrink-0 rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium tier-missing">
                To be confirmed
              </span>
            ) : (
              <span className="shrink-0 rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium tier-confirmed">
                Confirmed
              </span>
            )}
          </li>
        ))}
      </ul>

      <form onSubmit={handleAdd} className="mt-4 flex gap-2">
        <input
          type="text"
          value={newItemText}
          onChange={(e) => setNewItemText(e.target.value)}
          placeholder="Add a verified deliverable..."
          className="h-9 flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />
        <Button
          type="submit"
          size="sm"
          variant="secondary"
          disabled={!newItemText.trim()}
          leftIcon={<Plus className="h-3.5 w-3.5" />}
        >
          Add
        </Button>
      </form>
    </Card>
  );
}
