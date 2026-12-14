'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  FileText,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  Paperclip,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { ChangeOrderReplyCard } from '@/components/guard/ChangeOrderReplyCard';
import { ScopeDiffCard } from '@/components/guard/ScopeDiffCard';
import { VoiceInputButton } from '@/components/intake/VoiceInputButton';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/apiClient';
import { compressImage } from '@/lib/compressImage';
import type {
  ClarityLanguage,
  MessageAttachmentMeta,
  MessageSourceType,
  UrlReferenceArtifact,
  WorkspaceMessage,
  WorkspaceProject,
} from '@/types/brief';

export function UrlReferenceChip({
  urlRef,
  defaultExpanded = false,
}: {
  urlRef: UrlReferenceArtifact;
  defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const pageCount = urlRef.traversedUrls.length || 1;
  const label =
    urlRef.status === 'unverified'
      ? `Could not read ${urlRef.domain} — logged as unverified`
      : !urlRef.found
        ? `Scanned ${urlRef.domain} — requested detail not found`
        : `Scanned ${urlRef.domain} (${pageCount} page${pageCount === 1 ? '' : 's'}) · ${urlRef.objective}`;

  return (
    <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2 text-left font-sans text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
          <span className="truncate">{label}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {expanded ? (
        <div className="mt-2 space-y-1.5 border-t border-[var(--border)] pt-2 text-[11.5px] text-[var(--text-secondary)]">
          {urlRef.traversedUrls.length > 0 ? (
            <p className="font-mono text-[10.5px] text-[var(--text-muted)]">
              Traversed: {urlRef.traversedUrls.join(', ')}
            </p>
          ) : null}
          {urlRef.findings.length > 0 ? (
            <ul className="space-y-1">
              {urlRef.findings.map((f) => (
                <li key={f.id}>
                  <span className="font-medium text-[var(--text-primary)]">{f.label}:</span>{' '}
                  {f.summary}{' '}
                  <span className="text-[var(--text-muted)]">(“{f.evidence}”)</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const MAX_CHARS = 8000;

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[12px] text-[var(--text-primary)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderFormattedAssistantText(content: string): React.ReactNode {
  const lines = content.split(/\r?\n/);
  return (
    <div className="space-y-1.5 break-words font-sans text-[13.5px] leading-relaxed text-[var(--text-primary)] [overflow-wrap:anywhere]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" aria-hidden="true" />;
        }
        const bulletMatch = /^[-*•]\s+(.+)$/.exec(line);
        if (bulletMatch?.[1]) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--text-muted)]" aria-hidden="true" />
              <span className="min-w-0 flex-1">{renderInlineMarkdown(bulletMatch[1])}</span>
            </div>
          );
        }
        const numberedMatch = /^(\d+\.)\s+(.+)$/.exec(line);
        if (numberedMatch?.[1] && numberedMatch[2]) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="shrink-0 font-medium text-[var(--text-secondary)]">
                {numberedMatch[1]}
              </span>
              <span className="min-w-0 flex-1">{renderInlineMarkdown(numberedMatch[2])}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineMarkdown(rawLine)}</p>;
      })}
    </div>
  );
}
const MAX_FILES = 3;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = /\.(pdf|docx|txt|png|jpg|jpeg|webp)$/i;
const IMAGE_MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

interface PendingAttachment {
  id: string;
  file: File;
  previewUrl?: string;
  isImage: boolean;
}

function createImageThumbnailDataUrl(file: File): Promise<string | undefined> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
      if (!dataUrl || typeof Image === 'undefined') {
        resolve(dataUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 320;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl.slice(0, 350_000));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        } catch {
          resolve(dataUrl.slice(0, 350_000));
        }
      };
      img.onerror = () => resolve(undefined);
      img.src = dataUrl;
    };
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
}

