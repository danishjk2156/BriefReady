'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  Loader2,
  Lock,
  Paperclip,
  ShieldAlert,
} from 'lucide-react';
import { ChangeOrderReplyCard } from '@/components/guard/ChangeOrderReplyCard';
import { ScopeDiffCard } from '@/components/guard/ScopeDiffCard';
import { AttachmentUploader } from '@/components/intake/AttachmentUploader';
import { VoiceInputButton } from '@/components/intake/VoiceInputButton';
import { Button } from '@/components/ui/Button';
import type {
  ClarityLanguage,
  MessageSourceType,
  WorkspaceMessage,
  WorkspaceProject,
} from '@/types/brief';

const MAX_CHARS = 8000;

const QUICK_STARTER_ROWS = [
  {
    label: 'Portfolio Website',
    text: 'Need a modern portfolio website ASAP with five pages and a contact form.',
  },
  {
    label: 'Bakery Storefront (Paradox)',
    text: 'Build a modern online bakery store with product catalog, Stripe checkout, launch 2026-12-15, photos ready 2026-12-20.',
  },
  {
    label: 'Tamil Client Request',
    text: 'எனக்கு ஒரு portfolio website வேணும், 5 pages மற்றும் contact form இருக்கணும்.',
  },
] as const;

const PROGRESS_STAGES = [
  { pct: 15, label: 'Thinking…' },
  { pct: 45, label: 'Checking your brief…' },
  { pct: 75, label: 'Verifying scope details…' },
  { pct: 92, label: 'Finalizing response…' },
] as const;

export interface ChatCanvasProps {
  project: WorkspaceProject;
  messages: WorkspaceMessage[];
  isSending: boolean;
  onSendMessage: (payload: {
    content: string;
    sourceType: MessageSourceType;
    applyChangeOrder?: boolean;
  }) => Promise<boolean>;
  onOpenArtifactChip: (changedIds?: string[]) => void;
  onOpenTab?: (tab: 'brief' | 'clarify' | 'atlas') => void;
}

