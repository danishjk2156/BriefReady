'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  FileSearch,
  Globe,
  Paperclip,
  Radio,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { AttachmentUploader } from '@/components/intake/AttachmentUploader';
import { LanguageSelector } from '@/components/intake/LanguageSelector';
import { SamplePromptChips } from '@/components/intake/SamplePromptChips';
import { VoiceInputButton } from '@/components/intake/VoiceInputButton';
import { Button } from '@/components/ui/Button';
import { JourneyRail } from '@/components/journey/JourneyRail';
import { Card } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { ApiError, apiClient } from '@/lib/apiClient';
import { getBcp47, type SamplePrompt } from '@/lib/i18n';
import { loadPreferences } from '@/lib/preferences';

// Explanatory labels for one request. The backend sends no progress events,
// so none of these claim a stage has completed.
const LOADING_STEPS = [
  'Analysing client request...',
  'Extracting stated requirements...',
  'Preparing evidence-backed review...',
];

const MIN_CHARS = 10;
const MAX_CHARS = 10000;

export default function NewBriefPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [rawMessage, setRawMessage] = useState('');
  const [sourceLanguage, setSourceLanguage] = useState('auto');
  const [outputLanguage, setOutputLanguage] = useState('en');
  const [inputMethod, setInputMethod] = useState<'paste' | 'voice' | 'sample' | 'attachment'>('paste');

  const [fieldError, setFieldError] = useState<string | null>(null);
  const [timeoutError, setTimeoutError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadingStepIndex, setLoadingStepIndex] = useState(0);
  const [streamPreview, setStreamPreview] = useState('');
  const [showAttachments, setShowAttachments] = useState(false);
  const [showLanguages, setShowLanguages] = useState(false);

  const trimmedLength = rawMessage.trim().length;
  const isOverLimit = trimmedLength > MAX_CHARS;

  // Onboarding preference only seeds the output language; it is never sent as project content.
  useEffect(() => {
    const preferred = loadPreferences().outputLanguage;
    if (preferred) setOutputLanguage(preferred);
  }, []);

  useEffect(() => {
    if (!isSubmitting) return;
    setLoadingStepIndex(0);
    const interval = window.setInterval(() => {
      setLoadingStepIndex((prev) => Math.min(prev + 1, LOADING_STEPS.length - 1));
    }, 1200);
    return () => window.clearInterval(interval);
  }, [isSubmitting]);

  const handleSampleSelect = useCallback((sample: SamplePrompt) => {
    setRawMessage(sample.text);
    setSourceLanguage(sample.sourceLanguage);
    setInputMethod('sample');
    setFieldError(null);
    setTimeoutError(null);
  }, []);

  const handleVoiceTranscript = useCallback((text: string, isFinal: boolean) => {
    if (!isFinal) return;
    setRawMessage((prev) => {
      const separator = prev.trim().length > 0 ? ' ' : '';
      return `${prev}${separator}${text}`;
    });
    setInputMethod('voice');
    setFieldError(null);
  }, []);

  const runAudit = useCallback(async () => {
    const trimmed = rawMessage.trim();
    if (trimmed.length < MIN_CHARS) {
      setFieldError(`Please enter at least ${MIN_CHARS} characters of the client's message.`);
      return;
    }
    if (trimmed.length > MAX_CHARS) {
      setFieldError(`Message exceeds the ${MAX_CHARS.toLocaleString()} character limit.`);
      return;
    }

    setFieldError(null);
    setTimeoutError(null);
    setStreamPreview('');
    setIsSubmitting(true);

    try {
      const brief = await apiClient.createAuditStream(
        {
          rawMessage: trimmed,
          sourceLanguage,
          outputLanguage,
          inputMethod,
        },
        (delta) => {
          setStreamPreview((prev) => (prev + delta).slice(-1400));
        }
      );
      router.push(`/brief/${brief.id}?view=atlas`);
    } catch (err) {
      setIsSubmitting(false);
      if (err instanceof ApiError) {
        if (err.status === 400) {
          setFieldError(err.message);
          return;
        }
        if (err.status === 429) {
          const waitText = err.retryAfterSeconds
            ? ` Please wait ${err.retryAfterSeconds}s and retry.`
            : ' Please wait a moment and retry.';
          showToast(`Rate limit reached.${waitText}`, 'error');
          return;
        }
        if (err.status === 502 || err.status === 504) {
          setTimeoutError(err.message || 'The request timed out before a response arrived.');
          return;
        }
        showToast(err.message, 'error');
      } else {
        setTimeoutError('The request timed out. Your message is safe — retry below.');
      }
    }
  }, [inputMethod, outputLanguage, rawMessage, router, showToast, sourceLanguage]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void runAudit();
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <JourneyRail brief={null} />
      <section className="mb-8">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[var(--brand)]">
          New brief
        </p>
        <h1 className="mt-2 font-display text-[30px] font-extrabold leading-[1.15] tracking-tight text-[var(--text-primary)] sm:text-[38px]">
          Start with the client&apos;s own words.
        </h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-[1.65] text-[var(--text-secondary)]">
          Paste the original request. BriefReady will identify what is agreed, what is uncertain
          and what needs clarification.
        </p>
      </section>

      <Card className="p-5 sm:p-6">
        {isSubmitting ? (
          <div className="space-y-5 py-6" aria-live="polite">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--brand)]">
                <FileSearch className="h-5 w-5 animate-pulse" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Analysing &amp; verifying client request
                </p>
                <p className="font-mono text-xs text-[var(--text-secondary)]">
                  {streamPreview
                    ? `Streaming structured audit (${streamPreview.length} chars) → deterministic quote verifier…`
                    : LOADING_STEPS[loadingStepIndex]}
                </p>
              </div>
            </div>
            {streamPreview ? (
              <div className="rounded-[12px] border border-[#2C3639] bg-[#141819] p-4 text-[#E5EAE8]">
                <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#2BC0AE]">
                  <Radio className="h-3 w-3 animate-pulse" aria-hidden="true" />
                  Live SSE Audit Stream (POST /api/briefs/audit/stream)
                </p>
                <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#A5DDB4]">
                  {streamPreview}
                </pre>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="skeleton-shimmer h-12 w-full rounded-[8px]" />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="skeleton-shimmer h-20 rounded-[8px]" />
                  <div className="skeleton-shimmer h-20 rounded-[8px]" />
                  <div className="skeleton-shimmer h-20 rounded-[8px]" />
                </div>
                <div className="skeleton-shimmer h-16 w-full rounded-[8px]" />
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="client-message-input"
                  className="text-sm font-semibold text-[var(--text-primary)]"
                >
                  Client request
                </label>
                {rawMessage.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRawMessage('');
                      setFieldError(null);
                      setTimeoutError(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear
                  </button>
                ) : null}
              </div>

              <div
                className={`overflow-hidden rounded-[12px] border bg-[var(--bg-surface)] transition-colors ${
                  fieldError || isOverLimit
                    ? 'border-[var(--danger)]'
                    : 'border-[var(--border)] focus-within:border-[var(--brand)]'
                }`}
              >
                <textarea
                  id="client-message-input"
                  dir="auto"
                  rows={8}
                  value={rawMessage}
                  onChange={(e) => {
                    setRawMessage(e.target.value);
                    if (inputMethod === 'sample') setInputMethod('paste');
                    if (fieldError) setFieldError(null);
                  }}
                  placeholder="Paste the client's raw request verbatim — e.g., “Need a modern portfolio website ASAP with five pages and a contact form.”"
                  aria-invalid={Boolean(fieldError || isOverLimit)}
                  aria-describedby="char-counter input-error"
                  className="w-full resize-y bg-transparent px-4 py-3.5 text-[15px] leading-[1.65] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />

                {/* Secondary input controls: Voice, Attachments, Language */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border)] bg-[var(--bg-subtle)]/60 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <VoiceInputButton
                      languageCode={getBcp47(sourceLanguage)}
                      onTranscript={handleVoiceTranscript}
                      onError={(msg) => showToast(msg, 'error')}
                      maxDurationSec={60}
                    />
                    <button
                      type="button"
                      aria-expanded={showAttachments}
                      onClick={() => setShowAttachments((v) => !v)}
                      className={`inline-flex h-8 max-md:h-11 items-center gap-1.5 rounded-[7px] border px-2.5 text-xs font-medium transition-colors ${
                        showAttachments
                          ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                          : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                      Attach file
                    </button>
                    <button
                      type="button"
                      aria-expanded={showLanguages}
                      onClick={() => setShowLanguages((v) => !v)}
                      className={`inline-flex h-8 max-md:h-11 items-center gap-1.5 rounded-[7px] border px-2.5 text-xs font-medium transition-colors ${
                        showLanguages
                          ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                          : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                      {sourceLanguage === 'auto' ? 'Auto' : sourceLanguage.toUpperCase()} →{' '}
                      {outputLanguage.toUpperCase()}
                    </button>
                  </div>

                  <span
                    id="char-counter"
                    className={`font-mono text-xs ${
                      isOverLimit
                        ? 'font-semibold text-[var(--danger)]'
                        : trimmedLength >= MIN_CHARS
                        ? 'text-[var(--text-secondary)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {trimmedLength.toLocaleString()} / {MAX_CHARS.toLocaleString()} chars
                  </span>
                </div>
              </div>

              {fieldError ? (
                <p
                  id="input-error"
                  role="alert"
                  className="flex items-center gap-1.5 text-xs font-medium text-[var(--danger)]"
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {fieldError}
                </p>
              ) : null}
            </div>

            {showAttachments ? (
              <AttachmentUploader
                onExtracted={(res) => {
                  setRawMessage((prev) =>
                    prev.trim() ? `${prev.trim()}\n\n${res.extractedText}` : res.extractedText
                  );
                  setInputMethod('attachment');
                  setFieldError(null);
                  setShowAttachments(false);
                  showToast(
                    `Extracted text from ${res.sourceType.toUpperCase()} attachment into brief input.`,
                    'success'
                  );
                }}
                onError={(msg) => showToast(msg, 'error')}
              />
            ) : null}

            {showLanguages ? (
              <LanguageSelector
                sourceLanguage={sourceLanguage}
                outputLanguage={outputLanguage}
                onSourceChange={setSourceLanguage}
                onOutputChange={setOutputLanguage}
              />
            ) : null}

            <SamplePromptChips onSelect={handleSampleSelect} />

            {timeoutError ? (
              <div
                role="alert"
                className="tier-danger flex flex-col gap-3 rounded-[10px] border p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">Request did not complete</p>
                    <p className="text-xs opacity-90">{timeoutError}</p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() => void runAudit()}
                >
                  Retry
                </Button>
              </div>
            ) : null}

            <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[var(--text-muted)]">
                No login required. Verbatim quotes stay in the client&apos;s original language.
              </p>
              <Button
                type="submit"
                size="lg"
                disabled={trimmedLength < MIN_CHARS || isOverLimit}
                leftIcon={<ArrowRight className="h-4 w-4" />}
              >
                Generate Project Audit
              </Button>
            </div>
          </form>
        )}
      </Card>

      <p className="mt-5 text-center text-xs text-[var(--text-muted)]">
        <Link
          href="/start"
          className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Edit your workspace preferences
        </Link>
      </p>
    </div>
  );
}
