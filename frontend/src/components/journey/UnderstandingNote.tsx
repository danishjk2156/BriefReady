'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import type { BriefDetail } from '@/types/brief';

const key = (id: string) => `briefready.understanding.${id}`;

/**
 * Shown the first time a brief opens in the Atlas. The motion is the Atlas's own intro; this only
 * says what was found and can be skipped.
 */
export function UnderstandingNote({ brief }: { brief: BriefDetail }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(key(brief.id))) return;
      window.localStorage.setItem(key(brief.id), '1');
    } catch {
      // Storage can be blocked; showing the note again is harmless.
    }
    setVisible(true);
  }, [brief.id]);

  if (!visible) return null;

  const count = (tier: string) => brief.items.filter((i) => i.tier === tier).length;

  return (
    <div role="status" className="flex flex-col gap-3 rounded-[10px] border border-[var(--brand)] bg-[var(--brand-soft)] p-3.5 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-[var(--text-primary)]">
        BriefReady read the client&apos;s message and found {brief.items.length} requirement
        {brief.items.length === 1 ? '' : 's'}: {count('CONFIRMED')} confirmed, {count('UNCLEAR')} unclear,{' '}
        {count('MISSING')} missing. Select any card to see the exact quote behind it.
      </p>
      <Button size="sm" variant="secondary" onClick={() => setVisible(false)}>
        Skip
      </Button>
    </div>
  );
}
