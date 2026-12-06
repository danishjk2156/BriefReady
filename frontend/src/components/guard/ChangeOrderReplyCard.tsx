'use client';

import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, Copy, GitBranch, MessageSquareQuote } from 'lucide-react';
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
  const [showAlternatives, setShowAlternatives] = useState(false);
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

  const alternativeItems = optionsReply
    ? [
        {
          id: 'opt1' as const,
          heading: '1. Preserve Baseline / Separate Phase',
          body: optionsReply.option1Phase2,
        },
        {
          id: 'opt2' as const,
          heading: '2. Scope Trade-Off / Defer',
          body: optionsReply.option2Swap,
        },
        {
          id: 'opt3' as const,
          heading: '3. Formal Change Order',
          body: optionsReply.option3AddNow,
        },
      ]
    : [];

  return (
    <Card
      title="Recommended Change-Order Response"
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
                  className={`rounded-[6px] px-2.5 py-1 font-medium ${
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
      {/* Primary Recommended Response */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="scope-recommended-reply"
            className="block font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]"
          >
            Primary Recommended Reply (Editable)
          </label>
          {selectedAction !== 'all' ? (
            <button
              type="button"
              onClick={() => {
                setSelectedAction('all');
                setReplyText(initialReply);
              }}
              className="font-mono text-[11px] font-semibold text-[var(--brand)] hover:underline"
            >
              Restore default recommended reply
            </button>
          ) : null}
        </div>
        <textarea
          id="scope-recommended-reply"
          rows={8}
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
          className="w-full rounded-[10px] border border-[var(--border)] bg-[var(--bg-canvas)] p-4 text-[14px] leading-[1.65] text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-none"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        {alternativeItems.length > 0 ? (
          <button
            type="button"
            aria-expanded={showAlternatives}
            onClick={() => setShowAlternatives((open) => !open)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand)] hover:text-[var(--text-primary)]"
          >
            <GitBranch className="h-3.5 w-3.5 text-[var(--brass-text)] dark:text-[var(--brass)]" aria-hidden="true" />
            <span>
              {showAlternatives
                ? 'Hide alternative actions'
                : `Alternative actions (${alternativeItems.length})`}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${showAlternatives ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        ) : (
          <span />
        )}

        <Button
          size="sm"
          leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          onClick={() => void handleCopy()}
        >
          {copied ? 'Copied Reply' : 'Copy Recommended Reply'}
        </Button>
      </div>

      {/* Collapsible Full-Width Alternative Strategies (Never Cramped Side-by-Side) */}
      {showAlternatives && alternativeItems.length > 0 ? (
        <div className="mt-4 space-y-2.5 border-t border-[var(--border)] pt-4">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
            Choose an alternative framing to load into the reply above
          </p>
          {alternativeItems.map((opt) => {
            const active = selectedAction === opt.id;
            return (
              <div
                key={opt.id}
                className={`flex flex-col justify-between gap-3 rounded-[10px] border p-3.5 sm:flex-row sm:items-start ${
                  active
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)]/50'
                    : 'border-[var(--border)] bg-[var(--bg-canvas)]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                    {opt.heading}
                  </p>
                  <p className="mt-1 text-[13px] leading-[1.55] text-[var(--text-secondary)]">
                    {opt.body}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => applyAlternativeAction(opt.id, opt.body)}
                  className="inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--brand)] transition-colors hover:border-[var(--brand)]"
                >
                  {active ? 'Selected' : 'Use in reply'}
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </Card>
  );
}
