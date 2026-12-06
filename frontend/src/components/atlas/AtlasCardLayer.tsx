'use client';

import React, { useLayoutEffect } from 'react';
import type { AtlasGraph, AtlasNode } from '@/lib/atlas/types';
import { CategoryCluster3D } from './CategoryCluster3D';
import { ClarificationCard3D } from './ClarificationCard3D';
import { DecisionCard3D } from './DecisionCard3D';
import { EvidenceCard3D } from './EvidenceCard3D';
import type { NodeCardProps } from './NodeCard3D';
import { ProjectHub3D } from './ProjectHub3D';
import { RequirementCard3D } from './RequirementCard3D';
import { ScopeChangeCard3D } from './ScopeChangeCard3D';
import { TimelineCard3D } from './TimelineCard3D';

export interface AtlasCardLayerProps {
  graph: AtlasGraph;
  selectedId: string | null;
  rovingId: string;
  expanded: ReadonlySet<string>;
  compact: boolean;
  playIntro: boolean;
  register: NodeCardProps['register'];
  /** Re-applies the last projection to cards that just mounted. */
  flush: () => void;
  onSelect: (id: string) => void;
  onFocusNode: (id: string) => void;
  onToggleCategory: (id: string) => void;
}

function introDelay(node: AtlasNode, index: number, play: boolean): number | null {
  if (!play) return null;
  if (node.kind === 'hub') return 0;
  if (node.kind === 'category') return 220;
  return node.kind === 'requirement' ? 420 + index * 40 : 700;
}

/** HTML cards drawn over the WebGL scene; positions are driven by the scene's camera. */
export function AtlasCardLayer(props: AtlasCardLayerProps) {
  const { graph, selectedId, expanded } = props;

  useLayoutEffect(() => {
    props.flush();
  });

  const related = (() => {
    if (!selectedId) return null;
    const ids = new Set([selectedId]);
    for (const e of graph.edges) {
      if (e.from === selectedId) ids.add(e.to);
      if (e.to === selectedId) ids.add(e.from);
    }
    return ids;
  })();

  const cards = [graph.hub, ...graph.categories, ...graph.nodes];
  const selectedNode = selectedId ? cards.find((n) => n.id === selectedId) ?? null : null;
  const activeParentCategoryId =
    selectedNode?.kind !== 'category' && selectedNode?.category ? `cat:${selectedNode.category}` : null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {cards.map((node, index) => {
        const common: NodeCardProps = {
          node,
          selected: node.id === selectedId,
          highlighted: node.kind === 'category' && node.id === activeParentCategoryId,
          dimmed: related !== null && !related.has(node.id) && node.id !== activeParentCategoryId,
          roving: node.id === props.rovingId,
          compact: props.compact,
          introDelay: introDelay(node, index, props.playIntro),
          register: props.register,
          onSelect: props.onSelect,
          onFocusNode: props.onFocusNode,
        };
        switch (node.kind) {
          case 'hub':
            return <ProjectHub3D key={node.id} {...common} />;
          case 'category':
            return (
              <CategoryCluster3D key={node.id} {...common} expanded={expanded.has(node.id)} onToggle={props.onToggleCategory} />
            );
          case 'requirement':
            return node.category === 'DATE' ? (
              <TimelineCard3D key={node.id} {...common} />
            ) : (
              <RequirementCard3D key={node.id} {...common} />
            );
          case 'evidence':
            return <EvidenceCard3D key={node.id} {...common} />;
          case 'question':
            return <ClarificationCard3D key={node.id} {...common} />;
          case 'decision':
            return <DecisionCard3D key={node.id} {...common} />;
          case 'scopeChange':
            return <ScopeChangeCard3D key={node.id} {...common} />;
        }
      })}
    </div>
  );
}
