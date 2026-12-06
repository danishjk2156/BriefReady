'use client';

import React from 'react';
import { ArrowRight, GitBranch } from 'lucide-react';
import { ATLAS_STATUS } from '@/lib/atlas/status';
import type { AtlasEdgeKind, AtlasNode } from '@/lib/atlas/types';
import { StatusGlyph } from './StatusGlyph';

export interface RelatedNodeLink {
  node: AtlasNode;
  relationLabel: string;
  kind: AtlasEdgeKind;
}

export interface AtlasDetailPanelProps {
  node: AtlasNode | null;
  related?: RelatedNodeLink[];
  canIsolate: boolean;
  onIsolate: () => void;
  onClear: () => void;
  onJumpToNode?: (nodeId: string) => void;
  /** Landing demo only: record an illustrative answer for a question node. */
  onAnswer?: (questionId: string, answer: string) => void;
}

const KIND_LABEL: Record<AtlasNode['kind'], string> = {
  hub: 'Project',
  category: 'Category',
  requirement: 'Requirement',
  evidence: 'Evidence',
  question: 'Question',
  decision: 'Unsettled decision',
  scopeChange: 'Scope change',
};

export function AtlasDetailPanel({
  node,
  related = [],
  canIsolate,
  onIsolate,
  onClear,
  onJumpToNode,
  onAnswer,
}: AtlasDetailPanelProps) {
  return (
    <aside
      aria-label="Selected item"
      aria-live="polite"
      className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] p-4 text-sm"
    >
      {!node ? (
        <p className="text-[var(--text-secondary)]">
          Select any 3D card to inspect its verbatim evidence, status, and graph relationships. Arrow keys move between siblings, Escape clears.
        </p>
      ) : (
        <>
          <p className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--text-muted)]">
            {KIND_LABEL[node.kind]}
            {node.status ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-2 py-0.5 text-[var(--text-primary)]">
                <StatusGlyph status={node.status} />
                {ATLAS_STATUS[node.status].label}
              </span>
            ) : null}
            {node.sample ? <span>Illustrative sample</span> : null}
          </p>
          <h3 className="mt-1.5 text-[15px] font-semibold text-[var(--text-primary)]">{node.label}</h3>
          {node.detail ? <p className="mt-1 text-[var(--text-secondary)]">{node.detail}</p> : null}
          {node.confirmationState === 'FREELANCER_ASSUMPTION' ? (
            <p className="mt-2 rounded-[8px] border px-2.5 py-1.5 text-xs font-medium tier-proposed">
              Freelancer draft — not yet confirmed by the client. Send a Clarity Link for official sign-off.
            </p>
          ) : null}
          {node.whyItMatters && node.whyItMatters !== node.detail ? (
            <p className="mt-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Why it matters: </strong>
              {node.whyItMatters}
            </p>
          ) : null}
          {node.quote ? (
            <blockquote
              dir="auto"
              className="mt-3 rounded-[8px] border-l-2 border-[var(--brand)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
            >
              {node.quote}
            </blockquote>
          ) : null}
          {node.provenance ? (
            <p className="mt-2 text-xs text-[var(--text-muted)]">Source: {node.provenance}</p>
          ) : null}

          {/* Neo4j Bloom-inspired relationship traversal */}
          {related.length > 0 && onJumpToNode ? (
            <div className="mt-3 border-t border-[var(--border)] pt-3">
              <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <GitBranch className="h-3 w-3 text-[var(--brand)]" aria-hidden="true" />
                Connected nodes ({related.length})
              </p>
              <ul className="mt-2 space-y-1.5">
                {related.slice(0, 6).map(({ node: target, relationLabel }) => (
                  <li key={`${relationLabel}:${target.id}`}>
                    <button
                      type="button"
                      onClick={() => onJumpToNode(target.id)}
                      className="flex w-full items-center justify-between gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-left text-xs transition-colors hover:border-[var(--brand)]"
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {relationLabel} ·{' '}
                        </span>
                        <span className="font-medium text-[var(--text-primary)]">{target.label}</span>
                      </span>
                      <ArrowRight className="h-3 w-3 shrink-0 text-[var(--brand)]" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {node.kind === 'question' && node.options && onAnswer ? (
            <div className="mt-3">
              <p className="text-xs font-medium text-[var(--text-secondary)]">Try an example answer</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {node.options.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => onAnswer(node.id, option)}
                    className="min-h-[44px] rounded-full border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] sm:min-h-9"
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {canIsolate ? (
              <button
                type="button"
                onClick={onIsolate}
                className="min-h-[44px] rounded-[8px] border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] sm:min-h-9"
              >
                Isolate category
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClear}
              className="min-h-[44px] rounded-[8px] border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--bg-subtle)] sm:min-h-9"
            >
              Clear selection
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
