'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BoxGeometry,
  CylinderGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RingGeometry,
  type Group,
  type Mesh,
} from 'three';
import { ATLAS_STATUS } from '@/lib/atlas/status';
import type { AtlasGraph, AtlasNode, AtlasPositions, Vec3 } from '@/lib/atlas/types';

export interface AtlasArchitecture3DProps {
  graph: AtlasGraph;
  positions: AtlasPositions;
  selectedId: string | null;
  reducedMotion: boolean;
  ambientSpin: boolean;
}

/**
 * Volumetric 3D architectural stage beneath and behind the projected HTML cards:
 * - Perspective blueprint floor plane + concentric calibration rings
 * - Sculpted 3D Central Project Hub monument with restrained precision rings
 * - 3D Category pedestals anchored by vertical structural columns to the floor
 * - Reusable geometries & materials across all category pedestals and requirement tiles
 */
export function AtlasArchitecture3D({
  graph,
  positions,
  selectedId,
  reducedMotion,
  ambientSpin,
}: AtlasArchitecture3DProps) {
  const hubRingA = useRef<Mesh>(null);
  const hubRingB = useRef<Mesh>(null);
  const hubCore = useRef<Group>(null);
  const invalidate = useThree((s) => s.invalidate);

  const floorY = useMemo(() => {
    const ys = Object.values(positions).map((p) => p[1]);
    return (ys.length ? Math.min(...ys) : -6) - 3.6;
  }, [positions]);

  const hubPos: Vec3 = positions[graph.hub.id] ?? [0, 6.2, 2.6];

  const activeParentCategoryId = useMemo(() => {
    if (!selectedId) return null;
    const node = graph.nodes.find((n) => n.id === selectedId);
    return node?.category ? `cat:${node.category}` : null;
  }, [graph.nodes, selectedId]);

  // Shared reusable geometries & materials (disposed cleanly on unmount)
  const shared = useMemo(() => {
    const catPlatformGeo = new BoxGeometry(4.1, 0.36, 1.4);
    const catTrimGeo = new BoxGeometry(4.06, 0.055, 0.06);
    const catFootGeo = new RingGeometry(0.24, 0.4, 24);
    const pillarUnitGeo = new CylinderGeometry(0.032, 0.032, 1, 8);
    const reqTileGeo = new BoxGeometry(3.35, 0.24, 0.92);
    const reqRailGeo = new BoxGeometry(3.25, 0.05, 0.05);

    const catMatDefault = new MeshStandardMaterial({ color: '#263236', metalness: 0.4, roughness: 0.45 });
    const catMatActive = new MeshStandardMaterial({ color: '#30444A', metalness: 0.45, roughness: 0.35 });
    const trimTeal = new MeshStandardMaterial({
      color: '#14A392',
      emissive: '#14A392',
      emissiveIntensity: 0.25,
      roughness: 0.35,
    });
    const trimIndigo = new MeshStandardMaterial({
      color: '#6D94CC',
      emissive: '#6D94CC',
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    const pillarMat = new MeshBasicMaterial({ color: '#2F3E42', transparent: true, opacity: 0.45 });
    const footMat = new MeshBasicMaterial({ color: '#14A392', transparent: true, opacity: 0.3 });
    const reqMatDefault = new MeshStandardMaterial({ color: '#1C2427', metalness: 0.35, roughness: 0.5 });
    const reqMatActive = new MeshStandardMaterial({ color: '#273438', metalness: 0.42, roughness: 0.38 });
    const reqMatMissing = new MeshStandardMaterial({
      color: '#2A3437',
      wireframe: true,
      transparent: true,
      opacity: 0.5,
    });

    return {
      catPlatformGeo,
      catTrimGeo,
      catFootGeo,
      pillarUnitGeo,
      reqTileGeo,
      reqRailGeo,
      catMatDefault,
      catMatActive,
      trimTeal,
      trimIndigo,
      pillarMat,
      footMat,
      reqMatDefault,
      reqMatActive,
      reqMatMissing,
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(shared).forEach((resource) => resource.dispose());
    };
  }, [shared]);

  useEffect(() => {
    if (ambientSpin && !reducedMotion) invalidate();
  }, [ambientSpin, reducedMotion, invalidate]);

  useFrame((_, delta) => {
    if (reducedMotion || !ambientSpin) return;
    if (hubRingA.current) hubRingA.current.rotation.z += delta * 0.25;
    if (hubRingB.current) hubRingB.current.rotation.x += delta * 0.18;
    if (hubCore.current) hubCore.current.rotation.y += delta * 0.28;
    invalidate();
  });

  const requirementLike: AtlasNode[] = useMemo(
    () =>
      graph.nodes.filter(
        (n) => n.kind === 'requirement' || n.kind === 'decision' || n.kind === 'scopeChange'
      ),
    [graph.nodes]
  );

  return (
    <group>
      {/* Restrained Cool Architectural Studio Lighting (zero yellow cast) */}
      <hemisphereLight args={['#CFE7E4', '#141B1D', 0.95]} />
      <ambientLight intensity={0.6} color="#E6ECEB" />
      <directionalLight position={[14, 22, 18]} intensity={1.4} color="#F2F7F6" />
      <directionalLight position={[-16, 10, -12]} intensity={0.85} color="#7DA3D6" />

      {/* Horizontal 3D Perspective Floor Stage + Concentric Calibration Rings */}
      <group position={[0, floorY, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]}>
          <planeGeometry args={[128, 128]} />
          <meshStandardMaterial color="#111618" roughness={0.95} metalness={0.05} />
        </mesh>
        <gridHelper args={[100, 50, '#2A3639', '#1B2326']} position={[0, 0, 0]} />
        {[7, 14, 22].map((radius, idx) => (
          <mesh key={radius} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
            <ringGeometry args={[radius - 0.035, radius + 0.035, 72]} />
            <meshBasicMaterial
              color={idx === 0 ? '#6D94CC' : '#1E6F65'}
              transparent
              opacity={idx === 0 ? 0.34 : 0.22}
            />
          </mesh>
        ))}
      </group>

      {/* 3D Central Project Hub Monument */}
      <group position={[hubPos[0], hubPos[1], hubPos[2] - 0.9]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -1.2, 0]}>
          <cylinderGeometry args={[2.1, 2.35, 0.24, 32]} />
          <meshStandardMaterial color="#20282B" metalness={0.5} roughness={0.38} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -1.06, 0]}>
          <torusGeometry args={[2.12, 0.035, 10, 48]} />
          <meshStandardMaterial color="#14A392" emissive="#14A392" emissiveIntensity={0.25} />
        </mesh>

        <group ref={hubCore} position={[0, 0.35, 0]}>
          <mesh>
            <octahedronGeometry args={[0.88, 0]} />
            <meshStandardMaterial
              color="#1A2427"
              metalness={0.58}
              roughness={0.28}
              emissive="#0F766E"
              emissiveIntensity={0.18}
            />
          </mesh>
          <mesh>
            <octahedronGeometry args={[0.94, 0]} />
            <meshBasicMaterial color="#6D94CC" wireframe transparent opacity={0.4} />
          </mesh>
        </group>

        <mesh ref={hubRingA} position={[0, 0.35, 0]} rotation={[Math.PI / 3, 0.25, 0]}>
          <torusGeometry args={[1.6, 0.022, 10, 64]} />
          <meshStandardMaterial color="#14A392" emissive="#14A392" emissiveIntensity={0.25} />
        </mesh>
        <mesh ref={hubRingB} position={[0, 0.35, 0]} rotation={[-Math.PI / 4, 0.6, 0]}>
          <torusGeometry args={[1.9, 0.018, 10, 64]} />
          <meshStandardMaterial color="#6D94CC" emissive="#6D94CC" emissiveIntensity={0.22} />
        </mesh>

        <mesh position={[0, (floorY - hubPos[1]) / 2 - 0.6, 0]}>
          <cylinderGeometry args={[0.035, 0.035, Math.max(1, hubPos[1] - floorY - 1.2), 8]} />
          <meshBasicMaterial color="#2A7A70" transparent opacity={0.32} />
        </mesh>
      </group>

      {/* 3D Category Pedestal Platforms & Floor Pillars (reusable geometries + parent highlight) */}
      {graph.categories.map((cat) => {
        const p = positions[cat.id];
        if (!p) return null;
        const isHighlighted = selectedId === cat.id || activeParentCategoryId === cat.id;
        const pillarHeight = Math.max(0.5, p[1] - floorY - 0.55);
        return (
          <group key={`arch:${cat.id}`} position={[p[0], p[1], p[2] - 0.7]}>
            <mesh
              geometry={shared.catPlatformGeo}
              material={isHighlighted ? shared.catMatActive : shared.catMatDefault}
              position={[0, -0.45, 0]}
            />
            <mesh
              geometry={shared.catTrimGeo}
              material={isHighlighted ? shared.trimIndigo : shared.trimTeal}
              position={[0, -0.26, 0.66]}
            />
            <mesh
              geometry={shared.pillarUnitGeo}
              material={shared.pillarMat}
              position={[0, -0.62 - pillarHeight / 2, -0.15]}
              scale={[1, pillarHeight, 1]}
            />
            <mesh
              geometry={shared.catFootGeo}
              material={shared.footMat}
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, floorY - p[1] + 0.03, -0.15]}
            />
          </group>
        );
      })}

      {/* 3D Requirement, Decision & ScopeChange Architectural Tiles (reusable geometries) */}
      {requirementLike.map((node) => {
        const p = positions[node.id];
        if (!p) return null;
        const isSel = selectedId === node.id;
        const hex = node.status ? ATLAS_STATUS[node.status].hex : '#56635F';
        const isMissing = node.status === 'MISSING';
        return (
          <group key={`tile:${node.id}`} position={[p[0], p[1], p[2] - 0.55]}>
            <mesh
              geometry={shared.reqTileGeo}
              material={isMissing ? shared.reqMatMissing : isSel ? shared.reqMatActive : shared.reqMatDefault}
              position={[0, -0.22, isSel ? 0.28 : 0]}
            />
            <mesh
              geometry={shared.reqRailGeo}
              position={[0, -0.07, (isSel ? 0.28 : 0) + 0.46]}
            >
              <meshStandardMaterial
                color={hex}
                emissive={hex}
                emissiveIntensity={isSel ? 0.45 : 0.22}
                roughness={0.35}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
