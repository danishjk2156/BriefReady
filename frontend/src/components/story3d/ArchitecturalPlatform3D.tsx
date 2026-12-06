'use client';

import React, { useEffect, useMemo } from 'react';
import { ContactShadows } from '@react-three/drei';
import { type Material, type Texture } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface ArchitecturalPlatform3DProps {
  floorTex: Texture;
  marbleMat: Material;
  travertineMat: Material;
  isMobile: boolean;
}

/**
 * Multi-tiered architectural studio stage:
 * - Forest Ink matte stone tabletop floor
 * - Deep Verdigris marble Evidence & Decision foundation plinth
 * - Warm Paper travertine mid-terrace
 */
export function ArchitecturalPlatform3D({
  floorTex,
  marbleMat,
  travertineMat,
  isMobile,
}: ArchitecturalPlatform3DProps) {
  const geos = useMemo(() => {
    const basePlinth = new RoundedBoxGeometry(17.8, 0.68, 17.8, 3, 0.08);
    const midTerrace = new RoundedBoxGeometry(13.0, 0.68, 13.0, 3, 0.08);
    return { basePlinth, midTerrace };
  }, []);

  useEffect(() => {
    return () => {
      geos.basePlinth.dispose();
      geos.midTerrace.dispose();
    };
  }, [geos]);

  return (
    <group name="ArchitecturalPlatform3D">
      {/* Forest Ink Matte Architectural Floor */}
      <group position={[0, -2.55, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[120, 120]} />
          <meshPhysicalMaterial
            map={floorTex}
            roughness={0.76}
            metalness={0.12}
            clearcoat={0.1}
            clearcoatRoughness={0.55}
          />
        </mesh>
        {!isMobile ? (
          <ContactShadows
            position={[0, 0.02, 0]}
            opacity={0.5}
            scale={30}
            blur={2.0}
            far={7}
            resolution={256}
            frames={1}
            color="#07100E"
          />
        ) : null}
      </group>

      {/* Tier 3: Foundation Evidence & Decision Plinth */}
      <mesh
        geometry={geos.basePlinth}
        material={marbleMat}
        position={[0, -2.2, 0]}
        castShadow
        receiveShadow
      />

      {/* Tier 2: Warm Paper Travertine Mid-Terrace */}
      <mesh
        geometry={geos.midTerrace}
        material={travertineMat}
        position={[0, -1.52, 0]}
        castShadow
        receiveShadow
      />
    </group>
  );
}
