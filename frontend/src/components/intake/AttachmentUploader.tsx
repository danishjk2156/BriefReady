'use client';

import React, { useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Loader2, Paperclip, Sparkles, Upload, X } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import type { AttachmentExtractResponse } from '@/types/brief';

const MAX_FILES = 3;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = /\.(pdf|docx|txt|png|jpg|jpeg|webp)$/i;

export interface AttachmentUploaderProps {
  onExtracted: (result: AttachmentExtractResponse) => void;
  onError?: (message: string) => void;
  disabled?: boolean;
}

function fileBadge(name: string): { label: string; isImage: boolean } {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf')) return { label: 'PDF', isImage: false };
  if (lower.endsWith('.docx')) return { label: 'DOCX', isImage: false };
  if (lower.endsWith('.txt')) return { label: 'TXT', isImage: false };
  return { label: 'VISION OCR', isImage: true };
}

/**
 * Multi-file attachment extractor wired to `POST /api/attachments/extract`.
 * Supports .pdf (pdf-parse), .docx (mammoth), .txt, and screenshots (.png, .jpg, .webp via Vision OCR).
 */
export function AttachmentUploader({
  onExtracted,
  onError,
  disabled = false,
}: AttachmentUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [lastSource, setLastSource] = useState<string | null>(null);

  const addFiles = (incoming: FileList | File[]) => {
    const list = Array.from(incoming);
    const next = [...files];

    for (const file of list) {
      if (!ALLOWED_EXT.test(file.name)) {
        onError?.(
          `Unsupported file "${file.name}". Allowed: .pdf, .docx, .txt, .png, .jpg, .webp.`
        );
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        onError?.(`"${file.name}" exceeds the 5MB file limit.`);
        continue;
      }
      if (next.length >= MAX_FILES) {
        onError?.(`You can attach up to ${MAX_FILES} files at once.`);
        break;
      }
      if (!next.some((f) => f.name === file.name && f.size === file.size)) {
        next.push(file);
      }
    }
    setFiles(next);
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleExtract = async () => {
    if (files.length === 0 || isExtracting) return;
    setIsExtracting(true);
    try {
      const result = await apiClient.extractAttachments(files);
      setLastSource(result.sourceType.toUpperCase());
      onExtracted(result);
      setFiles([]);
    } catch (err) {
      onError?.(
        err instanceof Error ? err.message : 'Unable to extract text from uploaded attachment(s).'
      );
    } finally {
      setIsExtracting(false);
    }
  };

  return (
    <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)]/45 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Attach Brief PDF, DOCX, TXT or Chat Screenshots (Vision OCR)
          </span>
        </div>
        <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
          Max {MAX_FILES} files · 5MB each
        </span>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!disabled && e.dataTransfer.files.length > 0) {
            addFiles(e.dataTransfer.files);
          }
        }}
        className={`mt-2.5 flex flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed px-4 py-4 text-center transition-colors ${
          isDragging
            ? 'border-[var(--brand)] bg-[var(--brand-soft)]/50'
            : 'border-[var(--border)] bg-[var(--bg-surface)]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          disabled={disabled || isExtracting}
          accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
        <Upload className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
        <p className="text-xs text-[var(--text-secondary)]">
          Drop client PDFs, Word docs, or WhatsApp screenshots here, or{' '}
          <button
            type="button"
            disabled={disabled || isExtracting}
            onClick={() => inputRef.current?.click()}
            className="font-semibold text-[var(--brand)] hover:underline disabled:opacity-50"
          >
            browse files
          </button>
        </p>
        {lastSource ? (
          <p className="font-mono text-[10.5px] text-[var(--brand)]">
            Last extracted from {lastSource} — appended to message below
          </p>
        ) : null}
      </div>

      {files.length > 0 ? (
        <div className="mt-3 space-y-2">
          <ul className="space-y-1.5">
            {files.map((file, idx) => {
              const badge = fileBadge(file.name);
              return (
                <li
                  key={`${file.name}-${file.size}`}
                  className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {badge.isImage ? (
                      <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-tertiary)]" aria-hidden="true" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
                    )}
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {file.name}
                    </span>
                    <span className="shrink-0 rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--text-secondary)]">
                      {badge.label}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${file.name}`}
                    onClick={() => removeFile(idx)}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={disabled || isExtracting}
              onClick={() => void handleExtract()}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[var(--brand)] px-3.5 text-xs font-semibold text-[var(--on-brand)] hover:bg-[var(--brand-hover)] disabled:opacity-50"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Extracting text…
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Extract Text Into Brief ({files.length})
                </>
              )}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
