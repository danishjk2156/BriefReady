'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  CheckCircle2,
  FileText,
  Lock,
  Paperclip,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { ChangeOrderReplyCard } from '@/components/guard/ChangeOrderReplyCard';
import { ScopeDiffCard } from '@/components/guard/ScopeDiffCard';
import { AttachmentUploader } from '@/components/intake/AttachmentUploader';
import { SamplePromptChips } from '@/components/intake/SamplePromptChips';
import { VoiceInputButton } from '@/components/intake/VoiceInputButton';
import { Button } from '@/components/ui/Button';
import { computeLifecycleStages } from '@/lib/workspaceMetrics';
import type {
  ClarityLanguage,
  MessageSourceType,
  WorkspaceMessage,
  WorkspaceProject,
} from '@/types/brief';

const MAX_CHARS = 8000;

export interface ChatCanvasProps {
  project: WorkspaceProject;
  messages: WorkspaceMessage[];
  isSending: boolean;
  onSendMessage: (payload: {
    content: string;
    sourceType: MessageSourceType;
    applyChangeOrder?: boolean;
  }) => Promise<void>;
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
  const bottomRef = useRef<HTMLDivElement>(null);

  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);
  const slug =
    project.title
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'BriefReady_Scope';

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  useEffect(() => {
    if (messages.length > 0 || typeof window === 'undefined') return;
    try {
      const pending = window.sessionStorage.getItem('briefready_starter_draft');
      if (pending) {
        setDraft(pending.slice(0, MAX_CHARS));
        setSourceType('paste');
        window.sessionStorage.removeItem('briefready_starter_draft');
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
    await onSendMessage({ content: textToSend, sourceType: kind });
  };

  const isEmpty = messages.length === 0 && !isSending;

  const composerBox = (
    <div className="space-y-2.5">
      {showUploader ? (
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-3">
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

      <div className="rounded-[16px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 shadow-[0_8px_24px_rgba(16,27,25,0.06)] transition-colors focus-within:border-[var(--brand)]">
        <textarea
          rows={isEmpty ? 4 : 2}
          dir="auto"
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, MAX_CHARS))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void submitDraft();
            }
          }}
          placeholder={
            isLocked
              ? 'Baseline Locked — paste any new client message to run ScopeGuard…'
              : project.briefData.items.length === 0
                ? 'Paste the client email, WhatsApp thread, or project request here…'
                : 'Paste a follow-up reply, or instruct: "Exclude tax setup and shift deadline to Dec 20"…'
          }
          className="w-full resize-none bg-transparent px-1.5 py-1 font-sans text-[15px] font-normal leading-[1.65] tracking-[-0.005em] text-[var(--text-primary)] placeholder:font-sans placeholder:text-[15px] placeholder:font-normal placeholder:text-[var(--text-secondary)] focus:outline-none"
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
          <div className="flex items-center gap-1.5">
            <VoiceInputButton
              languageCode={voiceLang === 'ta' ? 'ta-IN' : voiceLang === 'hi' ? 'hi-IN' : 'en-IN'}
              maxDurationSec={60}
              onTranscript={(txt, isFinal) => {
                if (!isFinal) return;
                setDraft((prev) => (prev ? `${prev} ${txt}` : txt).slice(0, MAX_CHARS));
                setSourceType('dictate');
              }}
            />
            <button
              type="button"
              onClick={() => setShowUploader((v) => !v)}
              title="Attach PDF or image"
              className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--bg-canvas)] px-2.5 font-sans text-[13px] font-medium tracking-[-0.01em] text-[var(--text-secondary)] hover:border-[var(--brand)] hover:text-[var(--text-primary)]"
            >
              <Paperclip className="h-3.5 w-3.5" />
              <span>Attach</span>
            </button>
            <select
              aria-label="Output language"
              value={voiceLang}
              onChange={(e) => setVoiceLang(e.target.value as ClarityLanguage)}
              className="h-8 rounded-[7px] border border-[var(--border)] bg-[var(--bg-canvas)] px-2 font-sans text-[13px] font-medium tracking-[-0.01em] text-[var(--text-secondary)]"
            >
              <option value="en">EN</option>
              <option value="ta">தமிழ்</option>
              <option value="hi">हिन्दी</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            {isLocked ? (
              <span className="hidden items-center gap-1 font-sans text-[11.5px] font-semibold tracking-[-0.01em] text-[var(--brand)] sm:inline-flex">
                <Lock className="h-3 w-3" />
                ScopeGuard
              </span>
            ) : null}
            <span className="font-mono text-[11.5px] font-normal tabular-nums tracking-[0.02em] text-[var(--text-muted)]">
              {draft.length.toLocaleString()} / 8,000
            </span>
            <button
              type="button"
              disabled={!draft.trim() || isSending}
              onClick={() => void submitDraft()}
              aria-label="Send message"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] bg-[var(--brand)] px-3 font-sans text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-40"
            >
              <span>{isEmpty ? 'Generate Scope Audit' : isLocked ? 'Run ScopeGuard' : 'Send'}</span>
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (isEmpty) {
    return (
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center overflow-y-auto bg-[var(--bg-canvas)] px-4 py-6 sm:px-8">
        <div className="w-full max-w-2xl space-y-5">
          <div className="space-y-1.5 text-center sm:text-left">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-medium uppercase tracking-[0.16em] text-[var(--brand)]">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Step 01 · Evidence-Backed Scope Audit
            </p>
            <h2 className="font-editorial text-[34px] font-medium leading-[1.03] tracking-[-0.025em] text-[var(--text-primary)] sm:text-[42px]">
              Paste the client&apos;s request to build your{' '}
              <em className="font-normal italic">brief.</em>
            </h2>
            <p className="font-sans text-[15.5px] font-normal leading-[1.65] tracking-[-0.01em] text-[var(--text-secondary)]">
              Generates{' '}
              <strong className="font-mono text-[13.5px] font-medium tracking-[-0.01em] text-[var(--text-primary)]">
                {slug}_Brief.docx
              </strong>
              , verifies every quote by character offset, maps the 3D Scope Atlas, and queues only
              genuine gaps for clarification.
            </p>
          </div>

          {composerBox}

          <SamplePromptChips
            onSelect={(sample) => {
              setDraft(sample.text);
              setSourceType('paste');
            }}
          />
        </div>
      </div>
    );
  }

  const lifecycleStages = computeLifecycleStages(project, messages);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-canvas)]">
      {/* Top Project Lifecycle Strip: Capture → Audit → Clarify → Approve → Protect */}
      <nav
        aria-label="Project lifecycle"
        className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-[var(--border)] bg-[var(--bg-surface)] px-4 py-2 text-[11px] sm:px-6"
      >
        <ol className="flex min-w-0 items-center gap-1.5">
          {lifecycleStages.map((stage, idx) => (
            <li key={stage.id} className="flex shrink-0 items-center gap-1.5">
              <span
                title={stage.detail}
                aria-current={stage.state === 'current' ? 'step' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 font-medium transition-colors ${
                  stage.state === 'current'
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                    : stage.state === 'done'
                      ? 'border-[var(--border)] bg-[var(--bg-canvas)] text-[var(--text-primary)]'
                      : 'border-transparent bg-transparent text-[var(--text-muted)]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    stage.state === 'current'
                      ? 'bg-[var(--brand)]'
                      : stage.state === 'done'
                        ? 'bg-[var(--sage)]'
                        : 'bg-[var(--border-strong)]'
                  }`}
                  aria-hidden="true"
                />
                <span>{stage.label}</span>
              </span>
              {idx < lifecycleStages.length - 1 ? (
                <span className="text-[var(--text-muted)]" aria-hidden="true">
                  →
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      </nav>

      {/* Active Message Stream — Scrolls Independently Above Anchored Composer With Zero Horizontal Overflow */}
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-6">
        <div className="mx-auto w-full min-w-0 max-w-2xl space-y-5">

          {messages.map((msg) => {
            if (msg.role === 'system') {
              return (
                <div
                  key={msg.id}
                  className="flex min-w-0 items-center justify-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-2 text-center text-xs text-[var(--text-secondary)] shadow-subtle"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" />
                  <span className="min-w-0 break-words [overflow-wrap:anywhere]">{msg.content}</span>
                </div>
              );
            }

            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex min-w-0 justify-end">
                  <div className="min-w-0 max-w-full rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3 shadow-subtle sm:max-w-[92%]">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono uppercase tracking-wide text-[var(--text-muted)]">
                      <span>{msg.sourceType}</span>
                      <span>{new Date(msg.createdAt).toLocaleTimeString()}</span>
                    </div>
                    <p
                      dir="auto"
                      className="whitespace-pre-wrap break-words text-[13.5px] leading-[1.65] text-[var(--text-primary)] [overflow-wrap:anywhere]"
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
                <div className="min-w-0 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)]/40 px-4 py-3.5">
                  <p className="whitespace-pre-wrap break-words text-[13.5px] leading-[1.65] text-[var(--text-primary)] [overflow-wrap:anywhere]">
                    {msg.content}
                  </p>

                  {meta?.version ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenArtifactChip(meta.changedIds)}
                        className="inline-flex max-w-full items-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs font-semibold text-[var(--brand)] transition-colors hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0 truncate">
                          {slug}_Brief.docx · v{meta.version}
                        </span>
                        {meta.changedIds && meta.changedIds.length > 0 ? (
                          <span className="shrink-0 rounded bg-[var(--brand-soft)] px-1.5 py-0.5 text-[10px]">
                            {meta.changedIds.length} updated
                          </span>
                        ) : null}
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Inline Scope Creep Guard Cards inside locked chat */}
                {scopeCheck && scopeCheck.diffs.length > 0 ? (
                  <div className="space-y-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                        <ShieldAlert className="h-4 w-4 text-[var(--amber)]" />
                        Scope Creep Guard Verdict ({scopeCheck.summary.outOfScopeCount} Out-of-Scope ·{' '}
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
            <div className="flex items-center gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3 text-xs font-medium text-[var(--text-secondary)]">
              <FileText className="h-4 w-4 animate-pulse text-[var(--brand)]" />
              <span>Updating {slug}_Brief.docx…</span>
            </div>
          ) : null}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Bottom Sticky Composer for Active Thread */}
      <div className="shrink-0 border-t border-[var(--border)] bg-[var(--bg-canvas)] px-4 pb-4 pt-3 sm:px-8">
        <div className="mx-auto max-w-2xl">{composerBox}</div>
      </div>
    </div>
  );
}
