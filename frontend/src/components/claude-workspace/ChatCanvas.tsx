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

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-[var(--bg-canvas)]">
      {/* Message Stream or Minimal Empty Starter */}
      <div className="flex-1 overflow-y-auto px-4 py-7 sm:px-8">
        <div className="mx-auto max-w-2xl space-y-6">
          {messages.length === 0 && !isSending ? (
            <div className="space-y-5 rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)]/75 p-6 sm:p-7">
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--brand)]">
                  <Sparkles className="h-3 w-3" />
                  Zero-Fabrication Scoping
                </p>
                <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                  Start with the client&apos;s own words.
                </h2>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Paste a request, dictate, or attach a file. Every message updates{' '}
                  <strong className="text-[var(--text-primary)]">{slug}_Brief.docx</strong> live.
                </p>
              </div>

              <SamplePromptChips
                onSelect={(sample) => {
                  setDraft(sample.text);
                  setSourceType('paste');
                }}
              />
            </div>
          ) : null}

          {messages.map((msg) => {
            if (msg.role === 'system') {
              return (
                <div
                  key={msg.id}
                  className="flex items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-1.5 text-center text-xs text-[var(--text-secondary)] shadow-subtle"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" />
                  <span>{msg.content}</span>
                </div>
              );
            }

            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3 shadow-subtle">
                    <div className="mb-1 flex items-center justify-between gap-3 text-[10px] font-mono uppercase tracking-wide text-[var(--text-muted)]">
                      <span>{msg.sourceType}</span>
                      <span>{new Date(msg.createdAt).toLocaleTimeString()}</span>
                    </div>
                    <p
                      dir="auto"
                      className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-[var(--text-primary)]"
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
              <div key={msg.id} className="space-y-3">
                <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)]/40 px-4 py-3.5">
                  <p className="text-[13.5px] leading-relaxed text-[var(--text-primary)]">{msg.content}</p>

                  {meta?.version ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenArtifactChip(meta.changedIds)}
                        className="inline-flex items-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs font-semibold text-[var(--brand)] transition-colors hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>
                          {slug}_Brief.docx · v{meta.version}
                        </span>
                        {meta.changedIds && meta.changedIds.length > 0 ? (
                          <span className="rounded bg-[var(--brand-soft)] px-1.5 py-0.5 text-[10px]">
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
                        <ScopeDiffCard key={diff.id} diff={diff} />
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

      {/* Bottom Sticky Minimal Claude-Style Composer */}
      <div className="shrink-0 bg-[var(--bg-canvas)] px-4 pb-5 pt-2 sm:px-8">
        <div className="mx-auto max-w-2xl space-y-2">
          {showUploader ? (
            <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)]/50 p-3">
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

          <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] p-2.5 shadow-subtle focus-within:border-[var(--brand)]">
            <textarea
              rows={2}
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
                  ? 'Baseline Locked — paste any new client message to run Scope Creep Guard…'
                  : project.briefData.items.length === 0
                    ? 'Paste a raw client message or instruction…'
                    : 'Paste a follow-up reply, or instruct: "Exclude tax setup and shift deadline to Dec 20"…'
              }
              className="w-full resize-none bg-transparent px-1.5 py-1 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
              <div className="flex flex-wrap items-center gap-1.5">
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
                  className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Paperclip className="h-3.5 w-3.5" />
                  Attach OCR / PDF
                </button>
                <select
                  aria-label="Output language"
                  value={voiceLang}
                  onChange={(e) => setVoiceLang(e.target.value as ClarityLanguage)}
                  className="h-8 rounded-[7px] border border-[var(--border)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-secondary)]"
                >
                  <option value="en">EN</option>
                  <option value="ta">தமிழ்</option>
                  <option value="hi">हिन्दी</option>
                </select>
              </div>

              <div className="flex items-center gap-2.5">
                {isLocked ? (
                  <span className="hidden items-center gap-1 font-mono text-[10px] font-semibold text-[var(--brand)] sm:inline-flex">
                    <Lock className="h-3 w-3" />
                    ScopeGuard Active
                  </span>
                ) : null}
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  {draft.length.toLocaleString()} / 8,000
                </span>
                <button
                  type="button"
                  disabled={!draft.trim() || isSending}
                  onClick={() => void submitDraft()}
                  aria-label="Send message"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--brand)] text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-40"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
