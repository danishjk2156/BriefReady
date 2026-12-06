'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, MessageSquareQuote } from 'lucide-react';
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
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setReplyText(initialReply);
  }, [initialReply]);

  const handleCopy = async () => {
    const ok = await copyToClipboard(replyText);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <Card
      title="Draft 3-Option Change-Order Reply"
      badge={
        <div className="flex flex-wrap items-center gap-2">
          {onToneChange ? (
            <div role="group" aria-label="Reply tone" className="inline-flex rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-0.5 text-[11px]">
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
      {optionsReply ? (
        <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px]">
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)]/50 p-2.5">
            <strong className="text-[var(--brand)]">1. Phase 2 Add-On</strong>
            <p className="mt-1 text-[var(--text-secondary)]">{optionsReply.option1Phase2}</p>
          </div>
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)]/50 p-2.5">
            <strong className="text-[var(--brand)]">2. Trade-Off Swap</strong>
            <p className="mt-1 text-[var(--text-secondary)]">{optionsReply.option2Swap}</p>
          </div>
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)]/50 p-2.5">
            <strong className="text-[var(--brand)]">3. Add Now (Change Order)</strong>
            <p className="mt-1 text-[var(--text-secondary)]">{optionsReply.option3AddNow}</p>
          </div>
        </div>
      ) : null}

      <textarea
        rows={10}
        value={replyText}
        onChange={(e) => setReplyText(e.target.value)}
        className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)]/50 p-3.5 text-sm leading-relaxed text-[var(--text-primary)]"
      />
      <div className="mt-3 flex justify-end">
        <Button
          size="sm"
          leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          onClick={() => void handleCopy()}
        >
          {copied ? 'Copied Reply' : 'Copy Reply'}
        </Button>
      </div>
    </Card>
  );
}
