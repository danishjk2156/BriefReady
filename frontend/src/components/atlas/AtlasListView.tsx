'use client';

import React from 'react';
import { ATLAS_STATUS } from '@/lib/atlas/status';
import type { AtlasGraph, AtlasNode } from '@/lib/atlas/types';
import { StatusGlyph } from './StatusGlyph';

export interface AtlasListViewProps {
  graph: AtlasGraph;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function Item({ node, selected, onSelect }: { node: AtlasNode; selected: boolean; onSelect: (id: string) => void }) {
  const status = node.status ? ATLAS_STATUS[node.status] : null;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(node.id)}
      className={`flex min-h-[44px] w-full items-start gap-2 rounded-[8px] border px-3 py-2 text-left text-[13px] ${
        selected ? 'border-[var(--atlas-primary)] ring-2 ring-[var(--atlas-primary)]' : 'border-[var(--atlas-edge-strong)]'
      } bg-[var(--atlas-card)] text-[var(--atlas-card-ink)]`}
      style={{ borderStyle: status?.pattern === 'dashed' ? 'dashed' : 'solid' }}
    >
      {node.status ? <StatusGlyph status={node.status} size={12} /> : <span className="w-3" />}
      <span className="min-w-0">
        <span className="block font-mono text-[10px] text-[var(--atlas-card-muted)]">
          {node.kind === 'scopeChange' ? 'Scope change' : node.kind}
          {status ? ` · ${status.label}` : ''}
        </span>
        <span className={`block font-medium ${node.status === 'SUPERSEDED' ? 'line-through' : ''}`}>
          {node.kind === 'evidence' ? `“${node.label}”` : node.label}
        </span>
      </span>
    </button>
  );
}

/** Accessible grouped list of the same graph: the no-WebGL fallback and the "Show as list" view. */
export function AtlasListView({ graph, selectedId, onSelect }: AtlasListViewProps) {
  const childrenOf = (id: string) => graph.nodes.filter((n) => n.parentId === id);
  const categoryIds = new Set(graph.categories.map((c) => c.id));
  const loose = graph.nodes.filter((n) => !n.category && !categoryIds.has(n.parentId ?? ''));

  return (
    <div className="h-full overflow-y-auto p-3 text-[var(--atlas-card)]">
      <h3 className="text-sm font-semibold">{graph.hub.label}</h3>
      {graph.hub.detail ? <p className="mt-0.5 text-xs opacity-75">{graph.hub.detail}</p> : null}
      {graph.categories.map((cat) => (
        <section key={cat.id} aria-label={cat.label} className="mt-4">
          <h4 className="mb-1.5 text-xs font-semibold">
            {cat.label} <span className="font-normal opacity-70">{cat.detail}</span>
          </h4>
          <ul className="space-y-1.5">
            {childrenOf(cat.id).map((req) => (
              <li key={req.id}>
                <Item node={req} selected={req.id === selectedId} onSelect={onSelect} />
                <ul className="ml-4 mt-1 space-y-1">
                  {childrenOf(req.id).map((sub) => (
                    <li key={sub.id}>
                      <Item node={sub} selected={sub.id === selectedId} onSelect={onSelect} />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {loose.length > 0 ? (
        <section aria-label="Decisions and other items" className="mt-4">
          <h4 className="mb-1.5 text-xs font-semibold">Decisions and other items</h4>
          <ul className="space-y-1.5">
            {loose.map((node) => (
              <li key={node.id}>
                <Item node={node} selected={node.id === selectedId} onSelect={onSelect} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
