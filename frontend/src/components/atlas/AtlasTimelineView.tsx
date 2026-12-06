'use client';

import React, { useMemo } from 'react';
import { ArrowRight, Calendar, CheckCircle2, Clock, GitBranch, HelpCircle, ShieldAlert } from 'lucide-react';
import { ATLAS_STATUS } from '@/lib/atlas/status';
import type { AtlasGraph, AtlasNode } from '@/lib/atlas/types';
import { StatusGlyph } from './StatusGlyph';

export interface AtlasTimelineViewProps {
  graph: AtlasGraph;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

interface TimelineStage {
  id: string;
  phase: string;
  subtitle: string;
  nodes: AtlasNode[];
}

/**
 * Structured 2D Timeline & Dependency Sequence derived purely from the AtlasGraph.
 * Organizes requirements into Intake & Design -> Build & Features -> Responsibilities & Constraints
 * -> Target Dates & Milestones -> Risks & Open Questions, showing dependency links cleanly.
 */
export function AtlasTimelineView({ graph, selectedId, onSelect }: AtlasTimelineViewProps) {
  const byId = useMemo(() => {
    const map = new Map<string, AtlasNode>();
    map.set(graph.hub.id, graph.hub);
    for (const c of graph.categories) map.set(c.id, c);
    for (const n of graph.nodes) map.set(n.id, n);
    return map;
  }, [graph]);

  const dependenciesOf = useMemo(() => {
    const map = new Map<string, AtlasNode[]>();
    for (const e of graph.edges) {
      if (e.kind !== 'depends_on') continue;
      const target = byId.get(e.to);
      if (!target) continue;
      const list = map.get(e.from) ?? [];
      list.push(target);
      map.set(e.from, list);
    }
    return map;
  }, [graph.edges, byId]);

  const stages = useMemo<TimelineStage[]>(() => {
    const reqs = graph.nodes.filter((n) => n.kind === 'requirement');
    const questions = graph.nodes.filter((n) => n.kind === 'question');
    const decisions = graph.nodes.filter((n) => n.kind === 'decision');
    const scopeChanges = graph.nodes.filter((n) => n.kind === 'scopeChange');

    const rawStages: TimelineStage[] = [
      {
        id: 'stage-design',
        phase: '01 · Discovery & Design',
        subtitle: 'Visual direction, assets, and foundational inputs',
        nodes: reqs.filter((n) => n.category === 'DESIGN' || n.category === 'RESPONSIBILITY'),
      },
      {
        id: 'stage-build',
        phase: '02 · Core Deliverables & Features',
        subtitle: 'Primary outputs and functional scope',
        nodes: reqs.filter((n) => n.category === 'DELIVERABLE' || n.category === 'FEATURE'),
      },
      {
        id: 'stage-guardrails',
        phase: '03 · Constraints, Risks & Boundaries',
        subtitle: 'Budget ceilings, revision caps, and flagged conflicts',
        nodes: reqs.filter((n) => n.category === 'CONSTRAINT' || n.category === 'RISK'),
      },
      {
        id: 'stage-milestones',
        phase: '04 · Milestones & Launch Dates',
        subtitle: 'Target dates and schedule dependencies',
        nodes: reqs.filter((n) => n.category === 'DATE'),
      },
      {
        id: 'stage-open',
        phase: '05 · Open Decisions & Scope Changes',
        subtitle: 'Unsettled questions or mid-project requests awaiting sign-off',
        nodes: [...scopeChanges, ...questions, ...decisions],
      },
    ];

    return rawStages.filter((s) => s.nodes.length > 0);
  }, [graph.nodes]);

  const dateNodes = useMemo(
    () => graph.nodes.filter((n) => n.kind === 'requirement' && n.category === 'DATE'),
    [graph.nodes]
  );

  return (
    <div
      className="h-full overflow-y-auto bg-[var(--atlas-bg)] p-4 text-[var(--atlas-card)] sm:p-5"
      aria-label="Scope Timeline View"
    >
      {/* Milestone Summary Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--ink-border)] bg-[#1F272A] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Calendar className="h-4 w-4 text-[#2BC0AE]" aria-hidden="true" />
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--on-ink-muted)]">
              Project Milestone Track
            </p>
            <p className="text-sm font-semibold text-[var(--atlas-card)]">{graph.hub.label}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          {dateNodes.length === 0 ? (
            <span className="rounded-full border border-[var(--ink-border)] px-2.5 py-0.5 text-[var(--on-ink-muted)]">
              No launch date extracted
            </span>
          ) : (
            dateNodes.map((dn) => (
              <button
                key={dn.id}
                type="button"
                onClick={() => onSelect(dn.id)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ink-border)] bg-[#181E20] px-2.5 py-1 text-[var(--atlas-card)] hover:border-[var(--brand-highlight)]"
              >
                {dn.status ? <StatusGlyph status={dn.status} size={9} /> : <Clock className="h-3 w-3" />}
                <span>{dn.detail ?? dn.label}</span>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Architectural Horizontal-Ready Vertical Stage Rail */}
      <ol className="relative space-y-5 border-s border-[var(--ink-border)] ps-5">
        {stages.map((stage) => (
          <li key={stage.id} className="relative">
            <span
              aria-hidden="true"
              className="absolute -start-[26px] top-1 flex h-3 w-3 items-center justify-center rounded-full border-2 border-[var(--brand-highlight)] bg-[var(--atlas-bg)]"
            />
            <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#9BB9E4]">
                  {stage.phase}
                </h3>
                <p className="text-xs text-[var(--on-ink-muted)]">{stage.subtitle}</p>
              </div>
              <span className="font-mono text-[11px] text-[var(--on-ink-muted)]">
                {stage.nodes.length} item{stage.nodes.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {stage.nodes.map((node) => {
                const status = node.status ? ATLAS_STATUS[node.status] : null;
                const deps = dependenciesOf.get(node.id) ?? [];
                const isSelected = selectedId === node.id;

                return (
                  <button
                    key={node.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelect(node.id)}
                    className={`flex flex-col rounded-[10px] border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-[var(--brand-highlight)] bg-[#243033] ring-1 ring-[var(--brand-highlight)]'
                        : 'border-[var(--ink-border)] bg-[#1F272A]/90 hover:border-[#495754]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--on-ink-muted)]">
                        {node.status ? <StatusGlyph status={node.status} size={9} /> : null}
                        {status ? status.label : node.kind}
                      </span>
                      {node.openQuestionCount ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#C58B3B]/20 px-2 py-0.5 font-mono text-[10px] text-[#EBC98F]">
                          <HelpCircle className="h-2.5 w-2.5" aria-hidden="true" />
                          {node.openQuestionCount} open
                        </span>
                      ) : node.status === 'CONFIRMED' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#26845D]" aria-hidden="true" />
                      ) : node.status === 'CONFLICT' ? (
                        <ShieldAlert className="h-3.5 w-3.5 text-[#B84B48]" aria-hidden="true" />
                      ) : null}
                    </div>

                    <p className="mt-1.5 text-[13px] font-semibold leading-snug text-[var(--atlas-card)]">
                      {node.label}
                    </p>
                    {node.detail ? (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--on-ink-muted)]">
                        {node.detail}
                      </p>
                    ) : null}

                    {deps.length > 0 ? (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--ink-border)] pt-2 font-mono text-[10px] text-[var(--on-ink-muted)]">
                        <GitBranch className="h-3 w-3 shrink-0 text-[var(--brand-highlight)]" aria-hidden="true" />
                        <span>Depends on</span>
                        {deps.slice(0, 2).map((d) => (
                          <span
                            key={d.id}
                            className="inline-flex items-center gap-1 rounded bg-[#181E20] px-1.5 py-0.5 text-[var(--atlas-card)]"
                          >
                            <ArrowRight className="h-2.5 w-2.5 opacity-60" aria-hidden="true" />
                            {d.label}
                          </span>
                        ))}
                        {deps.length > 2 ? <span>+{deps.length - 2}</span> : null}
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
