'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Check, Clock, Copy, ExternalLink, Link2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { copyToClipboard } from '@/lib/clipboard';
import type { ActiveClarityLink } from '@/types/brief';

export interface ClarityLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  clarityLink: ActiveClarityLink | null | undefined;
  openQuestionsCount: number;
  onGenerate: () => Promise<void>;
  isGenerating: boolean;
}

export function ClarityLinkModal({
  isOpen,
  onClose,
  clarityLink,
  openQuestionsCount,
  onGenerate,
  isGenerating,
}: ClarityLinkModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!clarityLink?.url) return;
    const ok = await copyToClipboard(clarityLink.url);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Interactive Clarity Link"
      description="Share this zero-login mobile micro-form with your client. Their answers update this workspace live within 5 seconds."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          {clarityLink ? (
            <Link
              href={`/c/${clarityLink.token}`}
              target="_blank"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-[8px] bg-[var(--brand)] px-4 text-sm font-medium text-[var(--on-brand)] hover:bg-[var(--brand-hover)]"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Open Client Form
            </Link>
          ) : (
            <Button
              isLoading={isGenerating}
              leftIcon={<Link2 className="h-4 w-4" />}
              onClick={() => void onGenerate()}
            >
              Generate 7-Day Link
            </Button>
          )}
        </>
      }
    >
      {clarityLink ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold tier-confirmed">
              Status: {clarityLink.status}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Expires {new Date(clarityLink.expiresAt).toLocaleDateString()} (7 days)
            </span>
          </div>

          <div className="flex items-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5">
            <code className="flex-1 truncate font-mono text-xs text-[var(--text-primary)]">
              {clarityLink.url}
            </code>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              onClick={() => void handleCopy()}
            >
              {copied ? 'Copied' : 'Copy URL'}
            </Button>
          </div>

          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Scoped strictly to the{' '}
            <strong>{clarityLink.questionCount ?? openQuestionsCount}</strong> open Unclear &amp;
            Missing items, pre-translated for clients in{' '}
            <strong>English · தமிழ் · हिन्दी</strong>. Once submitted, this URL locks into an
            immutable Read-Only Receipt.
          </p>
        </div>
      ) : (
        <div className="space-y-3 text-sm text-[var(--text-secondary)]">
          <p>
            BriefReady will create a high-entropy cryptographic link covering only the{' '}
            <strong>{openQuestionsCount}</strong> unresolved items.
          </p>
          <ul className="list-disc space-y-1 pl-5 text-xs">
            <li>Zero client login or signup required</li>
            <li>Mobile-first tap controls + custom text fallback on every question</li>
            <li>Expires automatically in 7 days or locks into a Read-Only Receipt after submit</li>
          </ul>
        </div>
      )}
    </Modal>
  );
}