export const SAMPLE_BAKERY_BRIEF =
  'We need a modern, sleek online bakery store built quickly for Crumb & Co. 12 product pages, Instagram gallery feed, and a fast checkout flow. Target launch: December 20, 2026. Our photographer will send all product photos and menu copy by December 28, 2026. Do not include automated GST/tax calculation. Make sure it converts really well and feels premium.';

const PROGRESS_STAGES = [
  { pct: 15, label: 'Thinking…' },
  { pct: 45, label: 'Checking your brief…' },
  { pct: 75, label: 'Verifying scope details…' },
  { pct: 92, label: 'Finalizing response…' },
] as const;

export interface ChatCanvasProps {
  project: WorkspaceProject;
  activeChatId?: string;
  currentUserId?: string | null;
  messages: WorkspaceMessage[];
  isSending: boolean;
  onSendMessage: (payload: {
    content: string;
    sourceType: MessageSourceType;
    applyChangeOrder?: boolean;
    attachments?: MessageAttachmentMeta[];
  }) => Promise<boolean>;
  onOpenArtifactChip: (changedIds?: string[]) => void;
  onOpenTab?: (tab: 'brief' | 'clarify' | 'atlas') => void;
  onCopyChatLink?: (chatId: string) => void;
  onStartInteractiveDemo?: () => void;
  composerFocusTrigger?: number;
}

