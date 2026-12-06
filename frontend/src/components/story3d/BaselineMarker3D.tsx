'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, CylinderGeometry, MathUtils, type Group, type Material } from 'three';
import type { StoryTimelineState } from './storyTimeline';

export interface BaselineMarker3DProps {
  stateRef: React.MutableRefObject<StoryTimelineState>;
  brassMat: Material;
  copperMat: Material;
}

const CORNERS: [number, number][] = [
  [-9.15, -9.15],
  [9.15, -9.15],
  [9.15, 9.15],
  [-9.15, 9.15],
];

/**
 * Approved-baseline perimeter marker: brushed-brass architectural boundary rail
 * and four corner stanchions that lock into place during Scene 05 (PROTECT).
 */
export function BaselineMarker3D({ stateRef, brassMat, copperMat }: BaselineMarker3DProps) {
  const groupRef = useRef<Group>(null);

  const geos = useMemo(() => {
    const railX = new BoxGeometry(18.4, 0.065, 0.065);
    const railZ = new BoxGeometry(0.065, 0.065, 18.4);
    const post = new CylinderGeometry(0.08, 0.1, 0.72, 16);
    const sealCap = new CylinderGeometry(0.13, 0.13, 0.08, 16);
    return { railX, railZ, post, sealCap };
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
    g.visible = s.protectT > 0.06;
    g.position.y = MathUtils.lerp(-2.95, -1.85, s.protectT);
  });

  return (
    <group ref={groupRef} name="BaselineMarker3D" position={[0, -2.95, 0]} visible={false}>
      <mesh geometry={geos.railX} material={brassMat} position={[0, 0.25, 9.15]} castShadow />
      <mesh geometry={geos.railX} material={brassMat} position={[0, 0.25, -9.15]} castShadow />
      <mesh geometry={geos.railZ} material={brassMat} position={[9.15, 0.25, 0]} castShadow />
      <mesh geometry={geos.railZ} material={brassMat} position={[-9.15, 0.25, 0]} castShadow />
      {CORNERS.map(([x, z]) => (
        <group key={`${x}:${z}`} position={[x, 0, z]}>
          <mesh geometry={geos.post} material={brassMat} castShadow />
          <mesh geometry={geos.sealCap} material={copperMat} position={[0, 0.36, 0]} />
        </group>
      ))}
    </group>
  );
}
