'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Lock, ShieldAlert, FileText } from 'lucide-react';
import { ChangeOrderReplyCard } from '@/components/guard/ChangeOrderReplyCard';
import { ScopeDiffCard } from '@/components/guard/ScopeDiffCard';
import { JourneyRail } from '@/components/journey/JourneyRail';
import { LockBaselineDialog } from '@/components/journey/LockBaselineDialog';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ScrollDepthStage } from '@/components/ui/ScrollDepthStage';
import { CardBody, CardContainer, CardItem } from '@/components/ui/ThreeDCard';
import { useToast } from '@/components/ui/Toast';
import { useBriefSync } from '@/hooks/useBriefSync';
import { apiClient } from '@/lib/apiClient';
import { scopeCheckToAtlas } from '@/lib/journey/scopeGuardGraph';
import type { ScopeCheckResponse } from '@/types/brief';

const AtlasViewer = dynamic(() => import('@/components/atlas/AtlasViewer').then((m) => m.AtlasViewer), {
  ssr: false,
  loading: () => (
    <div className="h-[460px] rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)]" role="status" aria-label="Loading Scope Atlas" />
  ),
});

const SAMPLE_MIDPROJECT_MSG =
  'Hey quick update! Can we also add a full blog CMS with categories, dark mode toggle, and Google Analytics dashboard? Also let us make sure the contact form emails go to two addresses.';