export function ChatCanvas({
  project,
  activeChatId,
  currentUserId,
  messages,
  isSending,
  onSendMessage,
  onOpenArtifactChip,
  onOpenTab,
  onCopyChatLink,
  onStartInteractiveDemo,
  composerFocusTrigger = 0,
}: ChatCanvasProps) {
  const { showToast } = useToast();
  const [draft, setDraft] = useState('');
  const [sourceType, setSourceType] = useState<MessageSourceType>('paste');
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [isExtractingAttachments, setIsExtractingAttachments] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [voiceLang, setVoiceLang] = useState<ClarityLanguage>(project.outputLanguage);
  const [stageIdx, setStageIdx] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (composerFocusTrigger > 0) {
      textareaRef.current?.focus();
    }
  }, [composerFocusTrigger]);

  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);
  const isViewer = project.currentUserRole === 'viewer';

  const focusComposer = () => {
    textareaRef.current?.focus();
    textareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  useEffect(() => {
    const onFillComposer = (e: Event) => {
      const detail = (e as CustomEvent<{ text?: string }>).detail;
      if (typeof detail?.text === 'string') {
        setDraft(detail.text.slice(0, MAX_CHARS));
        setSourceType('paste');
        window.setTimeout(() => {
          textareaRef.current?.focus();
        }, 20);
      }
    };
    window.addEventListener('briefready:fill-composer', onFillComposer);
    return () => window.removeEventListener('briefready:fill-composer', onFillComposer);
  }, []);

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

  const addPendingFiles = (incoming: FileList | File[]) => {
    const list = Array.from(incoming);
    if (list.length === 0) return;

    setPendingAttachments((prev) => {
      const next = [...prev];
      for (const rawFile of list) {
        let file = rawFile;
        const isImage =
          file.type.startsWith('image/') || /\.(png|jpg|jpeg|webp)$/i.test(file.name);

        // Normalize clipboard screenshot names if needed
        if (isImage && (!file.name || file.name === 'image.png' || !ALLOWED_EXT.test(file.name))) {
          const ext = IMAGE_MIME_EXT[file.type] ?? 'png';
          file = new File([rawFile], `screenshot-${Date.now()}.${ext}`, {
            type: file.type || 'image/png',
          });
        }

        if (!ALLOWED_EXT.test(file.name) && !isImage) {
          showToast(
            `Unsupported file "${file.name}". Allowed: .png, .jpg, .jpeg, .webp, .pdf, .docx, .txt.`,
            'error'
          );
          continue;
        }
        if (file.size > MAX_FILE_BYTES) {
          showToast(`"${file.name}" exceeds the 5MB file limit.`, 'error');
          continue;
        }
        if (next.length >= MAX_FILES) {
          showToast(`You can attach up to ${MAX_FILES} files at once.`, 'error');
          break;
        }

        const previewUrl = isImage ? URL.createObjectURL(file) : undefined;
        next.push({
          id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          file,
          previewUrl,
          isImage,
        });
      }
      return next;
    });
  };

  const removePendingAttachment = (id: string) => {
    setPendingAttachments((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }

    if (imageFiles.length > 0) {
      e.preventDefault();
      addPendingFiles(imageFiles);
    }
  };

  const submitDraft = async () => {
    const trimmed = draft.trim();
    const hasFiles = pendingAttachments.length > 0;
    if ((!trimmed && !hasFiles) || trimmed.length > MAX_CHARS || isSending || isExtractingAttachments) {
      return;
    }

    const currentAttachments = [...pendingAttachments];
    let textToSend = trimmed;
    let kind: MessageSourceType = sourceType;
    let attachmentMetas: MessageAttachmentMeta[] | undefined;

    if (hasFiles) {
      setIsExtractingAttachments(true);
      try {
        const preparedFiles = await Promise.all(
          currentAttachments.map((p) => (p.isImage ? compressImage(p.file) : Promise.resolve(p.file)))
        );
        const [extracted, thumbs] = await Promise.all([
          apiClient.extractAttachments(preparedFiles, trimmed),
          Promise.all(
            currentAttachments.map(async (p) => ({
              name: p.file.name,
              mimeType: p.file.type || 'application/octet-stream',
              isImage: p.isImage,
              previewDataUrl: p.isImage ? await createImageThumbnailDataUrl(p.file) : undefined,
            }))
          ),
        ]);
        attachmentMetas = thumbs;
        kind = 'ocr';
        if (extracted.warning) {
          showToast(extracted.warning, 'info');
        }
        const extractedBlock = extracted.extractedText?.trim();
        const styleBlock = extracted.visualStyleSummary?.trim();
        const sections: string[] = [];
        if (trimmed) sections.push(trimmed);
        if (styleBlock) {
          sections.push(`[Visual Style Summary]\n${styleBlock}`);
        }
        if (extractedBlock) {
          sections.push(`[Attached Screenshot / Document Content]\n${extractedBlock}`);
        }
        if (sections.length > 0 && (styleBlock || extractedBlock)) {
          textToSend = sections.join('\n\n');
        } else if (extracted.visionStatus === 'unverified') {
          const refNote = `[Attached Unverified Visual Reference: ${currentAttachments.map((p) => p.file.name).join(', ')} — OCR unavailable; please clarify key details with the client.]`;
          textToSend = trimmed ? `${trimmed}\n\n${refNote}` : refNote;
        } else if (!textToSend) {
          textToSend = `[Attached ${currentAttachments.map((p) => p.file.name).join(', ')}]`;
        }
        textToSend = textToSend.slice(0, MAX_CHARS);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to extract text from attachment(s).',
          'error'
        );
        setIsExtractingAttachments(false);
        return;
      } finally {
        setIsExtractingAttachments(false);
      }
    }

    setDraft('');
    setSourceType('paste');
    for (const p of currentAttachments) {
      if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
    }
    setPendingAttachments([]);

    const ok = await onSendMessage({
      content: textToSend,
      sourceType: kind,
      attachments: attachmentMetas,
    });
    if (!ok) {
      setDraft(trimmed);
      setSourceType(kind);
    }
  };

  const isEmpty = messages.length === 0 && !isSending;
  const activeStage = PROGRESS_STAGES[stageIdx] ?? PROGRESS_STAGES[0];
  const busy = isSending || isExtractingAttachments || isViewer;

  const composerCapsule = (
    <div className="space-y-2.5">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        disabled={busy}
        accept=".png,.jpg,.jpeg,.webp,.pdf,.docx,.txt"
        onChange={(e) => {
          if (e.target.files) addPendingFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      <div
        data-tour="composer"
        data-explain={isLocked ? 'scope-guard' : undefined}
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingOver(false);
          if (!busy && e.dataTransfer.files.length > 0) {
            addPendingFiles(e.dataTransfer.files);
          }
        }}
        className={`rounded-3xl border bg-[var(--bg-surface)] px-4 py-3 shadow-[0_6px_24px_rgba(36,26,23,0.06)] transition-colors focus-within:border-[var(--brand)] ${
          isDraggingOver
            ? 'border-[var(--brand)] bg-[var(--brand-soft)]/30'
            : isLocked
              ? 'border-[var(--brand)]/45'
              : 'border-[var(--border-strong)]'
        }`}
      >
        {pendingAttachments.length > 0 ? (
          <div className="mb-2.5 flex flex-wrap gap-2">
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                className="group relative flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/70 p-1.5 pr-7"
              >
                {att.isImage && att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.file.name}
                    className="h-12 w-12 rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-10 items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[var(--brand)]">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </div>
                )}
                <div className="max-w-[140px] min-w-0">
                  <p className="truncate font-sans text-xs font-medium text-[var(--text-primary)]">
                    {att.file.name}
                  </p>
                  <p className="font-mono text-[10px] text-[var(--text-muted)]">
                    {att.isImage ? 'Image · Vision OCR' : 'Document'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Remove ${att.file.name}`}
                  onClick={() => removePendingAttachment(att.id)}
                  className="absolute right-1.5 top-1.5 rounded-full bg-[var(--bg-surface)] p-0.5 text-[var(--text-muted)] shadow-sm hover:text-[var(--danger)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <textarea
          ref={textareaRef}
          data-chat-composer="true"
          rows={1}
          dir="auto"
          value={draft}
          disabled={busy}
          onPaste={handlePaste}
          onChange={(e) => setDraft(e.target.value.slice(0, MAX_CHARS))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void submitDraft();
            }
          }}
          placeholder={
            isViewer
              ? 'View-only access — messaging is disabled'
              : isLocked
                ? 'Paste any new client ask to check for scope creep…'
                : project.briefData.items.length === 0
                  ? 'Paste a client request, email, WhatsApp message, or Ctrl+V a screenshot…'
                  : 'Send a follow-up, paste a screenshot (Ctrl+V), or instruct a brief edit…'
          }
          className="w-full resize-none bg-transparent px-1 py-1 font-sans text-[14px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none disabled:opacity-60"
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              title="Upload image (.png, .jpg, .webp) or document (.pdf, .docx)"
              aria-label="Upload image or document"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-45"
            >
              <Paperclip className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              title="Add photo or screenshot (or Ctrl+V in chat)"
              aria-label="Add photo or screenshot"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-45"
            >
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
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
              <span className="inline-flex items-center gap-1 font-sans text-[11px] font-medium text-[var(--brand)]">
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
              disabled={(!draft.trim() && pendingAttachments.length === 0) || busy}
              onClick={() => void submitDraft()}
              aria-label="Send message"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--brand)] text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-40"
            >
              {busy ? (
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
      <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-start overflow-y-auto bg-[var(--bg-canvas)] px-4 py-8 sm:px-8">
        <div className="mx-auto my-auto w-full max-w-2xl space-y-6">
          <div className="space-y-1.5 text-center">
            <h2 className="font-editorial text-[28px] font-medium tracking-[-0.02em] text-[var(--text-primary)] sm:text-[34px]">
              Turn messy client messages into locked scope.
            </h2>
            <p className="font-sans text-xs text-[var(--text-muted)]">
              Paste client chat  →  Client signs gaps  →  Lock &amp; block scope creep
            </p>
          </div>

          {composerCapsule}

          <div className="mx-auto w-full max-w-md divide-y divide-[var(--border)]/50">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (onStartInteractiveDemo) {
                  onStartInteractiveDemo();
                } else {
                  void onSendMessage({ content: SAMPLE_BAKERY_BRIEF, sourceType: 'paste' });
                }
              }}
              className="group flex w-full items-center justify-between py-2.5 text-left font-sans text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              <span className="flex items-center gap-2.5">
                <Sparkles className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                <span>Try the 60-second bakery demo</span>
              </span>
              <ArrowUpRight
                className="h-3.5 w-3.5 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--brand)]"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setDraft(
                  'Make a clean SaaS landing page inspired by https://stripe.com with pricing and FAQ.'
                );
                setSourceType('paste');
                focusComposer();
              }}
              className="group flex w-full items-center justify-between py-2.5 text-left font-sans text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              <span className="flex items-center gap-2.5">
                <Globe className="h-3.5 w-3.5 text-[var(--text-muted)] group-hover:text-[var(--brand)]" aria-hidden="true" />
                <span>Test website reference reading</span>
              </span>
              <ArrowUpRight
                className="h-3.5 w-3.5 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--brand)]"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="group flex w-full items-center justify-between py-2.5 text-left font-sans text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              <span className="flex items-center gap-2.5">
                <Upload className="h-3.5 w-3.5 text-[var(--text-muted)] group-hover:text-[var(--brand)]" aria-hidden="true" />
                <span>Upload a client screenshot or doc</span>
              </span>
              <ArrowUpRight
                className="h-3.5 w-3.5 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--brand)]"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-canvas)]">
      {activeChatId && onCopyChatLink ? (
        <div className="flex shrink-0 items-center justify-end border-b border-[var(--border)]/60 px-4 py-1.5 sm:px-8">
          <button
            type="button"
            onClick={() => onCopyChatLink(activeChatId)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-1 font-sans text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)]"
          >
            <Link2 className="h-3 w-3" aria-hidden="true" />
            <span>Copy Chat Link</span>
          </button>
        </div>
      ) : null}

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
              const msgAttachments = msg.artifactMeta?.attachments ?? [];
              const isOtherTeammate = Boolean(
                msg.senderUserId && currentUserId && msg.senderUserId !== currentUserId
              );
              const senderLabel = isOtherTeammate
                ? msg.senderName || 'Teammate'
                : msg.senderUserId && currentUserId && msg.senderUserId === currentUserId
                  ? 'You'
                  : msg.senderName && msg.senderName !== 'Guest'
                    ? msg.senderName
                    : 'You';
              const senderInitials = (senderLabel || 'Y')
                .split(/\s+/)
                .map((p) => p[0] ?? '')
                .join('')
                .slice(0, 2)
                .toUpperCase();

              return (
                <div
                  key={msg.id}
                  className={`flex min-w-0 flex-col ${isOtherTeammate ? 'items-start' : 'items-end'}`}
                >
                  <div className="mb-1 flex items-center gap-1.5 px-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                    {isOtherTeammate ? (
                      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[var(--brand-soft)] font-mono text-[8.5px] font-semibold text-[var(--brand)]">
                        {senderInitials}
                      </span>
                    ) : null}
                    <span>{senderLabel}</span>
                  </div>
                  <div
                    className={`min-w-0 max-w-[85%] space-y-2 rounded-2xl px-4 py-2.5 ${
                      isOtherTeammate
                        ? 'border border-[var(--border)] bg-[var(--bg-surface)]'
                        : 'bg-[var(--bg-subtle)]/80'
                    }`}
                  >
                    {msgAttachments.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {msgAttachments.map((att, idx) =>
                          att.isImage && att.previewDataUrl ? (
                            <img
                              key={`${att.name}-${idx}`}
                              src={att.previewDataUrl}
                              alt={att.name}
                              className="max-h-36 rounded-xl border border-[var(--border)] object-cover"
                            />
                          ) : (
                            <span
                              key={`${att.name}-${idx}`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-secondary)]"
                            >
                              <FileText className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
                              {att.name}
                            </span>
                          )
                        )}
                      </div>
                    ) : null}
                    <p
                      dir="auto"
                      className="whitespace-pre-wrap break-words font-sans text-[13.5px] leading-relaxed text-[var(--text-primary)] [overflow-wrap:anywhere]"
                    >
                      {msg.content}
                    </p>
                    {msg.content.includes('[Attached Unverified Visual Reference:') ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-2.5 py-1.5 text-[11px] text-[var(--text-primary)]">
                        <span>Vision OCR was unavailable for this screenshot.</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            const imgAtt = msgAttachments.find((a) => a.isImage && a.previewDataUrl);
                            if (!imgAtt?.previewDataUrl) {
                              fileInputRef.current?.click();
                              return;
                            }
                            setIsExtractingAttachments(true);
                            try {
                              const blob = await (await fetch(imgAtt.previewDataUrl)).blob();
                              const file = new File([blob], imgAtt.name || 'retry-screenshot.jpg', {
                                type: blob.type || 'image/jpeg',
                              });
                              const extracted = await apiClient.extractAttachments(
                                [file],
                                'Retry visual scan'
                              );
                              const text =
                                extracted.visualStyleSummary || extracted.extractedText;
                              if (text?.trim()) {
                                await onSendMessage({
                                  content: `[Retried Vision Scan: ${imgAtt.name}]\n\n${text.trim()}`,
                                  sourceType: 'ocr',
                                });
                              } else {
                                showToast(
                                  extracted.warning || 'Vision OCR still unavailable.',
                                  'info'
                                );
                              }
                            } catch (err) {
                              showToast(
                                err instanceof Error ? err.message : 'Retry Vision Scan failed.',
                                'error'
                              );
                            } finally {
                              setIsExtractingAttachments(false);
                            }
                          }}
                          className="rounded-md bg-[var(--brand)] px-2 py-0.5 text-[11px] font-semibold text-[var(--on-brand)] hover:bg-[var(--brand-hover)] disabled:opacity-50"
                        >
                          Retry Vision Scan
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            }

            const meta = msg.artifactMeta;
            const scopeCheck = meta?.scopeCheck;
            return (
              <div key={msg.id} className="min-w-0 space-y-3">
                <div className="min-w-0 px-1 py-0.5">
                  {renderFormattedAssistantText(msg.content)}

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

                  {meta?.urlReference ? <UrlReferenceChip urlRef={meta.urlReference} /> : null}

                  {meta?.type === 'clarity_draft_ready' && onOpenTab ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenTab('clarify')}
                        className="inline-flex items-center gap-2 rounded-full border border-[var(--brand)]/40 bg-[var(--brand-soft)] px-3 py-1 font-sans text-xs font-semibold text-[var(--brand)] transition-colors hover:bg-[var(--brand)] hover:text-[var(--on-brand)]"
                      >
                        <span>Open in Questions &amp; Publish Link</span>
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
                    <div data-explain="change-order-link">
                      <ChangeOrderReplyCard
                        initialReply={scopeCheck.changeOrderReply}
                        tone={scopeCheck.tone}
                        optionsReply={scopeCheck.optionsReply}
                        projectId={project.id}
                        canCreateLink={
                          (project.status === 'locked' || Boolean(project.briefData.isLocked)) &&
                          (scopeCheck.summary.outOfScopeCount > 0 || scopeCheck.summary.greyAreaCount > 0)
                        }
                        defaultSummary={scopeCheck.diffs
                          .filter((d) => d.verdict === 'OUT_OF_SCOPE' || d.verdict === 'GREY_AREA')
                          .map((d) => d.requestedText)
                          .join('; ')}
                      />
                    </div>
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
        <div className="relative mx-auto max-w-2xl">
          {isViewer ? (
            <div className="mb-2 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2 text-center font-sans text-xs text-[var(--text-secondary)]">
              View-only access — you can read this workspace and download the brief, but cannot send messages or edit scope.
            </div>
          ) : null}
          {composerCapsule}
        </div>
      </div>
    </div>
  );
}
