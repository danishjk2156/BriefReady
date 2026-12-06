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

/** Small, restrained architectural preview shown alongside the empty intake studio on wide screens. */
function EmptyAtlasPreviewCard() {
  return (
    <aside
      aria-label="Scope Atlas architectural preview"
      className="hidden rounded-[16px] border border-[#3B2C26] bg-[#171311] p-5 text-[#F3EAE1] shadow-[0_18px_44px_rgba(23,19,17,0.14)] xl:block"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-[#D99A7D]">
          Scope Atlas Preview
        </span>
        <span className="rounded-full border border-[#3B2C26] bg-[#271C18] px-2 py-0.5 font-mono text-[9.5px] text-[#D5B46A]">
          6 Clusters
        </span>
      </div>

      <div className="mt-4">
        <svg
          viewBox="0 0 320 156"
          fill="none"
          className="h-auto w-full"
          role="img"
          aria-label="Architectural blueprint preview showing a central project hub linked to six scope clusters"
        >
          <rect x="0.5" y="0.5" width="319" height="155" rx="10" fill="#201A18" stroke="#3B2C26" />
          <path d="M22 130H298M42 108H278M62 86H258" stroke="#2D221E" strokeWidth="1" />
          <path d="M160 78L64 42" stroke="#D8DC79" strokeOpacity="0.72" strokeWidth="1.2" />
          <path d="M160 78L160 28" stroke="#D8DC79" strokeOpacity="0.72" strokeWidth="1.2" />
          <path d="M160 78L256 42" stroke="#D5B46A" strokeWidth="1.2" />
          <path d="M160 78L256 114" stroke="#D5B46A" strokeWidth="1.2" />
          <path d="M160 78L160 128" stroke="#827871" strokeDasharray="3 3" strokeWidth="1.1" />
          <path d="M160 78L64 114" stroke="#D99A7D" strokeWidth="1.2" />

          <rect x="118" y="62" width="84" height="32" rx="7" fill="#29211E" stroke="#D5B46A" strokeWidth="1.3" />
          <text x="160" y="75" textAnchor="middle" fill="#D5B46A" fontSize="7.5" fontFamily="monospace">
            PROJECT HUB
          </text>
          <text x="160" y="87" textAnchor="middle" fill="#F3EAE1" fontSize="9.5" fontWeight="600">
            Scope Atlas
          </text>

          {[
            { x: 16, y: 28, w: 74, label: 'Deliverables', dot: '#3B7A57' },
            { x: 124, y: 12, w: 72, label: 'Features', dot: '#3B7A57' },
            { x: 230, y: 28, w: 74, label: 'Design', dot: '#D5B46A' },
            { x: 230, y: 100, w: 74, label: 'Timeline', dot: '#D5B46A' },
            { x: 112, y: 120, w: 96, label: 'Responsibilities', dot: '#827871' },
            { x: 16, y: 100, w: 74, label: 'Constraints', dot: '#B8422B' },
          ].map((node) => (
            <g key={node.label}>
              <rect
                x={node.x}
                y={node.y}
                width={node.w}
                height="24"
                rx="6"
                fill="#FFFCF7"
                stroke={node.dot}
                strokeWidth="1.1"
              />
              <circle cx={node.x + 10} cy={node.y + 12} r="2.8" fill={node.dot} />
              <text x={node.x + 17} y={node.y + 15} fill="#241A17" fontSize="8.5" fontWeight="600">
                {node.label}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <ol className="mt-4 space-y-2.5 border-t border-[#3B2C26] pt-4">
        {[
          { num: '01', text: 'Extract confirmed scope with exact source offsets.' },
          { num: '02', text: 'Surface ambiguous wording & missing decisions.' },
          { num: '03', text: 'Generate live Brief, Clarity Link, and 3D Atlas.' },
        ].map((step) => (
          <li key={step.num} className="flex items-start gap-2.5">
            <span className="font-mono text-[10.5px] font-medium text-[#F05A36]">{step.num}</span>
            <span className="font-sans text-[12.5px] leading-[1.45] text-[#C8B8AD]">{step.text}</span>
          </li>
        ))}
      </ol>
    </aside>
  );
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

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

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
    await onSendMessage({ content: textToSend, sourceType: kind });
  };

  const isEmpty = messages.length === 0 && !isSending;

  const composerBox = (
    <div className="space-y-3">
      {showUploader ? (
        <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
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

      <div
        className={`rounded-[16px] border border-[var(--border-strong)] bg-[var(--bg-surface)] transition-colors focus-within:border-[var(--brand)] ${
          isEmpty
            ? 'p-4 shadow-[0_12px_34px_rgba(36,26,23,0.07)] sm:p-5'
            : 'p-3 shadow-[0_6px_20px_rgba(36,26,23,0.05)]'
        }`}
      >
        <textarea
          rows={isEmpty ? 5 : 2}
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
                ? 'Paste a client email, WhatsApp thread, meeting notes, or project request here…'
                : 'Paste a follow-up reply, or instruct: "Exclude tax setup and shift deadline to Dec 20"…'
          }
          className={`w-full resize-none bg-transparent px-1 py-1 font-sans font-normal leading-[1.65] tracking-[-0.005em] text-[var(--text-primary)] placeholder:font-sans placeholder:font-normal placeholder:text-[var(--text-muted)] focus:outline-none ${
            isEmpty ? 'text-[15.5px] placeholder:text-[15.5px]' : 'text-[14.5px] placeholder:text-[14.5px]'
          }`}
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border)] pt-3">
          <div className="flex items-center gap-2">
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
              className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-[var(--border)] bg-[var(--bg-canvas)] px-3 font-sans text-[13px] font-medium tracking-[-0.01em] text-[var(--text-secondary)] transition-colors hover:border-[var(--brand)] hover:text-[var(--text-primary)]"
            >
              <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Attach</span>
            </button>
            <select
              aria-label="Output language"
              value={voiceLang}
              onChange={(e) => setVoiceLang(e.target.value as ClarityLanguage)}
              className="h-9 rounded-[9px] border border-[var(--border)] bg-[var(--bg-canvas)] px-2.5 font-sans text-[13px] font-medium tracking-[-0.01em] text-[var(--text-secondary)] focus:border-[var(--brand)] focus:outline-none"
            >
              <option value="en">EN</option>
              <option value="ta">தமிழ்</option>
              <option value="hi">हिन्दी</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            {isLocked ? (
              <span className="hidden items-center gap-1 font-sans text-[11.5px] font-semibold tracking-[-0.01em] text-[var(--brand)] sm:inline-flex">
                <Lock className="h-3 w-3" aria-hidden="true" />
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
              className={`inline-flex items-center justify-center gap-2 rounded-[10px] bg-[var(--brand)] font-sans font-semibold tracking-[-0.01em] text-[var(--on-brand)] shadow-[0_2px_10px_rgba(184,66,43,0.18)] transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-45 ${
                isEmpty ? 'h-11 px-5 text-[14px]' : 'h-9 px-3.5 text-[13px]'
              }`}
            >
              <span>{isEmpty ? 'Generate Scope Audit' : isLocked ? 'Run ScopeGuard' : 'Send'}</span>
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (isEmpty) {
    return (
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center overflow-y-auto bg-[var(--bg-canvas)] px-5 py-8 sm:px-8 lg:px-10">
        <div className="grid w-full max-w-[1020px] grid-cols-1 items-center gap-8 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-8">
            <div className="space-y-3">
              <p className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-medium uppercase tracking-[0.16em] text-[var(--brand)]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Step 01 · Evidence-Backed Scope Audit
              </p>
              <h2 className="font-editorial text-[36px] font-medium leading-[1.03] tracking-[-0.025em] text-[var(--text-primary)] sm:text-[44px]">
                Start with the client&apos;s own{' '}
                <em className="font-normal italic">words.</em>
              </h2>
              <p className="max-w-2xl font-sans text-[15.5px] font-normal leading-[1.65] tracking-[-0.01em] text-[var(--text-secondary)]">
                Paste a request, dictate a conversation or attach a project document. BriefReady
                will structure the requirements and identify what needs clarification.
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

          <div className="xl:col-span-4">
            <EmptyAtlasPreviewCard />
          </div>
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
        className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-[var(--border)] bg-[var(--bg-surface)] px-4 py-2.5 text-[12px] sm:px-6"
      >
        <ol className="flex min-w-0 items-center gap-2">
          {lifecycleStages.map((stage, idx) => (
            <li key={stage.id} className="flex shrink-0 items-center gap-2">
              <span
                title={stage.detail}
                aria-current={stage.state === 'current' ? 'step' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-[7px] border px-2.5 py-1 font-sans text-[12px] font-medium transition-colors ${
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
                        ? 'bg-[var(--tier-confirmed-border)]'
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
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-6 sm:px-6">
        <div className="mx-auto w-full min-w-0 max-w-2xl space-y-5">
          {messages.map((msg) => {
            if (msg.role === 'system') {
              return (
                <div
                  key={msg.id}
                  className="flex min-w-0 items-center justify-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-2.5 text-center font-sans text-[12.5px] text-[var(--text-secondary)] shadow-subtle"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" />
                  <span className="min-w-0 break-words [overflow-wrap:anywhere]">{msg.content}</span>
                </div>
              );
            }

            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex min-w-0 justify-end">
                  <div className="min-w-0 max-w-full rounded-[16px] border border-[var(--border)] bg-[var(--bg-surface)] px-5 py-4 shadow-subtle sm:max-w-[92%]">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      <span>{msg.sourceType}</span>
                      <span>{new Date(msg.createdAt).toLocaleTimeString()}</span>
                    </div>
                    <p
                      dir="auto"
                      className="whitespace-pre-wrap break-words font-sans text-[15px] leading-[1.65] text-[var(--text-primary)] [overflow-wrap:anywhere]"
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
                <div className="min-w-0 rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)]/55 px-5 py-4">
                  <p className="whitespace-pre-wrap break-words font-sans text-[14.5px] leading-[1.65] text-[var(--text-primary)] [overflow-wrap:anywhere]">
                    {msg.content}
                  </p>

                  {meta?.version ? (
                    <div className="mt-3.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenArtifactChip(meta.changedIds)}
                        className="inline-flex max-w-full items-center gap-2 rounded-[9px] border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-2 font-sans text-[12.5px] font-semibold text-[var(--brand)] transition-colors hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 truncate">{project.title}</span>
                        <span className="shrink-0 font-mono text-[10.5px] font-medium text-[var(--text-secondary)]">
                          v{meta.version}
                        </span>
                        {meta.changedIds && meta.changedIds.length > 0 ? (
                          <span className="shrink-0 rounded-full bg-[var(--brand-soft)] px-2 py-0.5 font-mono text-[10px]">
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
                      <span className="inline-flex items-center gap-1.5 font-sans text-[13px] font-semibold text-[var(--text-primary)]">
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
            <div className="flex items-center gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3 font-sans text-[13px] font-medium text-[var(--text-secondary)]">
              <FileText className="h-4 w-4 animate-pulse text-[var(--brand)]" aria-hidden="true" />
              <span>Structuring requirements and verifying quotes…</span>
            </div>
          ) : null}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Bottom Sticky Composer for Active Thread */}
      <div className="shrink-0 border-t border-[var(--border)] bg-[var(--bg-canvas)] px-4 pb-4 pt-3 sm:px-6">
        <div className="mx-auto max-w-2xl">{composerBox}</div>
      </div>
    </div>
  );
}
