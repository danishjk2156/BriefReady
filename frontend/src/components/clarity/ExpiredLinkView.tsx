import React from 'react';
import { Clock } from 'lucide-react';
import { Card } from '@/components/ui/Card';

export function ExpiredLinkView() {
  return (
    <Card className="p-8 text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border tier-danger">
        <Clock className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="text-xl font-bold text-[var(--text-primary)]">
        Clarity Link Expired or Revoked
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
        This Clarity Link is no longer active (7-day expiry elapsed, or the project baseline was
        locked/revoked). Please ask your freelancer or agency to send a fresh Clarity Link.
      </p>
    </Card>
  );
}