export default function ScopeCreepGuardPage() {
  const params = useParams<{ id: string }>();
  const briefId = params?.id;
  const { brief, isLoading, error, mutate } = useBriefSync(briefId);
  const { showToast } = useToast();

  const [newMessage, setNewMessage] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [isLocking, setIsLocking] = useState(false);
  const [result, setResult] = useState<ScopeCheckResponse | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [resultView, setResultView] = useState<'cards' | 'atlas'>('cards');
  const [isLockDialogOpen, setIsLockDialogOpen] = useState(false);

  const pastChecks = useMemo(() => brief?.scopeChecks ?? [], [brief?.scopeChecks]);

  useEffect(() => {
    if (!result && pastChecks.length > 0) {
      setResult(pastChecks[0]);
    }
  }, [pastChecks, result]);

  const verdictGraph = useMemo(() => (brief && result ? scopeCheckToAtlas(brief, result) : null), [brief, result]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <div className="skeleton-shimmer h-64 rounded-[12px]" />
      </div>
    );
  }

  if (error || !brief) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Card className="p-8">
          <h1 className="text-xl font-bold text-[var(--text-primary)]">Brief Not Found</h1>
          <div className="mt-5">
            <Link
              href="/new"
              className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-[var(--brand)] px-4 text-sm font-medium text-[var(--on-brand)]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Intake
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const handleLock = async () => {
    setIsLocking(true);
    try {
      const updated = await apiClient.lockBrief(brief.id);
      await mutate(updated, { revalidate: false });
      setIsLockDialogOpen(false);
      showToast('Baseline locked.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not lock baseline.', 'error');
    } finally {
      setIsLocking(false);
    }
  };

  const handleCheck = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newMessage.trim().length < 10) {
      showToast('Paste at least 10 characters from the mid-project client message.', 'error');
      return;
    }

    setIsChecking(true);
    setCheckError(null);
    try {
      const checkRes = await apiClient.checkScopeCreep(brief.id, newMessage.trim());
      setResult(checkRes);
      await mutate();
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'Scope check failed.');
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <JourneyRail brief={brief} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/brief/${brief.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Audit Workspace
          </Link>
          <h1 className="mt-1.5 flex items-center gap-2 text-2xl font-bold text-[var(--text-primary)]">
            <ShieldAlert className="h-6 w-6 text-[var(--brand)]" aria-hidden="true" />
            Mid-Project Scope Creep Guard
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Diff a new client message against <strong>{brief.title}</strong> with dual-quote proof.
          </p>
        </div>

        {brief.isLocked ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-semibold tier-confirmed">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Baseline Locked
          </span>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            isLoading={isLocking}
            leftIcon={<Lock className="h-3.5 w-3.5" />}
            onClick={() => setIsLockDialogOpen(true)}
          >
            Lock Baseline Now
          </Button>
        )}
      </div>

      <Card className="mb-6">
        <form onSubmit={handleCheck} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="midproject-msg"
              className="text-sm font-semibold text-[var(--text-primary)]"
            >
              Paste New Client Message
            </label>
            <button
              type="button"
              onClick={() => setNewMessage(SAMPLE_MIDPROJECT_MSG)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand)]"
            >
              <FileText className="h-3 w-3 text-[var(--brand)]" aria-hidden="true" />
              Try Sample Mid-Project Request
            </button>
          </div>

          <textarea
            id="midproject-msg"
            dir="auto"
            rows={5}
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Paste the client's mid-project email, Slack, or WhatsApp request..."
            className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-3.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />

          {checkError ? (
            <p role="alert" className="flex items-start gap-2 rounded-[8px] border p-2.5 text-xs font-medium tier-danger">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {checkError} Your message is still in the box. Press Diff Against Baseline to retry.
            </p>
          ) : null}

          <div className="flex justify-end">
            <Button
              type="submit"
              isLoading={isChecking}
              disabled={newMessage.trim().length < 10}
              leftIcon={<ShieldAlert className="h-4 w-4" />}
            >
              Diff Against Baseline
            </Button>
          </div>
        </form>
      </Card>

      {pastChecks.length > 1 ? (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-[var(--text-muted)]">Saved checks:</span>
          {pastChecks.slice(0, 5).map((chk, idx) => (
            <button
              key={`${chk.checkedAt}-${idx}`}
              type="button"
              onClick={() => setResult(chk)}
              className={`rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                result?.checkedAt === chk.checkedAt
                  ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                  : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {new Date(chk.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {chk.summary.outOfScopeCount} out / {chk.summary.greyAreaCount} grey
            </button>
          ))}
        </div>
      ) : null}

      {result ? (
        <ScrollDepthStage className="space-y-6">
          <div className="grid grid-cols-3 gap-3 text-center">
            <CardContainer tiltDivisor={18}>
              <CardBody className="rounded-[12px] border p-3.5 tier-confirmed">
                <CardItem translateZ={32} className="font-mono text-2xl font-bold">
                  {result.summary.inScopeCount}
                </CardItem>
                <CardItem translateZ={18} className="text-xs font-medium">
                  In-Scope
                </CardItem>
              </CardBody>
            </CardContainer>
            <CardContainer tiltDivisor={18}>
              <CardBody className="rounded-[12px] border p-3.5 tier-unclear">
                <CardItem translateZ={32} className="font-mono text-2xl font-bold">
                  {result.summary.greyAreaCount}
                </CardItem>
                <CardItem translateZ={18} className="text-xs font-medium">
                  Grey Area
                </CardItem>
              </CardBody>
            </CardContainer>
            <CardContainer tiltDivisor={18}>
              <CardBody className="rounded-[12px] border p-3.5 tier-danger">
                <CardItem translateZ={32} className="font-mono text-2xl font-bold">
                  {result.summary.outOfScopeCount}
                </CardItem>
                <CardItem translateZ={18} className="text-xs font-medium">
                  Out-of-Scope
                </CardItem>
              </CardBody>
            </CardContainer>
          </div>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Dual-Quote Scope Verdict
              </h2>
              <div role="group" aria-label="Verdict view" className="inline-flex rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] p-1">
                {(['cards', 'atlas'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={resultView === mode}
                    onClick={() => setResultView(mode)}
                    className={`min-h-[44px] rounded-[8px] px-4 text-xs font-semibold sm:min-h-8 ${
                      resultView === mode
                        ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    {mode === 'cards' ? 'Cards' : 'Scope Atlas'}
                  </button>
                ))}
              </div>
            </div>
            {resultView === 'atlas' && verdictGraph ? (
              <AtlasViewer graph={verdictGraph} variant="workspace" />
            ) : (
              result.diffs.map((diff) => <ScopeDiffCard key={diff.id} diff={diff} />)
            )}
          </section>

          <ChangeOrderReplyCard initialReply={result.changeOrderReply} />
        </ScrollDepthStage>
      ) : null}

      <LockBaselineDialog
        isOpen={isLockDialogOpen}
        isLocking={isLocking}
        hasActiveLink={brief.activeClarityLink?.status === 'ACTIVE'}
        onClose={() => setIsLockDialogOpen(false)}
        onConfirm={() => void handleLock()}
      />
    </div>
  );
}
