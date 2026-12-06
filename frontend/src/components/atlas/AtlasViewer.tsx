'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Layers, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { introState } from '@/lib/atlas/introState';
import { layoutAtlas } from '@/lib/atlas/layoutAtlas';
import { moveSelection } from '@/lib/atlas/navigation';
import { ATLAS_STATUS, ATLAS_STATUS_ORDER } from '@/lib/atlas/status';
import type { AtlasEdgeKind, AtlasGraph, AtlasNode, AtlasStatus } from '@/lib/atlas/types';
import { visibleGraph } from '@/lib/atlas/visibility';
import { hasWebGL } from '@/lib/atlas/webgl';
import { WebGLErrorBoundary } from '@/components/ui/WebGLErrorBoundary';
import { AtlasCardLayer } from './AtlasCardLayer';
import { AtlasControls, type AtlasDisplayMode } from './AtlasControls';
import { AtlasDetailPanel, type RelatedNodeLink } from './AtlasDetailPanel';
import { AtlasLegend } from './AtlasLegend';
import { AtlasListView } from './AtlasListView';
import { AtlasTimelineView } from './AtlasTimelineView';
import type { CameraCommand } from './CameraRig';
import { useCardProjection } from './useCardProjection';

export type AtlasVariant = 'hero' | 'section' | 'workspace';

export interface AtlasViewerProps {
  graph: AtlasGraph;
  variant: AtlasVariant;
  /** Shown over the scene, e.g. "Illustrative sample". */
  badge?: string;
  onSelectNode?: (node: AtlasNode | null) => void;
  onAnswer?: (questionId: string, answer: string) => void;
  /** Selects and focuses a node from outside, e.g. the clarification interview. A new nonce re-triggers it. */
  focusRequest?: { nodeId: string; nonce: number };
}

const HEIGHT: Record<AtlasVariant, string> = {
  hero: 'h-[400px] sm:h-[480px] lg:h-[550px]',
  section: 'h-[460px] sm:h-[560px] lg:h-[620px]',
  workspace: 'h-[420px] sm:h-[460px] lg:h-[480px]',
};

function Placeholder({ label }: { label: string }) {
  return (
    <div className="flex h-full items-center justify-center text-sm text-[var(--atlas-card)] opacity-80" role="status">
      {label}
    </div>
  );
}

const AtlasCanvas = dynamic(() => import('./AtlasCanvas').then((m) => m.AtlasCanvas), {
  ssr: false,
  loading: () => <Placeholder label="Loading Scope Atlas…" />,
});

