'use client';

import React from 'react';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

export interface LockBaselineDialogProps {
  isOpen: boolean;
  isLocking: boolean;
  hasActiveLink: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

/** Every line below matches what the lock route and this workspace actually do. */
export function LockBaselineDialog({ isOpen, isLocking, hasActiveLink, onClose, onConfirm }: LockBaselineDialogProps) {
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
          <Button size="sm" isLoading={isLocking} leftIcon={<Lock className="h-3.5 w-3.5" />} onClick={onConfirm}>
            Lock baseline
          </Button>
        </>
      }
    >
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
    </Modal>
  );
}
