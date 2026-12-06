'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderGeometry, MathUtils, type Group, type Material } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { StoryTimelineState } from './storyTimeline';

export interface TimelineStructure3DProps {
  stateRef: React.MutableRefObject<StoryTimelineState>;
  brassMat: Material;
  marbleMat: Material;
}

const MILESTONE_OFFSETS = [-2.4, -0.8, 0.8, 2.4] as const;

/**
 * Architectural milestone structure along the Timeline terrace edge:
 * four stepped milestone markers connected by a precision brushed-brass rail.
 */
export function TimelineStructure3D({
  stateRef,
  brassMat,
  marbleMat,
}: TimelineStructure3DProps) {
  const groupRef = useRef<Group>(null);

  const geos = useMemo(() => {
    const rail = new RoundedBoxGeometry(5.2, 0.06, 0.08, 2, 0.015);
    const pillar = new CylinderGeometry(0.09, 0.12, 0.52, 16);
    const cap = new CylinderGeometry(0.14, 0.14, 0.06, 16);
    return { rail, pillar, cap };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos]);

  useFrame(() => {
    const s = stateRef.current;
    const g = groupRef.current;
    if (!g) return;
    const reveal = Math.max(s.verifyT * 0.45, s.protectT);
    g.visible = reveal > 0.08;
    g.position.y = MathUtils.lerp(-2.3, -1.68, Math.min(1, reveal * 1.15));
  });

  return (
    <group ref={groupRef} name="TimelineStructure3D" position={[5.6, -2.3, 5.2]} visible={false}>
      <mesh geometry={geos.rail} material={brassMat} position={[0, 0.24, 0]} castShadow />
      {MILESTONE_OFFSETS.map((x, idx) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh geometry={geos.pillar} material={marbleMat} castShadow />
          <mesh
            geometry={geos.cap}
            material={brassMat}
            position={[0, 0.28 + idx * 0.03, 0]}
          />
        </group>
      ))}
    </group>
  );
}
