'use client';

import React, { useEffect, useMemo } from 'react';
import { CylinderGeometry, SphereGeometry, type Material } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface ProjectCore3DProps {
  marbleMat: Material;
  brassMat: Material;
  accentMat: Material;
}

/**
 * Central Project Hub monument: stepped Deep-Verdigris veined marble monolith
 * capped in satin brushed brass with an apex brass datum pin.
 */
export function ProjectCore3D({ marbleMat, brassMat, accentMat }: ProjectCore3DProps) {
  const geos = useMemo(() => {
    const upperDeck = new RoundedBoxGeometry(5.6, 0.56, 5.6, 3, 0.08);
    const coreBody = new RoundedBoxGeometry(2.5, 1.5, 2.5, 3, 0.07);
    const brassCap = new RoundedBoxGeometry(2.44, 0.1, 2.44, 2, 0.02);
    const pinStem = new CylinderGeometry(0.022, 0.022, 0.55, 10);
    const pinHead = new SphereGeometry(0.11, 18, 18);
    return { upperDeck, coreBody, brassCap, pinStem, pinHead };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos]);

  return (
    <group name="ProjectCore3D">
      <mesh
        geometry={geos.upperDeck}
        material={marbleMat}
        position={[0, -0.9, 0]}
        castShadow
        receiveShadow
      />
      <group position={[0, 0.15, 0]}>
        <mesh geometry={geos.coreBody} material={marbleMat} castShadow receiveShadow />
        <mesh geometry={geos.brassCap} material={brassMat} position={[0, 0.77, 0]} castShadow />
        <mesh geometry={geos.pinStem} material={brassMat} position={[0, 1.04, 0]} />
        <mesh geometry={geos.pinHead} material={accentMat} position={[0, 1.34, 0]} />
      </group>
    </group>
  );
}
