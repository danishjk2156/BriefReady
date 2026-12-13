'use client';

import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, Copy, ExternalLink, GitBranch, Link2, MessageSquareQuote } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { apiClient } from '@/lib/apiClient';
import { copyToClipboard } from '@/lib/clipboard';
import type { PublishedChangeOrderLink, ScopeReplyTone } from '@/types/brief';

export interface ChangeOrderReplyCardProps {
  initialReply: string;
  tone?: ScopeReplyTone;
  onToneChange?: (tone: ScopeReplyTone) => void;
  optionsReply?: {
    option1Phase2: string;
    option2Swap: string;
    option3AddNow: string;
  };
  /** When set (with `canCreateLink`), enables the client-signed Change-Order link generator. */
  projectId?: string;
  canCreateLink?: boolean;
  /** Pre-fills the "added scope" list (one item per line). */
  defaultSummary?: string;
}

function deriveChangeOrderTitle(summary: string): string {
  const firstClause = (summary.split(/[\n;]+/)[0] ?? '').trim();
  if (!firstClause) return '';
  const normalized = firstClause
    .replace(/\s*,\s*/g, ', ')
    .replace(/\breact\b/gi, 'React')
    .replace(/\bnext\.?js\b/gi, 'Next.js')
    .replace(/\bnode(?:\.?js)?\b/gi, 'Node')
    .replace(/\bexpress\b/gi, 'Express')
    .replace(/\btypescript\b/gi, 'TypeScript')
    .replace(/\bpostgres(?:ql)?\b/gi, 'PostgreSQL')
    .replace(/\bmongodb\b/gi, 'MongoDB')
    .replace(/\baws\b/gi, 'AWS')
    .replace(/\bsso\b/gi, 'SSO')
    .replace(/\bseo\b/gi, 'SEO')
    .replace(/\bcms\b/gi, 'CMS')
    .replace(/\bios\b/gi, 'iOS');
  const techMatch = normalized.match(
    /^(?:please\s+|just\s+|we\s+want\s+to\s+|must\s+)?(?:use|switch\s+to|migrate\s+to|build\s+(?:it\s+)?(?:with|in|on))\s+(.+)$/i
  );
  if (techMatch?.[1]) {
    return `Tech Stack: ${techMatch[1].trim()}`.slice(0, 60);
  }
  const stripped = normalized
    .replace(/^(?:please\s+|just\s+|can\s+you\s+|could\s+you\s+|we\s+(?:also\s+)?(?:need|want)\s+(?:to\s+)?)/i, '')
    .trim();
  const titled = stripped ? stripped.charAt(0).toUpperCase() + stripped.slice(1) : '';
  return titled.slice(0, 60);
}

