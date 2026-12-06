'use client';

import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Mesh, MeshBasicMaterial } from 'three';
import { ATLAS_STATUS } from '@/lib/atlas/status';
import type { AtlasStatus, Vec3 } from '@/lib/atlas/types';

export interface StatusIndicator3DProps {
  status: AtlasStatus;
  position: Vec3;
  reducedMotion?: boolean;
}

const BAR: [number, number] = [0.34, 0.07];
const PULSE_SECONDS = 0.85;

/** WebGL marker under a card with a subtle status-change pulse. Shape mirrors StatusGlyph. */
export function StatusIndicator3D({ status, position, reducedMotion = false }: StatusIndicator3DProps) {
  const { marker, hex } = ATLAS_STATUS[status];
  const prevStatus = useRef<AtlasStatus>(status);
  const pulse = useRef<number>(1);
  const ringMesh = useRef<Mesh>(null);
  const ringMat = useRef<MeshBasicMaterial>(null);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    if (prevStatus.current !== status) {
      prevStatus.current = status;
      if (!reducedMotion) {
        pulse.current = 0;
        invalidate();
      }
    }
  }, [status, reducedMotion, invalidate]);

  useFrame((_, delta) => {
    if (pulse.current >= 1) return;
    pulse.current = Math.min(1, pulse.current + delta / PULSE_SECONDS);
    const t = pulse.current;
    const easeOut = 1 - (1 - t) * (1 - t);
    if (ringMesh.current) {
      const s = 1 + easeOut * 2.4;
      ringMesh.current.scale.set(s, s, 1);
      ringMesh.current.visible = t < 1;
    }
    if (ringMat.current) {
      ringMat.current.opacity = (1 - t) * 0.7;
    }
    invalidate();
  });

  const material = (
    <meshStandardMaterial
      color={hex}
      emissive={hex}
      emissiveIntensity={0.45}
      roughness={0.25}
      metalness={0.35}
      toneMapped={false}
    />
  );
  const at: [number, number, number] = [position[0], position[1], position[2]];

  return (
    <group position={at}>
      <mesh ref={ringMesh} visible={false} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.2, 0.28, 32]} />
        <meshBasicMaterial ref={ringMat} color={hex} transparent opacity={0} toneMapped={false} />
      </mesh>
      {marker === 'disc' ? <mesh><sphereGeometry args={[0.19, 20, 20]} />{material}</mesh> : null}
      {marker === 'ring' ? <mesh rotation={[Math.PI / 3, 0, 0]}><torusGeometry args={[0.18, 0.05, 12, 28]} />{material}</mesh> : null}
      {marker === 'triangle' ? <mesh><coneGeometry args={[0.21, 0.34, 4]} />{material}</mesh> : null}
      {marker === 'square' ? <mesh rotation={[0.35, 0.5, 0]}><boxGeometry args={[0.28, 0.28, 0.28]} />{material}</mesh> : null}
      {marker === 'diamond' ? <mesh><octahedronGeometry args={[0.23, 0]} />{material}</mesh> : null}
      {marker === 'dash' ? <mesh><boxGeometry args={[BAR[0], BAR[1], 0.12]} />{material}</mesh> : null}
      {marker === 'cross' ? (
        <>
          <mesh rotation={[0, 0, Math.PI / 4]}><boxGeometry args={[BAR[0], BAR[1], 0.12]} />{material}</mesh>
          <mesh rotation={[0, 0, -Math.PI / 4]}><boxGeometry args={[BAR[0], BAR[1], 0.12]} />{material}</mesh>
        </>
      ) : null}
    </group>
  );
}
