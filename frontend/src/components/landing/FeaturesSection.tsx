'use client';

import React, { useState } from 'react';
import { Link2, MessageSquareText, ShieldAlert } from 'lucide-react';
import { ClarificationDemo } from '@/components/landing/ClarificationDemo';
import { ClarityShowcase } from '@/components/landing/ClarityShowcase';
import { LandingSection } from '@/components/landing/LandingSection';
import { ScopeGuardShowcase } from '@/components/landing/ScopeGuardShowcase';

type FeatureTab = 'clarify' | 'clarity-link' | 'scope-guard';

const TABS: { id: FeatureTab; label: string; sub: string; icon: React.ComponentType<{ className?: string }> }[] = [
  {
    id: 'clarify',
    label: 'Adaptive Clarification',
    sub: '1-at-a-time questions synced to 3D',
    icon: MessageSquareText,
  },
  {
    id: 'clarity-link',
    label: '3-Language Clarity Link',
    sub: 'No-login EN · தமிழ் · हिन्दी client sign-off',
    icon: Link2,
  },
  {
    id: 'scope-guard',
    label: 'ScopeGuard Protection',
    sub: 'Dual-quote mid-project diff & reply',
    icon: ShieldAlert,
  },
];

/**
 * Tabbed interactive feature showcase: mounts only the active feature so scrolling
 * stays compact and at most one WebGL canvas is active inside this section.
 */
export function FeaturesSection() {
  const [activeTab, setActiveTab] = useState<FeatureTab>('clarify');

  return (
    <LandingSection id="how-it-works" tone="surface">
      <div
        role="tablist"
        aria-label="Core BriefReady capabilities"
        className="mb-10 grid grid-cols-1 gap-2.5 sm:grid-cols-3"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-start gap-3 rounded-[14px] border p-4 text-left transition-all ${
                active
                  ? 'border-[var(--brand)] bg-[var(--brand-soft)] shadow-sm'
                  : 'border-[var(--border)] bg-[var(--bg-app)] hover:border-[var(--text-muted)]'
              }`}
            >
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] ${
                  active
                    ? 'bg-[var(--brand)] text-[var(--on-brand)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-sm font-bold text-[var(--text-primary)]">
                  {tab.label}
                </span>
                <span className="mt-0.5 block text-xs text-[var(--text-secondary)]">{tab.sub}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel">
        {activeTab === 'clarify' ? <ClarificationDemo /> : null}
        {activeTab === 'clarity-link' ? <ClarityShowcase /> : null}
        {activeTab === 'scope-guard' ? <ScopeGuardShowcase /> : null}
      </div>
    </LandingSection>
  );
}
