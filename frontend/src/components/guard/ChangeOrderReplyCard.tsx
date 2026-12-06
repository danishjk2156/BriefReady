'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, GitBranch, MessageSquareQuote } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { copyToClipboard } from '@/lib/clipboard';
import type { ScopeReplyTone } from '@/types/brief';

export interface ChangeOrderReplyCardProps {
  initialReply: string;
  tone?: ScopeReplyTone;
  onToneChange?: (tone: ScopeReplyTone) => void;
  optionsReply?: {
    option1Phase2: string;
    option2Swap: string;
    option3AddNow: string;
  };
}

export function ChangeOrderReplyCard({
  initialReply,
  tone = 'collaborative',
  onToneChange,
  optionsReply,
}: ChangeOrderReplyCardProps) {
  const [replyText, setReplyText] = useState(initialReply);
  const [selectedAction, setSelectedAction] = useState<'all' | 'opt1' | 'opt2' | 'opt3'>('all');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setReplyText(initialReply);
    setSelectedAction('all');
  }, [initialReply]);

  const handleCopy = async () => {
    const ok = await copyToClipboard(replyText);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const applyAlternativeAction = (key: 'opt1' | 'opt2' | 'opt3', text: string) => {
    setSelectedAction(key);
    setReplyText(
      `Thanks for sharing this update. To keep our approved scope and timeline protected, here is the path I recommend:\n\n${text}\n\nPlease confirm if you would like to proceed this way.`
    );
  };

  return (
    <Card
      title="Recommended Response & Alternative Actions"
      badge={
        <div className="flex flex-wrap items-center gap-2">
          {onToneChange ? (
            <div
              role="group"
              aria-label="Reply tone"
              className="inline-flex rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-0.5 text-[11px]"
            >
              {(
                [
                  { id: 'collaborative', label: 'Warm Options' },
                  { id: 'concise', label: 'Direct' },
                  { id: 'formal', label: 'Formal' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onToneChange(t.id)}
                  className={`rounded-[6px] px-2 py-0.5 font-medium ${
                    tone === t.id
                      ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          ) : null}
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
            <MessageSquareQuote className="h-3 w-3 text-[var(--brand)]" aria-hidden="true" />
            Human-reviewed · Never auto-sent
          </span>
        </div>
      }
    >
      {/* 7. Alternative Actions */}
      {optionsReply ? (
        <div className="mb-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <GitBranch className="h-3 w-3 text-[var(--brass)]" aria-hidden="true" />
              Alternative Actions (Click to focus reply)
            </p>
            {selectedAction !== 'all' ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedAction('all');
                  setReplyText(initialReply);
                }}
                className="font-mono text-[10.5px] font-semibold text-[var(--brand)] hover:underline"
              >
                Restore full 3-option draft
              </button>
            ) : null}
          </div>
          <div className="grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-3">
            {[
              { id: 'opt1' as const, heading: '1. Preserve Baseline / Separate', body: optionsReply.option1Phase2 },
              { id: 'opt2' as const, heading: '2. Trade-Off / Defer', body: optionsReply.option2Swap },
              { id: 'opt3' as const, heading: '3. Formal Change Order', body: optionsReply.option3AddNow },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => applyAlternativeAction(opt.id, opt.body)}
                className={`rounded-[9px] border p-3 text-left transition-colors ${
                  selectedAction === opt.id
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)]/50'
                    : 'border-[var(--border)] bg-[var(--bg-canvas)] hover:border-[var(--brand)]'
                }`}
              >
                <strong className="block font-display text-xs text-[var(--brand)]">
                  {opt.heading}
                </strong>
                <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">{opt.body}</p>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* 6. Recommended Response */}
      <div className="space-y-1.5">
        <label
          htmlFor="scope-recommended-reply"
          className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
        >
          Recommended Response (Editable)
        </label>
        <textarea
          id="scope-recommended-reply"
          rows={9}
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
          className="w-full rounded-[9px] border border-[var(--border)] bg-[var(--bg-canvas)] p-3.5 text-sm leading-relaxed text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-none"
        />
      </div>

      <div className="mt-3 flex justify-end">
        <Button
          size="sm"
          leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          onClick={() => void handleCopy()}
        >
          {copied ? 'Copied Reply' : 'Copy Recommended Reply'}
        </Button>
      </div>
    </Card>
  );
}
