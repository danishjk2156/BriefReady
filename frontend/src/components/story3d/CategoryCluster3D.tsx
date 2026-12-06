'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Color,
  CylinderGeometry,
  MathUtils,
  SphereGeometry,
  type Group,
  type Material,
  type MeshStandardMaterial,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { StoryClusterSpec, StoryTimelineState } from './storyTimeline';

export interface CategoryCluster3DProps {
  spec: StoryClusterSpec;
  stateRef: React.MutableRefObject<StoryTimelineState>;
  resolved: boolean;
  selected: boolean;
  hovered: boolean;
  marbleMat: Material;
  marbleActiveMat: Material;
  brassMat: Material;
  onHover: (id: string | null) => void;
  onSelect: (spec: StoryClusterSpec) => void;
}

function statusHex(status: StoryClusterSpec['status'], resolved: boolean): string {
  if (resolved || status === 'CONFIRMED') return '#2E7D64';
  if (status === 'UNCLEAR') return '#D2AD70';
  return '#7C7E77';
}

/**
 * Modular architectural cluster platform that transitions smoothly from its Scene 01
 * capture origin to its deterministic hexagonal terrace position in Scenes 02–05.
 */
export function CategoryCluster3D({
  spec,
  stateRef,
  resolved,
  selected,
  hovered,
  marbleMat,
  marbleActiveMat,
  brassMat,
  onHover,
  onSelect,
}: CategoryCluster3DProps) {
  const groupRef = useRef<Group>(null);
  const capMatRef = useRef<MeshStandardMaterial>(null);
  const pulseRef = useRef(0);
  const prevResolvedRef = useRef(resolved);
  const targetColor = useMemo(() => new Color(), []);

  useEffect(() => {
    if (resolved !== prevResolvedRef.current) {
      prevResolvedRef.current = resolved;
      if (resolved) pulseRef.current = 1;
    }
  }, [resolved]);

  const geos = useMemo(() => {
    const baseBlock = new RoundedBoxGeometry(2.1, 1.05, 1.65, 3, 0.055);
    const capTrim = new RoundedBoxGeometry(2.02, 0.1, 1.56, 2, 0.02);
    const pinStem = new CylinderGeometry(0.018, 0.018, 0.45, 8);
    const pinHead = new SphereGeometry(0.085, 16, 16);
    return { baseBlock, capTrim, pinStem, pinHead };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos]);

  useFrame((_, delta) => {
    const s = stateRef.current;
    const g = groupRef.current;
    if (!g) return;

    // Scene 01 emergence scale + Scene 02 deterministic organization
    const emerge = MathUtils.clamp(0.18 + s.captureEmerge * 0.82, 0.18, 1);
    const org = s.organizeT;

    const lift = selected || hovered ? 0.24 : 0;
    const pulseBoost = pulseRef.current > 0 ? Math.sin(pulseRef.current * Math.PI) * 0.28 : 0;
    if (pulseRef.current > 0) {
      pulseRef.current = Math.max(0, pulseRef.current - delta * 1.4);
    }

    const startX = spec.capturePos[0] * s.captureEmerge;
    const startY = MathUtils.lerp(1.6, spec.capturePos[1], s.captureEmerge);
    const startZ = MathUtils.lerp(0.5, spec.capturePos[2], s.captureEmerge);

    g.position.set(
      MathUtils.lerp(startX, spec.orderedPos[0], org),
      MathUtils.lerp(startY, spec.orderedPos[1], org) + lift + pulseBoost,
      MathUtils.lerp(startZ, spec.orderedPos[2], org)
    );
    g.rotation.set(
      MathUtils.lerp(spec.captureRot[0], 0, org),
      MathUtils.lerp(spec.captureRot[1], 0, org),
      MathUtils.lerp(spec.captureRot[2], 0, org)
    );
    g.scale.setScalar(emerge);

    if (capMatRef.current) {
      targetColor.set(statusHex(spec.status, resolved));
      capMatRef.current.color.lerp(targetColor, 0.22);
      capMatRef.current.emissive.copy(capMatRef.current.color);
      capMatRef.current.emissiveIntensity =
        pulseRef.current > 0 ? 0.65 : selected || hovered ? 0.35 : 0.12 + s.verifyT * 0.08;
    }
  });

  const active = selected || hovered;

  return (
    <group
      ref={groupRef}
      name={`CategoryCluster3D:${spec.id}`}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(spec.id);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        onHover(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(spec);
      }}
    >
      <mesh
        geometry={geos.baseBlock}
        material={active ? marbleActiveMat : marbleMat}
        castShadow
        receiveShadow
      />
      <mesh geometry={geos.capTrim} position={[0, 0.56, 0]} castShadow>
        <meshStandardMaterial
          ref={capMatRef}
          color={statusHex(spec.status, resolved)}
          emissive={statusHex(spec.status, resolved)}
          emissiveIntensity={0.14}
          metalness={0.35}
          roughness={0.36}
        />
      </mesh>
      <mesh geometry={geos.pinStem} material={brassMat} position={[0, 0.78, 0]} />
      <mesh geometry={geos.pinHead} material={brassMat} position={[0, 1.0, 0]} />
    </group>
  );
}
