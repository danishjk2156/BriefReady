'use client';

import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { LandingSection, SectionHeading } from '@/components/landing/LandingSection';

const FAQS = [
  {
    q: 'Is this just ChatGPT with extra steps?',
    a: 'No. A generic chatbot rewrites your client\'s message into fluent prose that silently fills gaps with guesses and forgets where decisions came from. BriefReady runs a deterministic substring offset verifier on every quote, separates Freelancer Drafts from Client-Confirmed answers, enforces server-side Baseline Locks, and diffs mid-project messages against the locked agreement.',
  },
  {
    q: 'Does BriefReady invent missing project requirements?',
    a: 'Missing details are explicitly marked "To be confirmed" with no source quote rather than filled in silently. Every confirmed quote is checked against exact character offsets, and unverified claims are downgraded to Unclear for human review.',
  },
  {
    q: 'Are my own clarification answers treated as client-approved?',
    a: 'No. Answers you save in the workspace Clarification Interview are stored as Freelancer Drafts (Proposed) and shown distinctly in the 3D Scope Atlas. Only verified quotes or answers submitted via the client\'s Clarity Link are marked Client-Confirmed.',
  },
  {
    q: 'Do clients need an account to answer clarification questions?',
    a: 'No. They open one no-login Clarity Link on phone or desktop and answer only the open questions. The link expires after 7 days, locks into a read-only receipt on submission, and is revoked if you lock or delete the brief.',
  },
  {
    q: 'What happens when a client changes the agreed scope mid-project?',
    a: 'Lock the baseline first so direct edits are blocked on the server. Paste the client\'s new message into ScopeGuard to get In-Scope, Grey Area, or Out-of-Scope verdicts with side-by-side quotes, a 3D Scope Atlas diff view, and an editable draft Change-Order reply. BriefReady never sends messages on your behalf.',
  },
  {
    q: 'Can I switch out of 3D if I prefer text or a schedule?',
    a: 'Yes. Every project opens with synchronized 3D Scope Atlas, List, and Timeline views, plus keyboard navigation, reduced-motion support, and an automatic 2D fallback when WebGL is unavailable.',
  },
  {
    q: 'What happens when the analysis is uncertain?',
    a: 'Uncertain items are flagged Unclear, subjective words like "modern" or "ASAP" are highlighted with exact risk explanations, and a prioritized clarifying question is generated with why it matters.',
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <LandingSection id="faq">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-16">
        <SectionHeading title="Questions people ask before trusting a scope tool." />

        <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {FAQS.map((item, index) => {
            const isOpen = openIndex === index;
            return (
              <li key={item.q}>
                <h3>
                  <button
                    type="button"
                    id={`faq-q-${index}`}
                    aria-expanded={isOpen}
                    aria-controls={`faq-a-${index}`}
                    onClick={() => setOpenIndex(isOpen ? null : index)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-4 py-4 text-start font-display text-[17px] font-bold tracking-tight"
                  >
                    {item.q}
                    <Plus
                      aria-hidden="true"
                      className={`h-5 w-5 shrink-0 text-[var(--brand)] transition-transform duration-300 ${
                        isOpen ? 'rotate-45' : ''
                      }`}
                    />
                  </button>
                </h3>
                <div
                  id={`faq-a-${index}`}
                  role="region"
                  aria-labelledby={`faq-q-${index}`}
                  className={`grid transition-[grid-template-rows] duration-300 ${
                    isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="max-w-2xl pb-5 text-[15px] leading-[1.7] text-[var(--text-secondary)]">
                      {item.a}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </LandingSection>
  );
}
