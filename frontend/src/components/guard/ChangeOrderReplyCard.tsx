'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, MessageSquareQuote } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { copyToClipboard } from '@/lib/clipboard';

export interface ChangeOrderReplyCardProps {
  initialReply: string;
}

export function ChangeOrderReplyCard({ initialReply }: ChangeOrderReplyCardProps) {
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
      title="Draft Change-Order Reply"
      badge={
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
          <MessageSquareQuote className="h-3 w-3 text-[var(--brand)]" aria-hidden="true" />
          Human-reviewed · Never auto-sent
        </span>
      }
    >
      <textarea
        rows={9}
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
          {copied ? 'Copied Reply' : 'Copy Polite Reply'}
        </Button>
      </div>
    </Card>
  );
}
