'use client';

import React, { useEffect, useMemo } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import {
  CylinderGeometry,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RingGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  createArchitecturalFloorTexture,
  createBrushedMetalTexture,
  createVerdigrisMarbleTexture,
} from '@/lib/atlas/proceduralMaterials';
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
 * Restrained architectural 3D blueprint stage beneath projected HTML cards:
 * - Low-contrast Forest Ink architectural floor with subtle brass perimeter datum
 * - Stepped Deep-Verdigris Marble & Brushed-Brass Central Project Hub monument (zero decorative orbital rings)
 * - Six beveled category plinth platforms anchored cleanly by thin architectural risers
 * - Reusable geometries & materials disposed cleanly on unmount
 */
export function AtlasArchitecture3D({
  graph,
  positions,
  selectedId,
}: AtlasArchitecture3DProps) {
  const floorY = useMemo(() => {
    const ys = Object.values(positions).map((p) => p[1]);
    return (ys.length ? Math.min(...ys) : -6) - 3.2;
  }, [positions]);

  const hubPos: Vec3 = positions[graph.hub.id] ?? [0, 5.8, 2.2];

  const activeParentCategoryId = useMemo(() => {
    if (!selectedId) return null;
    const node = graph.nodes.find((n) => n.id === selectedId);
    return node?.category ? `cat:${node.category}` : null;
  }, [graph.nodes, selectedId]);

  const shared = useMemo(() => {
    const brushedTex = createBrushedMetalTexture();
    const marbleTex = createVerdigrisMarbleTexture();
    const floorTex = createArchitecturalFloorTexture();

    const hubLowerPlinthGeo = new RoundedBoxGeometry(5.6, 0.42, 2.2, 3, 0.06);
    const hubUpperMonolithGeo = new RoundedBoxGeometry(4.4, 0.48, 1.5, 3, 0.06);
    const hubBrassPlateGeo = new RoundedBoxGeometry(4.32, 0.06, 1.42, 2, 0.015);
    const catPlatformGeo = new RoundedBoxGeometry(3.85, 0.34, 1.32, 3, 0.055);
    const catTrimGeo = new RoundedBoxGeometry(3.75, 0.05, 0.055, 2, 0.012);
    const catFootGeo = new RingGeometry(0.18, 0.3, 24);
    const pillarUnitGeo = new CylinderGeometry(0.025, 0.025, 1, 10);
    const reqTileGeo = new RoundedBoxGeometry(3.15, 0.2, 0.84, 3, 0.04);
    const reqRailGeo = new RoundedBoxGeometry(2.96, 0.045, 0.045, 2, 0.012);

    const marbleMat = new MeshPhysicalMaterial({
      map: marbleTex,
      roughness: 0.46,
      metalness: 0.14,
      clearcoat: 0.24,
      clearcoatRoughness: 0.36,
    });
    const marbleActiveMat = new MeshPhysicalMaterial({
      map: marbleTex,
      color: '#B6D1C6',
      roughness: 0.34,
      metalness: 0.2,
      clearcoat: 0.38,
      clearcoatRoughness: 0.24,
    });
    const brassMat = new MeshPhysicalMaterial({
      color: '#D2AD70',
      metalness: 0.88,
      roughness: 0.28,
      roughnessMap: brushedTex,
      clearcoat: 0.26,
      clearcoatRoughness: 0.28,
    });
    const sageTrimMat = new MeshStandardMaterial({
      color: '#83B49B',
      metalness: 0.4,
      roughness: 0.38,
    });
    const pillarMat = new MeshStandardMaterial({
      color: '#5B6E67',
      metalness: 0.6,
      roughness: 0.4,
      transparent: true,
      opacity: 0.38,
    });
    const footMat = new MeshStandardMaterial({
      color: '#D2AD70',
      metalness: 0.8,
      roughness: 0.32,
      transparent: true,
      opacity: 0.35,
    });
    const reqMatDefault = new MeshPhysicalMaterial({
      color: '#1B2A25',
      roughness: 0.56,
      metalness: 0.24,
      roughnessMap: brushedTex,
      clearcoat: 0.16,
      clearcoatRoughness: 0.44,
    });
    const reqMatActive = new MeshPhysicalMaterial({
      color: '#253A33',
      roughness: 0.42,
      metalness: 0.34,
      roughnessMap: brushedTex,
      clearcoat: 0.28,
      clearcoatRoughness: 0.3,
    });
    const reqMatMissing = new MeshStandardMaterial({
      color: '#344740',
      wireframe: true,
      transparent: true,
      opacity: 0.42,
    });

    return {
      brushedTex,
      marbleTex,
      floorTex,
      hubLowerPlinthGeo,
      hubUpperMonolithGeo,
      hubBrassPlateGeo,
      catPlatformGeo,
      catTrimGeo,
      catFootGeo,
      pillarUnitGeo,
      reqTileGeo,
      reqRailGeo,
      marbleMat,
      marbleActiveMat,
      brassMat,
      sageTrimMat,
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

  const requirementLike: AtlasNode[] = useMemo(
    () =>
      graph.nodes.filter(
        (n) => n.kind === 'requirement' || n.kind === 'decision' || n.kind === 'scopeChange'
      ),
    [graph.nodes]
  );

  return (
    <group>
      {/* Restrained Offline Architectural Studio Reflections */}
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={1.9}
          color="#F3EFE5"
          position={[0, 14, 4]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[20, 14, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          color="#D2AD70"
          position={[-16, 8, -8]}
          rotation={[0, Math.PI / 3, 0]}
          scale={[14, 4, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.2}
          color="#83B49B"
          position={[16, 6, 8]}
          rotation={[0, -Math.PI / 3, 0]}
          scale={[12, 3.5, 1]}
        />
      </Environment>

      <hemisphereLight args={['#EDE8DC', '#15221F', 0.62]} />
      <directionalLight position={[14, 22, 18]} intensity={1.25} color="#FFFCF6" />
      <directionalLight position={[-16, 10, -12]} intensity={0.62} color="#D2AD70" />

      {/* Low-Contrast Architectural Forest-Ink Floor + Subtle Brass Calibration Datum */}
      <group position={[0, floorY, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]}>
          <planeGeometry args={[128, 128]} />
          <meshPhysicalMaterial
            map={shared.floorTex}
            roughness={0.74}
            metalness={0.14}
            clearcoat={0.12}
            clearcoatRoughness={0.55}
          />
        </mesh>
        {[8.5, 18].map((radius) => (
          <mesh key={radius} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
            <ringGeometry args={[radius - 0.025, radius + 0.025, 84]} />
            <meshStandardMaterial
              color="#D2AD70"
              metalness={0.82}
              roughness={0.32}
              transparent
              opacity={0.18}
            />
          </mesh>
        ))}
      </group>

      {/* Stepped Deep-Verdigris Marble & Brushed-Brass Central Project Hub Anchor (No decorative orbits) */}
      <group position={[hubPos[0], hubPos[1], hubPos[2] - 0.85]}>
        <mesh
          geometry={shared.hubLowerPlinthGeo}
          material={shared.marbleMat}
          position={[0, -0.78, 0]}
        />
        <mesh
          geometry={shared.hubUpperMonolithGeo}
          material={shared.marbleActiveMat}
          position={[0, -0.36, 0]}
        />
        <mesh
          geometry={shared.hubBrassPlateGeo}
          material={shared.brassMat}
          position={[0, -0.1, 0]}
        />
        <mesh
          geometry={shared.pillarUnitGeo}
          material={shared.pillarMat}
          position={[0, (floorY - hubPos[1]) / 2 - 0.5, 0]}
          scale={[1.4, Math.max(1, hubPos[1] - floorY - 1.0), 1.4]}
        />
      </group>

      {/* Six Beveled Verdigris Category Terraces */}
      {graph.categories.map((cat) => {
        const p = positions[cat.id];
        if (!p) return null;
        const isHighlighted = selectedId === cat.id || activeParentCategoryId === cat.id;
        const pillarHeight = Math.max(0.5, p[1] - floorY - 0.55);
        return (
          <group key={`arch:${cat.id}`} position={[p[0], p[1], p[2] - 0.7]}>
            <mesh
              geometry={shared.catPlatformGeo}
              material={isHighlighted ? shared.marbleActiveMat : shared.marbleMat}
              position={[0, -0.46, 0]}
            />
            <mesh
              geometry={shared.catTrimGeo}
              material={isHighlighted ? shared.brassMat : shared.sageTrimMat}
              position={[0, -0.27, 0.64]}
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
              position={[0, floorY - p[1] + 0.025, -0.15]}
            />
          </group>
        );
      })}

      {/* Compact Extruded Requirement & Decision Tiles */}
      {requirementLike.map((node) => {
        const p = positions[node.id];
        if (!p) return null;
        const isSel = selectedId === node.id;
        const hex = node.status ? ATLAS_STATUS[node.status].hex : '#5D746C';
        const isMissing = node.status === 'MISSING';
        return (
          <group key={`tile:${node.id}`} position={[p[0], p[1], p[2] - 0.55]}>
            <mesh
              geometry={shared.reqTileGeo}
              material={isMissing ? shared.reqMatMissing : isSel ? shared.reqMatActive : shared.reqMatDefault}
              position={[0, -0.22, isSel ? 0.24 : 0]}
            />
            <mesh
              geometry={shared.reqRailGeo}
              position={[0, -0.09, (isSel ? 0.24 : 0) + 0.42]}
            >
              <meshStandardMaterial
                color={hex}
                metalness={0.35}
                roughness={0.4}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
