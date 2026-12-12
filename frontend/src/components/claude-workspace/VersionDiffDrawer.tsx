'use client';

import React, { useEffect, useState } from 'react';
import { History, Minus, Plus, RotateCcw, Pencil, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { apiClient } from '@/lib/apiClient';
import type { BriefVersionDiff, BriefVersionSummary, WorkspaceProject } from '@/types/brief';

export interface VersionDiffDrawerProps {
  project: WorkspaceProject;
  isOpen: boolean;
  onClose: () => void;
  /** Called with the restored project so the parent can refresh the brief. */
  onRestored: (project: WorkspaceProject) => void | Promise<void>;
}

function formatWhen(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString();
}

export function VersionDiffDrawer({ project, isOpen, onClose, onRestored }: VersionDiffDrawerProps) {
  const { showToast } = useToast();
  const [versions, setVersions] = useState<BriefVersionSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fromV, setFromV] = useState<number | null>(null);
  const [toV, setToV] = useState<number | null>(null);
  const [diff, setDiff] = useState<BriefVersionDiff | null>(null);
  const [isDiffing, setIsDiffing] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const isLocked = project.status === 'locked' || Boolean(project.briefData.isLocked);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    apiClient
      .listProjectVersions(project.id)
      .then((list) => {
        if (cancelled) return;
        const sorted = [...list].sort((a, b) => a.version - b.version);
        setVersions(sorted);
        const latest = sorted[sorted.length - 1]?.version ?? null;
        const prev = sorted.length > 1 ? sorted[sorted.length - 2]!.version : null;
        setToV((cur) => (cur && sorted.some((v) => v.version === cur) ? cur : latest));
        setFromV((cur) => (cur && sorted.some((v) => v.version === cur) ? cur : prev));
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load version history.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, project.id, project.version]);

  useEffect(() => {
    if (!isOpen || fromV === null || toV === null) {
      setDiff(null);
      return;
    }
    let cancelled = false;
    setIsDiffing(true);
    apiClient
      .compareProjectVersions(project.id, fromV, toV)
      .then((d) => {
        if (!cancelled) setDiff(d);
      })
      .catch((err) => {
        if (!cancelled) {
          setDiff(null);
          showToast(err instanceof Error ? err.message : 'Could not compare versions.', 'error');
        }
      })
      .finally(() => {
        if (!cancelled) setIsDiffing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, project.id, fromV, toV, showToast]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => setConfirming(false), [fromV, toV, isOpen]);

  const latestVersion = versions[versions.length - 1]?.version ?? project.version;
  // Restore targets the "Compare" (older) side; restoring the latest is a no-op.
  const restoreVersion = fromV;
  const canRestore = restoreVersion !== null && restoreVersion !== latestVersion;

  const handleRestore = async () => {
    if (restoreVersion === null || isLocked) return;
    setIsRestoring(true);
    try {
      const restored = await apiClient.rollbackProjectVersion(project.id, restoreVersion);
      await onRestored(restored);
      showToast(`Restored v${restoreVersion} as the current draft.`, 'success');
      setConfirming(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not restore version.', 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  const options = (
    <>
      {versions.map((v) => (
        <option key={v.version} value={v.version}>
          v{v.version}
          {v.version === latestVersion ? ' (latest)' : ''}
          {v.createdAt ? ` · ${formatWhen(v.createdAt)}` : ''}
        </option>
      ))}
    </>
  );

  const selectCls =
    'min-h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] px-2 text-[12.5px] text-[var(--text-primary)]';

  const delta = diff?.readinessDelta ?? 0;
  const fromSummary = versions.find((v) => v.version === fromV);
  const toSummary = versions.find((v) => v.version === toV);

  return (
    <>
      {isOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/40"
          onClick={onClose}
          aria-hidden="true"
        />
      ) : null}
      <aside
        role="dialog"
        aria-label="Version history and visual diff"
        aria-hidden={!isOpen}
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-[460px] flex-col border-l border-[var(--border)] bg-[var(--bg-canvas)] shadow-2xl transition-transform duration-300 ${
          isOpen ? 'translate-x-0' : 'pointer-events-none translate-x-full'
        }`}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">Version History</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close version history"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {isLoading ? (
            <div className="space-y-3">
              <div className="skeleton-shimmer h-16 rounded-[10px]" />
              <div className="skeleton-shimmer h-32 rounded-[10px]" />
            </div>
          ) : error ? (
            <p className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--danger)]">
              {error}
            </p>
          ) : versions.length < 2 ? (
            <p className="rounded-[10px] border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--text-secondary)]">
              Only one version exists so far. History appears after the brief is edited.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Compare
                  </span>
                  <select
                    value={fromV ?? ''}
                    onChange={(e) => setFromV(Number(e.target.value))}
                    className={selectCls}
                    aria-label="Base version"
                  >
                    {options}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Against
                  </span>
                  <select
                    value={toV ?? ''}
                    onChange={(e) => setToV(Number(e.target.value))}
                    className={selectCls}
                    aria-label="Target version"
                  >
                    {options}
                  </select>
                </label>
              </div>

              {isDiffing ? (
                <div className="skeleton-shimmer h-32 rounded-[10px]" />
              ) : diff ? (
                <>
                  <div className="flex items-center justify-between rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-2.5">
                    <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">
                      Scope Readiness
                    </span>
                    <span className="font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                      {fromSummary?.readinessScore ?? '—'}% → {toSummary?.readinessScore ?? '—'}%{' '}
                      <span
                        className={
                          delta > 0
                            ? 'text-[var(--success,#4d8a5e)]'
                            : delta < 0
                              ? 'text-[var(--danger)]'
                              : 'text-[var(--text-muted)]'
                        }
                      >
                        ({delta > 0 ? '+' : ''}
                        {delta}%)
                      </span>
                    </span>
                  </div>

                  {diff.addedItems.length + diff.removedItems.length + diff.modifiedItems.length + diff.addedExclusions.length === 0 ? (
                    <p className="rounded-[10px] border border-dashed border-[var(--border)] p-5 text-center text-sm text-[var(--text-secondary)]">
                      No differences between these versions.
                    </p>
                  ) : null}

                  <DiffSection
                    title="Items"
                    rows={[
                      ...diff.addedItems.map((i) => ({
                        kind: 'add' as const,
                        key: `a-${i.id}`,
                        text: `${i.label}: ${i.value}`,
                      })),
                      ...diff.removedItems.map((i) => ({
                        kind: 'remove' as const,
                        key: `r-${i.id}`,
                        text: `${i.label}: ${i.value}`,
                      })),
                      ...diff.modifiedItems.map((m) => ({
                        kind: 'modify' as const,
                        key: `m-${m.id}`,
                        text: m.label,
                        before: m.fromTier === m.toTier ? m.fromValue : `${m.fromValue} (${m.fromTier.toLowerCase()})`,
                        after: m.fromTier === m.toTier ? m.toValue : `${m.toValue} (${m.toTier.toLowerCase()})`,
                      })),
                    ]}
                  />
                  <DiffSection
                    title="Exclusions"
                    rows={diff.addedExclusions.map((text, i) => ({
                      kind: 'add' as const,
                      key: `ea-${i}`,
                      text,
                    }))}
                  />
                </>
              ) : null}
            </>
          )}
        </div>

        {versions.length > 0 && !error ? (
          <div className="shrink-0 space-y-2 border-t border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3">
            {confirming ? (
              <div className="flex items-center gap-2">
                <p className="flex-1 text-[12px] text-[var(--text-secondary)]">
                  Replace the current draft with v{restoreVersion}? A new version is saved.
                </p>
                <Button size="sm" variant="secondary" onClick={() => setConfirming(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="appPrimary"
                  isLoading={isRestoring}
                  onClick={() => void handleRestore()}
                >
                  Confirm
                </Button>
              </div>
            ) : (
              <Button
                size="sm"
                variant="appPrimary"
                className="h-10 w-full"
                disabled={isLocked || !canRestore}
                title={
                  isLocked
                    ? 'Baseline is locked — versions cannot be restored. Use a Change Order instead.'
                    : !canRestore
                      ? 'Pick an older version in “Compare” to restore it.'
                      : undefined
                }
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => setConfirming(true)}
              >
                {restoreVersion !== null ? `Restore v${restoreVersion}` : 'Restore this version'}
              </Button>
            )}
            {isLocked ? (
              <p className="text-center text-[11px] text-[var(--text-muted)]">
                Restore is disabled while the baseline is locked.
              </p>
            ) : null}
          </div>
        ) : null}
      </aside>
    </>
  );
}

interface DiffRow {
  kind: 'add' | 'remove' | 'modify';
  key: string;
  text: string;
  before?: string;
  after?: string;
}

function DiffSection({ title, rows }: { title: string; rows: DiffRow[] }) {
  if (rows.length === 0) return null;
  const style = {
    add: { Icon: Plus, cls: 'border-[#4d8a5e]/40 bg-[#4d8a5e]/10', icon: 'text-[#4d8a5e]', label: 'Added' },
    remove: {
      Icon: Minus,
      cls: 'border-[var(--danger)]/40 bg-[var(--danger)]/10',
      icon: 'text-[var(--danger)]',
      label: 'Removed',
    },
    modify: {
      Icon: Pencil,
      cls: 'border-[var(--brand)]/40 bg-[var(--brand-soft)]/50',
      icon: 'text-[var(--brand)]',
      label: 'Modified',
    },
  } as const;
  return (
    <section className="space-y-1.5">
      <h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
        {title}
      </h3>
      <ul className="space-y-1.5">
        {rows.map((r) => {
          const s = style[r.kind];
          return (
            <li key={r.key} className={`flex gap-2 rounded-[8px] border px-3 py-2 ${s.cls}`}>
              <s.Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${s.icon}`} aria-label={s.label} />
              <div className="min-w-0 text-[12.5px] leading-[1.5] text-[var(--text-primary)]">
                <span className={r.kind === 'remove' ? 'line-through opacity-80' : ''}>{r.text}</span>
                {r.kind === 'modify' ? (
                  <div className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                    <span className="line-through">{r.before}</span> → <span>{r.after}</span>
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