export function ChangeOrderReplyCard({
  initialReply,
  tone = 'collaborative',
  onToneChange,
  optionsReply,
  projectId,
  canCreateLink = false,
  defaultSummary = '',
}: ChangeOrderReplyCardProps) {
  const [replyText, setReplyText] = useState(initialReply);
  const [selectedAction, setSelectedAction] = useState<'all' | 'opt1' | 'opt2' | 'opt3'>('all');
  const [showAlternatives, setShowAlternatives] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [coTitle, setCoTitle] = useState(() => deriveChangeOrderTitle(defaultSummary));
  const [coSummary, setCoSummary] = useState(defaultSummary.split('; ').join('\n'));
  const [coFee, setCoFee] = useState('');
  const [coTimeline, setCoTimeline] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [published, setPublished] = useState<PublishedChangeOrderLink | null>(null);
  const [copiedLink, setCopiedLink] = useState<'link' | 'invite' | null>(null);

  useEffect(() => {
    setCoSummary((prev) => (prev ? prev : defaultSummary.split('; ').join('\n')));
    setCoTitle((prev) => (prev ? prev : deriveChangeOrderTitle(defaultSummary)));
  }, [defaultSummary]);

  const absoluteUrl = (url: string) =>
    /^https?:\/\//i.test(url) || typeof window === 'undefined'
      ? url
      : `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`;

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    const scopeItems = coSummary
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (scopeItems.length === 0 || !coFee.trim() || !coTimeline.trim()) {
      setLinkError('Please describe the added scope and enter the fee and timeline change (use "+$0" / "+0 days" if none).');
      return;
    }
    setIsPublishing(true);
    setLinkError(null);
    try {
      const res = await apiClient.publishChangeOrder(projectId, {
        title: coTitle.trim() || deriveChangeOrderTitle(scopeItems[0] ?? '') || scopeItems[0]!.slice(0, 120),
        scopeItems,
        costDelta: coFee.trim(),
        timelineDelta: coTimeline.trim(),
      });
      setPublished({ ...res, url: absoluteUrl(res.url || `/c/${res.token}`) });
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Could not create Change-Order link.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleCopyLink = async (kind: 'link' | 'invite') => {
    if (!published) return;
    const text =
      kind === 'link'
        ? published.url
        : (published.whatsAppInviteText?.includes(published.url)
            ? published.whatsAppInviteText
            : `${published.whatsAppInviteText ?? 'Hi! Please review and approve this scope change order:'}\n${published.url}`);
    if (await copyToClipboard(text)) {
      setCopiedLink(kind);
      window.setTimeout(() => setCopiedLink(null), 2000);
    }
  };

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

        <div className="flex flex-wrap items-center gap-2">
          {projectId && canCreateLink ? (
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Link2 className="h-3.5 w-3.5" />}
              aria-expanded={showLinkForm}
              onClick={() => setShowLinkForm((v) => !v)}
            >
              Create Change-Order Link
            </Button>
          ) : null}
          <Button
            size="sm"
            leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            onClick={() => void handleCopy()}
          >
            {copied ? 'Copied Reply' : 'Copy Recommended Reply'}
          </Button>
        </div>
      </div>

      {showLinkForm && projectId && canCreateLink ? (
        <div className="mt-4 rounded-[10px] border border-[var(--border)] bg-[var(--bg-canvas)] p-3.5">
          {published ? (
            <div className="space-y-2.5">
              <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Client approval link ready
              </p>
              <input
                readOnly
                value={published.url}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Change-Order approval link"
                className="min-h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 font-mono text-[12px] text-[var(--text-primary)]"
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  leftIcon={copiedLink === 'link' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  onClick={() => void handleCopyLink('link')}
                >
                  {copiedLink === 'link' ? 'Link copied' : 'Copy link'}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={copiedLink === 'invite' ? <Check className="h-3.5 w-3.5" /> : <MessageSquareQuote className="h-3.5 w-3.5" />}
                  onClick={() => void handleCopyLink('invite')}
                >
                  {copiedLink === 'invite' ? 'Invite copied' : 'Copy WhatsApp invite'}
                </Button>
                <a
                  href={absoluteUrl(published.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--brand)] transition-colors hover:border-[var(--brand)]"
                >
                  <span>Preview as Client</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setPublished(null);
                  }}
                >
                  New link
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handlePublish} className="space-y-3" noValidate>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--text-primary)]">Title (optional)</span>
                <input
                  value={coTitle}
                  onChange={(e) => setCoTitle(e.target.value)}
                  placeholder="e.g., Automated tax calculation"
                  className="min-h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-[13px] text-[var(--text-primary)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Summary of added scope * <span className="font-normal text-[var(--text-muted)]">(one item per line)</span>
                </span>
                <textarea
                  value={coSummary}
                  onChange={(e) => setCoSummary(e.target.value)}
                  rows={3}
                  placeholder="e.g., Add automated tax calculation to checkout"
                  className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)]"
                />
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">Fee / Cost Delta *</span>
                  <input
                    value={coFee}
                    onChange={(e) => setCoFee(e.target.value)}
                    placeholder="+$400"
                    className="min-h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-[13px] text-[var(--text-primary)]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">Timeline Shift *</span>
                  <input
                    value={coTimeline}
                    onChange={(e) => setCoTimeline(e.target.value)}
                    placeholder="+5 days"
                    className="min-h-[40px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-[13px] text-[var(--text-primary)]"
                  />
                </label>
              </div>
              {linkError ? (
                <p role="alert" className="text-xs font-medium text-[var(--danger)]">
                  {linkError}
                </p>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" type="button" onClick={() => setShowLinkForm(false)}>
                  Cancel
                </Button>
                <Button size="sm" type="submit" isLoading={isPublishing}>
                  Generate link
                </Button>
              </div>
            </form>
          )}
        </div>
      ) : null}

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