export function AtlasViewer({ graph, variant, badge, onSelectNode, onAnswer, focusRequest }: AtlasViewerProps) {
  const reducedMotion = usePrefersReducedMotion();
  const container = useRef<HTMLDivElement>(null);
  const focusAfterMove = useRef(false);
  const latestNode = useRef<AtlasNode | null>(null);
  const { register, onProject, flush } = useCardProjection();
  const [playIntro] = useState(() => !introState.played);

  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [coarse, setCoarse] = useState(false);
  const [mode, setMode] = useState<AtlasDisplayMode>('3d');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() =>
    variant === 'hero' || variant === 'workspace'
      ? new Set(graph.categories.map((c) => c.id))
      : new Set()
  );
  const [showConnections, setShowConnections] = useState(true);
  const [showDetails, setShowDetails] = useState(false);
  const [command, setCommand] = useState<CameraCommand | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<AtlasStatus | 'ALL' | 'NEEDS_ATTENTION'>('ALL');
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [pulsedIds, setPulsedIds] = useState<ReadonlySet<string>>(new Set());
  const prevSigsRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    const nextMap = new Map<string, string>();
    const changed = new Set<string>();
    const combined = [graph.hub, ...graph.categories, ...graph.nodes];
    for (const node of combined) {
      const sig = `${node.status ?? ''}|${node.detail ?? ''}`;
      nextMap.set(node.id, sig);
      const prev = prevSigsRef.current.get(node.id);
      if (prev !== undefined && prev !== sig) {
        changed.add(node.id);
      }
    }
    prevSigsRef.current = nextMap;
    if (changed.size > 0) {
      setPulsedIds(changed);
      const timer = window.setTimeout(() => setPulsedIds(new Set()), 1250);
      return () => window.clearTimeout(timer);
    }
  }, [graph]);

  useEffect(() => {
    const ok = hasWebGL();
    setWebgl(ok);
    if (!ok) setMode('list');
    setCoarse(window.matchMedia('(pointer: coarse)').matches);
  }, []);

  const positions = useMemo(() => layoutAtlas(graph), [graph]);
  const expanded = useMemo(
    () => new Set(graph.categories.filter((c) => !collapsed.has(c.id)).map((c) => c.id)),
    [graph.categories, collapsed]
  );
  const visible = useMemo(
    () => visibleGraph(graph, { expanded, selectedId, showDetails }),
    [graph, expanded, selectedId, showDetails]
  );
  const allNodes = useMemo(() => [graph.hub, ...graph.categories, ...graph.nodes], [graph]);
  const nodeById = useMemo(() => new Map(allNodes.map((n) => [n.id, n])), [allNodes]);
  const selectedNode = selectedId ? nodeById.get(selectedId) ?? null : null;
  latestNode.current = selectedNode;

  // Neo4j Bloom-style perspective filter & live search over the visible graph
  const filteredVisible = useMemo<AtlasGraph>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (statusFilter === 'ALL' && !q) return visible;

    const matchNode = (n: AtlasNode) => {
      if (statusFilter === 'NEEDS_ATTENTION') {
        if (n.status !== 'UNCLEAR' && n.status !== 'MISSING' && n.status !== 'CONFLICT') return false;
      } else if (statusFilter !== 'ALL' && n.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return `${n.label} ${n.detail ?? ''} ${n.quote ?? ''}`.toLowerCase().includes(q);
    };

    const matchedNodes = visible.nodes.filter(matchNode);
    const keepIds = new Set<string>([visible.hub.id]);
    for (const n of matchedNodes) {
      keepIds.add(n.id);
      if (n.parentId) keepIds.add(n.parentId);
      if (n.category) keepIds.add(`cat:${n.category}`);
    }
    const keptCategories = visible.categories.filter((c) => keepIds.has(c.id));
    return {
      hub: visible.hub,
      categories: keptCategories,
      nodes: matchedNodes,
      edges: visible.edges.filter((e) => keepIds.has(e.from) && keepIds.has(e.to)),
    };
  }, [visible, searchQuery, statusFilter]);

  const relatedLinks = useMemo<RelatedNodeLink[]>(() => {
    if (!selectedId) return [];
    const out: RelatedNodeLink[] = [];
    const seen = new Set<string>();
    const labelFor = (kind: AtlasEdgeKind, outgoing: boolean): string => {
      if (kind === 'depends_on') return outgoing ? 'Depends on' : 'Required by';
      if (kind === 'evidenced_by') return outgoing ? 'Evidence' : 'Supports';
      if (kind === 'raises_question') return outgoing ? 'Open question' : 'Clarifies';
      if (kind === 'concerns') return outgoing ? 'Concerns' : 'Flagged by';
      return outgoing ? 'Contains' : 'Part of';
    };
    for (const e of graph.edges) {
      if (e.from === selectedId) {
        const target = nodeById.get(e.to);
        if (target && !seen.has(target.id)) {
          seen.add(target.id);
          out.push({ node: target, relationLabel: labelFor(e.kind, true), kind: e.kind });
        }
      } else if (e.to === selectedId) {
        const target = nodeById.get(e.from);
        if (target && !seen.has(target.id)) {
          seen.add(target.id);
          out.push({ node: target, relationLabel: labelFor(e.kind, false), kind: e.kind });
        }
      }
    }
    return out;
  }, [graph.edges, nodeById, selectedId]);

  const present = useMemo(
    () => new Set(allNodes.flatMap((n) => (n.status ? [n.status] : [])) as AtlasStatus[]),
    [allNodes]
  );
  const rovingId =
    selectedId && [visible.hub, ...visible.categories, ...visible.nodes].some((n) => n.id === selectedId)
      ? selectedId
      : visible.categories[0]?.id ?? visible.hub.id;

  useEffect(() => {
    onSelectNode?.(latestNode.current);
    // Fires on selection changes only; polling replaces node objects without changing the id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const issue = useCallback((type: 'reset' | 'fit' | 'focus', targetId?: string) => {
    setCommand((prev) => {
      const nonce = (prev?.nonce ?? 0) + 1;
      return type === 'focus' && targetId ? { type, nonce, targetId } : { type: type as 'reset' | 'fit', nonce };
    });
  }, []);

  const focusNode = useCallback(
    (id: string) => {
      setSelectedId(id);
      issue('focus', id);
    },
    [issue]
  );

  useEffect(() => {
    if (!focusRequest) return;
    const owner = allNodes.find((n) => n.id === focusRequest.nodeId)?.category;
    if (owner) {
      setCollapsed((prev) => {
        const next = new Set(prev);
        next.delete(`cat:${owner}`);
        return next;
      });
    }
    focusNode(focusRequest.nodeId);
    // The nonce is the trigger; node lookups use whatever graph is current.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest?.nonce]);

  const toggleCategory = useCallback(
    (catId: string) => {
      setCollapsed((prev) => {
        const next = new Set(prev);
        if (next.has(catId)) next.delete(catId);
        else next.add(catId);
        return next;
      });
      const owner = allNodes.find((n) => n.id === selectedId);
      if (owner?.category && `cat:${owner.category}` === catId && !collapsed.has(catId)) setSelectedId(catId);
    },
    [allNodes, collapsed, selectedId]
  );

  const isolate = () => {
    const cat = selectedNode?.category ? `cat:${selectedNode.category}` : null;
    if (!cat) return;
    setCollapsed(new Set(graph.categories.map((c) => c.id).filter((id) => id !== cat)));
    issue('fit');
  };

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedId(null);
        return;
      }
      const card = (e.target as HTMLElement).closest<HTMLElement>('[data-atlas-node]');
      if (!card || !e.key.startsWith('Arrow')) return;
      const next = moveSelection(visible, card.dataset.atlasNode ?? null, e.key);
      if (next) {
        e.preventDefault();
        focusAfterMove.current = true;
        setSelectedId(next);
      }
    };
    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, [visible]);

  useEffect(() => {
    if (!focusAfterMove.current || !selectedId) return;
    focusAfterMove.current = false;
    const selector = `[data-atlas-node="${CSS.escape(selectedId)}"] button`;
    container.current?.querySelector<HTMLElement>(selector)?.focus();
  }, [selectedId, visible]);

  const onDark = variant === 'hero';
  const interactiveControls = variant === 'workspace' || !coarse;
  const showPanel = variant !== 'hero';
  const canvasMode = mode === '3d' && webgl === true;

  return (
    <section aria-label="Scope Atlas" className="space-y-3">
      {variant !== 'hero' ? (
        <div className="space-y-2">
          <AtlasControls
            mode={mode}
            webgl={webgl === true}
            onDark={onDark}
            canFocus={selectedId !== null}
            showConnections={showConnections}
            onFit={() => issue('fit')}
            onFocus={() => selectedId && issue('focus', selectedId)}
            onExpandAll={() => {
              setCollapsed(new Set());
              issue('fit');
            }}
            onCollapseAll={() => {
              setCollapsed(new Set(graph.categories.map((c) => c.id)));
              issue('fit');
            }}
            onToggleConnections={() => setShowConnections((v) => !v)}
            onModeChange={setMode}
          />

          {/* Compact Filter Bar: All, Confirmed, Needs Attention, More Filters */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-1.5">
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Primary filters">
              {(
                [
                  {
                    id: 'ALL',
                    label: `All (${graph.nodes.filter((n) => n.kind === 'requirement').length})`,
                  },
                  { id: 'CONFIRMED', label: 'Confirmed' },
                  { id: 'NEEDS_ATTENTION', label: 'Needs Attention' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={statusFilter === chip.id}
                  onClick={() => setStatusFilter(chip.id)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors duration-200 ${
                    statusFilter === chip.id
                      ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--on-brand)]'
                      : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-expanded={showMoreFilters}
              onClick={() => setShowMoreFilters((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors duration-200 ${
                showMoreFilters || searchQuery || showDetails
                  ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                  : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
              Filters
            </button>
          </div>

          {showMoreFilters ? (
            <div className="flex flex-wrap items-center gap-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
              <label className="relative flex min-w-[200px] flex-1 items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && filteredVisible.nodes.length > 0) {
                      e.preventDefault();
                      focusNode(filteredVisible.nodes[0].id);
                    }
                  }}
                  placeholder="Search requirements, quotes, or questions…"
                  aria-label="Search Scope Atlas nodes"
                  className="h-8 w-full rounded-[7px] border border-[var(--border)] bg-[var(--bg-surface)] pl-8 pr-7 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand)] focus:outline-none"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </label>

              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Specific status filters">
                {ATLAS_STATUS_ORDER.filter((st) => present.has(st)).map((st) => (
                  <button
                    key={st}
                    type="button"
                    aria-pressed={statusFilter === st}
                    onClick={() => setStatusFilter((prev) => (prev === st ? 'ALL' : st))}
                    className={`rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold transition-colors ${
                      statusFilter === st
                        ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                        : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {ATLAS_STATUS[st].label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={showDetails}
                  onClick={() => setShowDetails((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-[7px] border px-2.5 text-xs font-medium transition-colors ${
                    showDetails
                      ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                      : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  Evidence &amp; questions
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ALL');
                    setShowDetails(false);
                    issue('reset');
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className={`grid grid-cols-[minmax(0,1fr)] gap-3 ${variant === 'section' ? 'lg:grid-cols-[minmax(0,1fr)_300px]' : ''}`}>
        <div
          ref={container}
          className={`relative isolate overflow-hidden rounded-[12px] border border-[var(--ink-border,#2C3639)] bg-[var(--atlas-bg)] ${HEIGHT[variant]}`}
        >
          {badge ? (
            <span className="pointer-events-none absolute left-3 top-3 z-[60] rounded-full border border-[#2F3A3D] bg-[#14191B]/95 px-3 py-1 text-[11px] font-medium tracking-[0.01em] text-[#E6EAE8]">
              {badge}
            </span>
          ) : null}
          {canvasMode ? (
            <span className="pointer-events-none absolute bottom-3 right-3 z-[60] hidden rounded-full border border-[#2F3A3D] bg-[#14191B]/90 px-3 py-1 text-[11px] font-medium text-[#A3AEAB] sm:inline-flex">
              Drag to orbit 3D · Click card to inspect
            </span>
          ) : null}
          {webgl === null ? <Placeholder label="Preparing Scope Atlas…" /> : null}
          {webgl !== null && (mode === 'list' || (mode === '3d' && !webgl)) ? (
            <AtlasListView graph={filteredVisible} selectedId={selectedId} onSelect={setSelectedId} />
          ) : null}
          {webgl !== null && mode === 'timeline' ? (
            <AtlasTimelineView graph={filteredVisible} selectedId={selectedId} onSelect={setSelectedId} />
          ) : null}
          {canvasMode ? (
            <WebGLErrorBoundary
              fallback={<AtlasListView graph={filteredVisible} selectedId={selectedId} onSelect={setSelectedId} />}
            >
              <AtlasCanvas
                graph={filteredVisible}
                positions={positions}
                selectedId={selectedId}
                pulsedIds={pulsedIds}
                showConnections={showConnections}
                command={command}
                reducedMotion={reducedMotion}
                parallax={variant === 'hero'}
                playIntro={playIntro && !reducedMotion}
                controlsEnabled={interactiveControls}
                zoomEnabled={variant === 'workspace'}
                onClear={() => setSelectedId(null)}
                onProject={onProject}
              />
              <AtlasCardLayer
                graph={filteredVisible}
                selectedId={selectedId}
                rovingId={rovingId}
                expanded={expanded}
                compact={variant === 'hero' || variant === 'workspace'}
                playIntro={playIntro && !reducedMotion}
                register={register}
                flush={flush}
                onSelect={setSelectedId}
                onFocusNode={focusNode}
                onToggleCategory={toggleCategory}
              />
            </WebGLErrorBoundary>
          ) : null}
        </div>
        {showPanel ? (
          <AtlasDetailPanel
            node={selectedNode}
            related={relatedLinks}
            canIsolate={Boolean(selectedNode?.category)}
            onIsolate={isolate}
            onClear={() => setSelectedId(null)}
            onJumpToNode={(id) => {
              const target = nodeById.get(id);
              if (target?.category) {
                setCollapsed((prev) => {
                  const next = new Set(prev);
                  next.delete(`cat:${target.category}`);
                  return next;
                });
              }
              focusNode(id);
            }}
            onAnswer={onAnswer}
          />
        ) : null}
      </div>
      <div className={onDark ? 'text-[var(--on-ink-muted)]' : 'text-[var(--text-secondary)]'}>
        <AtlasLegend present={present} />
      </div>
    </section>
  );
}
