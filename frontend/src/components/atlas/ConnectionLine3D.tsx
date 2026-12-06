'use client';

import React, { useMemo, useRef } from 'react';
import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { QuadraticBezierCurve3, Vector3 } from 'three';
import type { AtlasEdgeKind, Vec3 } from '@/lib/atlas/types';

export interface ConnectionLine3DProps {
  from: Vec3;
  to: Vec3;
  kind: AtlasEdgeKind;
  highlighted: boolean;
  dimmed: boolean;
  /** 0 to 1 progress of the one-time intro, shared by every line. */
  intro: React.MutableRefObject<number>;
}

const INTRO_START = 0.4;
const ease = (t: number) => t * t * (3 - 2 * t);

function edgeColor(kind: AtlasEdgeKind, highlighted: boolean): string {
  if (highlighted) {
    if (kind === 'depends_on') return '#2BC0AE';
    if (kind === 'raises_question') return '#E5B466';
    return '#F1EEE8';
  }
  switch (kind) {
    case 'depends_on':
      return '#2C8A7E';
    case 'raises_question':
      return '#B7843D';
    case 'evidenced_by':
      return '#68807A';
    case 'concerns':
      return '#A5635D';
    default:
      return '#73827E';
  }
}

export function ConnectionLine3D({ from, to, kind, highlighted, dimmed, intro }: ConnectionLine3DProps) {
  const baseTarget = kind === 'depends_on' ? 0.62 : 0.48;
  const target = highlighted ? 0.96 : dimmed ? 0.1 : baseTarget;
  const line = useRef<{ material: { opacity: number } } | null>(null);

  const points = useMemo<[number, number, number][]>(() => {
    const start = new Vector3(from[0], from[1], from[2]);
    const end = new Vector3(to[0], to[1], to[2]);
    const dist = start.distanceTo(end);

    // Subtle architectural bezier curve for cross-column dependencies & hub links
    if (kind === 'depends_on' || (kind === 'contains' && Math.abs(from[0] - to[0]) > 0.5)) {
      const mid = start.clone().add(end).multiplyScalar(0.5);
      if (kind === 'depends_on') {
        mid.z += Math.min(2.8, 0.9 + dist * 0.12);
        mid.y += 0.55;
      } else {
        mid.y += 0.65;
        mid.z -= 0.35;
      }
      const curve = new QuadraticBezierCurve3(start, mid, end);
      return curve.getPoints(16).map((p) => [p.x, p.y, p.z] as [number, number, number]);
    }

    return [
      [from[0], from[1], from[2]],
      [to[0], to[1], to[2]],
    ];
  }, [from, to, kind]);

  useFrame(() => {
    if (intro.current >= 1 || !line.current) return;
    const t = Math.max(0, (intro.current - INTRO_START) / (1 - INTRO_START));
    line.current.material.opacity = target * ease(t);
  });

  return (
    <Line
      ref={line as never}
      points={points}
      color={edgeColor(kind, highlighted)}
      lineWidth={highlighted ? 2.2 : kind === 'depends_on' ? 1.4 : 1}
      dashed={kind === 'evidenced_by' || kind === 'concerns' || kind === 'depends_on'}
      dashSize={kind === 'depends_on' ? 0.45 : 0.3}
      gapSize={kind === 'depends_on' ? 0.22 : 0.2}
      transparent
      opacity={intro.current >= 1 ? target : 0}
    />
  );
}