export function ChatCanvas({
  project,
  messages,
  isSending,
  onSendMessage,
  onOpenArtifactChip,
}: ChatCanvasProps) {
  const [draft, setDraft] = useState('');
  const [sourceType, setSourceType] = useState<MessageSourceType>('paste');
  const [showUploader, setShowUploader] = useState(false);
  const [voiceLang, setVoiceLang] = useState<ClarityLanguage>(project.outputLanguage);
  const [stageIdx, setStageIdx] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  // Auto-resize composer textarea cleanly between 1 line and ~160px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(160, Math.max(28, el.scrollHeight))}px`;
  }, [draft]);

  // Smooth staged progress animation while awaiting API response
  useEffect(() => {
    if (!isSending) {
      setStageIdx(0);
      return;
    }
    setStageIdx(0);
    const t1 = window.setTimeout(() => setStageIdx(1), 650);
    const t2 = window.setTimeout(() => setStageIdx(2), 1800);
    const t3 = window.setTimeout(() => setStageIdx(3), 3400);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [isSending]);

  useEffect(() => {
    if (messages.length > 0 || typeof window === 'undefined') return;
    try {
      const pending =
        window.sessionStorage.getItem('briefready_starter_draft') ||
        window.sessionStorage.getItem('briefready_starter_prompt');
      if (pending) {
        setDraft(pending.slice(0, MAX_CHARS));
        setSourceType('paste');
        window.sessionStorage.removeItem('briefready_starter_draft');
        window.sessionStorage.removeItem('briefready_starter_prompt');
      }
    } catch {
      // ignore sessionStorage restrictions
    }
  }, [messages.length]);

  const submitDraft = async () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed.length > MAX_CHARS || isSending) return;
    const textToSend = trimmed;
    const kind = sourceType;
    setDraft('');
    setSourceType('paste');
    setShowUploader(false);
    const ok = await onSendMessage({ content: textToSend, sourceType: kind });
    if (!ok) {
      setDraft(textToSend);
      setSourceType(kind);
    }
  };

  const isEmpty = messages.length === 0 && !isSending;
  const activeStage = PROGRESS_STAGES[stageIdx] ?? PROGRESS_STAGES[0];

  const composerCapsule = (
    <div className="space-y-2.5">
      {showUploader ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-3.5">
          <AttachmentUploader
            onExtracted={(res) => {
              const text = res.extractedText;
              setDraft((prev) => (prev ? `${prev}\n\n${text}` : text).slice(0, MAX_CHARS));
              setSourceType('ocr');
              setShowUploader(false);
            }}
          />
        </div>
      ) : null}

      <div className="rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3 shadow-[0_6px_24px_rgba(36,26,23,0.06)] transition-colors focus-within:border-[var(--brand)]">
        <textarea
          ref={textareaRef}
          data-chat-composer="true"
          rows={1}
          dir="auto"
          value={draft}
          disabled={isSending}
          onChange={(e) => setDraft(e.target.value.slice(0, MAX_CHARS))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void submitDraft();
            }
          }}
          placeholder={
            isLocked
              ? 'Baseline locked — paste any new client message to run ScopeGuard…'
              : project.briefData.items.length === 0
                ? 'Paste a client request, email, or WhatsApp message…'
                : 'Send a follow-up, or instruct: "Exclude tax setup and shift deadline to Dec 20"…'
          }
          className="w-full resize-none bg-transparent px-1 py-1 font-sans text-[14px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none disabled:opacity-60"
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isSending}
              onClick={() => setShowUploader((v) => !v)}
              title="Attach PDF, DOCX, or image"
              aria-label="Attach document or image"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-45"
            >
              <Paperclip className="h-4 w-4" aria-hidden="true" />
            </button>

            <select
              aria-label="Output language"
              disabled={isSending}
              value={voiceLang}
              onChange={(e) => setVoiceLang(e.target.value as ClarityLanguage)}
              className="h-8 rounded-full border border-transparent bg-transparent px-2 font-sans text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] focus:border-[var(--brand)] focus:outline-none"
            >
              <option value="en">EN</option>
              <option value="ta">தமிழ்</option>
              <option value="hi">हिन्दी</option>
            </select>

            <VoiceInputButton
              disabled={isSending}
              languageCode={voiceLang === 'ta' ? 'ta-IN' : voiceLang === 'hi' ? 'hi-IN' : 'en-IN'}
              maxDurationSec={60}
              onTranscript={(txt, isFinal) => {
                if (!isFinal) return;
                setDraft((prev) => (prev ? `${prev} ${txt}` : txt).slice(0, MAX_CHARS));
                setSourceType('dictate');
              }}
            />
          </div>

          <div className="flex items-center gap-2.5">
            {isLocked ? (
              <span className="hidden items-center gap-1 font-sans text-[11px] font-medium text-[var(--brand)] sm:inline-flex">
                <Lock className="h-3 w-3" aria-hidden="true" />
                ScopeGuard
              </span>
            ) : null}
            {draft.length > 0 ? (
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {draft.length.toLocaleString()}
              </span>
            ) : null}
            <button
              type="button"
              disabled={!draft.trim() || isSending}
              onClick={() => void submitDraft()}
              aria-label="Send message"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--brand)] text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-40"
            >
              {isSending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (isEmpty) {
    return (
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center overflow-y-auto bg-[var(--bg-canvas)] px-4 py-10 sm:px-8">
        <div className="w-full max-w-2xl space-y-6">
          <div className="space-y-1.5 text-center">
            <h2 className="font-editorial text-[30px] font-medium tracking-[-0.02em] text-[var(--text-primary)] sm:text-[36px]">
              Ready when you are.
            </h2>
            <p className="font-sans text-[13.5px] text-[var(--text-secondary)]">
              Paste a client request, dictate, or attach a file to build a verified scope brief.
            </p>
          </div>

          {composerCapsule}

          <div className="mx-auto max-w-xl divide-y divide-[var(--border)]/60 pt-1">
            {QUICK_STARTER_ROWS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setDraft(sample.text);
                  setSourceType('paste');
                }}
                className="group flex w-full items-center justify-between gap-3 px-2 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]/45"
              >
                <div className="min-w-0 flex-1">
                  <span className="font-sans text-xs font-medium text-[var(--text-primary)]">
                    {sample.label}
                  </span>
                  <p className="truncate font-sans text-xs text-[var(--text-muted)]">
                    {sample.text}
                  </p>
                </div>
                <ArrowUpRight
                  className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--brand)]"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-canvas)]">
      {/* Spacious Borderless Conversation Stream */}
      <div className="flex-1 overflow-y-auto px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-2xl space-y-6">
          {messages.map((msg) => {
            if (msg.role === 'system') {
              return (
                <div
                  key={msg.id}
                  className="flex items-center justify-center gap-2 py-1 text-center font-sans text-xs text-[var(--text-secondary)]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" />
                  <span>{msg.content}</span>
                </div>
              );
            }

            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex min-w-0 justify-end">
                  <div className="min-w-0 max-w-[85%] rounded-2xl bg-[var(--bg-subtle)]/80 px-4 py-2.5">
                    <p
                      dir="auto"
                      className="whitespace-pre-wrap break-words font-sans text-[13.5px] leading-relaxed text-[var(--text-primary)] [overflow-wrap:anywhere]"
                    >
                      {msg.content}
                    </p>
                  </div>
                </div>
              );
            }

            const meta = msg.artifactMeta;
            const scopeCheck = meta?.scopeCheck;
            return (
              <div key={msg.id} className="min-w-0 space-y-3">
                <div className="min-w-0 px-1 py-0.5">
                  <p className="whitespace-pre-wrap break-words font-sans text-[13.5px] leading-relaxed text-[var(--text-primary)] [overflow-wrap:anywhere]">
                    {msg.content}
                  </p>

                  {(meta?.didUpdateBrief === true || (meta?.changedIds?.length ?? 0) > 0) &&
                  meta?.version ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenArtifactChip(meta.changedIds)}
                        className="inline-flex max-w-full items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-1 font-sans text-xs font-medium text-[var(--brand)] transition-colors hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 truncate">Brief.docx · v{meta.version}</span>
                        {meta.changedIds && meta.changedIds.length > 0 ? (
                          <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                            {meta.changedIds.length} updated
                          </span>
                        ) : null}
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Inline Scope Creep Guard Cards inside locked chat */}
                {scopeCheck && scopeCheck.diffs.length > 0 ? (
                  <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-[var(--text-primary)]">
                        <ShieldAlert className="h-4 w-4 text-[var(--amber)]" />
                        Scope Creep Guard ({scopeCheck.summary.outOfScopeCount} Out-of-Scope ·{' '}
                        {scopeCheck.summary.greyAreaCount} Grey Area)
                      </span>
                      {!meta?.appliedChangeOrder &&
                      scopeCheck.summary.outOfScopeCount + scopeCheck.summary.greyAreaCount > 0 ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            void onSendMessage({
                              content: scopeCheck.diffs.map((d) => d.requestedText).join('. '),
                              sourceType: 'instruction',
                              applyChangeOrder: true,
                            })
                          }
                        >
                          Apply as Change Order
                        </Button>
                      ) : null}
                    </div>
                    <div className="space-y-2.5">
                      {scopeCheck.diffs.map((diff) => (
                        <ScopeDiffCard
                          key={diff.id}
                          diff={diff}
                          approvedBaselineTitle={project.title}
                        />
                      ))}
                    </div>
                    <ChangeOrderReplyCard
                      initialReply={scopeCheck.changeOrderReply}
                      tone={scopeCheck.tone}
                      optionsReply={scopeCheck.optionsReply}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}

          {isSending ? (
            <div
              role="status"
              aria-live="polite"
              className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 font-sans text-xs font-medium text-[var(--text-primary)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--brand)]" aria-hidden="true" />
                  <span>{activeStage.label}</span>
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-[var(--brand)]">
                  {activeStage.pct}%
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full rounded-full bg-[var(--brand)] transition-all duration-500 ease-out"
                  style={{ width: `${activeStage.pct}%` }}
                />
              </div>
            </div>
          ) : null}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Bottom Floating Capsule Composer */}
      <div className="shrink-0 bg-[var(--bg-canvas)] px-4 pb-5 pt-2 sm:px-8">
        <div className="mx-auto max-w-2xl">{composerCapsule}</div>
      </div>
    </div>
  );
}
