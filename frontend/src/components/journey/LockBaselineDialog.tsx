'use client';

import React, { useState } from 'react';
import { AlertTriangle, Lock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

export interface LockBaselineDialogProps {
  isOpen: boolean;
  isLocking: boolean;
  hasActiveLink: boolean;
  openCriticalCount?: number;
  onClose: () => void;
  onConfirm: (options?: { waiveCritical?: boolean; waiverReason?: string }) => void;
}

/** Every line below matches what the lock route and this workspace actually do. */
export function LockBaselineDialog({
  isOpen,
  isLocking,
  hasActiveLink,
  openCriticalCount = 0,
  onClose,
  onConfirm,
}: LockBaselineDialogProps) {
  const [waiveConfirmed, setWaiveConfirmed] = useState(false);
  const [waiverReason, setWaiverReason] = useState('');

  const blockedByCollisions = openCriticalCount > 0;
  const canSubmit = !blockedByCollisions || (waiveConfirmed && waiverReason.trim().length >= 3);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Lock this baseline?"
      description="Locking records the requirements as they stand now as your approved baseline."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            isLoading={isLocking}
            disabled={!canSubmit}
            leftIcon={<Lock className="h-3.5 w-3.5" />}
            onClick={() =>
              onConfirm(
                blockedByCollisions
                  ? { waiveCritical: true, waiverReason: waiverReason.trim() }
                  : undefined
              )
            }
          >
            {blockedByCollisions ? 'Waive & Log Lock' : 'Lock baseline'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {blockedByCollisions ? (
          <div className="space-y-2.5 rounded-[10px] border p-3.5 text-xs tier-danger">
            <p className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {openCriticalCount} Open Critical Collision{openCriticalCount > 1 ? 's' : ''} Must Be
              Resolved or Waived
            </p>
            <label className="flex items-start gap-2 text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={waiveConfirmed}
                onChange={(e) => setWaiveConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[var(--brand)]"
              />
              <span>
                Acknowledge and record a <strong>[Manual Waiver]</strong> in the Provenance Trail to
                lock anyway.
              </span>
            </label>
            <input
              type="text"
              value={waiverReason}
              onChange={(e) => setWaiverReason(e.target.value)}
              placeholder="Waiver rationale (required, e.g., Client confirmed rush weekend build)..."
              className="h-9 w-full rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
            />
          </div>
        ) : null}

        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--text-secondary)]">
          <li>Stamps the approval time on the brief.</li>
          {hasActiveLink ? <li>Revokes the active Clarity Link. The client can no longer answer through it.</li> : null}
          <li>Turns off requirement edits and new Clarity Links in this workspace.</li>
          <li>
            Enforced by the server: further direct edits or new Clarity Links return HTTP 409 Conflict.
          </li>
          <li>There is no unlock — mid-project changes go through Scope Creep Guard.</li>
          <li>Scope Creep Guard keeps working after the lock and saves check history.</li>
        </ul>
      </div>
    </Modal>
  );
}
