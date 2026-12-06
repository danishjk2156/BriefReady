'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Color,
  QuadraticBezierCurve3,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type Group,
  type Material,
  type MeshStandardMaterial,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { StoryClusterSpec, StoryTimelineState } from './storyTimeline';

export interface EvidenceConnector3DProps {
  clusters: readonly StoryClusterSpec[];
  stateRef: React.MutableRefObject<StoryTimelineState>;
  designResolved: boolean;
  selectedId: string | null;
  brassMat: Material;
}

/**
 * Fine brushed-brass & sage 3D architectural filaments linking the central Project Core
 * to each cluster and out to its supporting evidence marker on the foundation plinth.
 */
export function EvidenceConnector3D({
  clusters,
  stateRef,
  designResolved,
  selectedId,
  brassMat,
}: EvidenceConnector3DProps) {
  const coreLinksRef = useRef<Group>(null);
  const evidenceLinksRef = useRef<Group>(null);
  const designMatRef = useRef<MeshStandardMaterial>(null);
  const targetColor = useMemo(() => new Color(), []);

  const geometrySet = useMemo(() => {
    const coreApex = new Vector3(0, 1.48, 0);
    const coreTubes = clusters.map((c) => {
      const end = new Vector3(c.orderedPos[0], c.orderedPos[1] + 1.0, c.orderedPos[2]);
      const mid = coreApex.clone().add(end).multiplyScalar(0.5);
      mid.y += 0.9;
      return new TubeGeometry(new QuadraticBezierCurve3(coreApex, mid, end), 22, 0.018, 8, false);
    });

    const evTubes = clusters.map((c) => {
      const start = new Vector3(c.orderedPos[0], c.orderedPos[1] + 0.1, c.orderedPos[2]);
      const end = new Vector3(c.evidencePos[0], c.evidencePos[1] + 0.2, c.evidencePos[2]);
      const mid = start.clone().add(end).multiplyScalar(0.5);
      mid.y += 0.25;
      return new TubeGeometry(new QuadraticBezierCurve3(start, mid, end), 16, 0.015, 8, false);
    });

    const markerGeo = new RoundedBoxGeometry(0.65, 0.22, 0.45, 2, 0.03);
    const nodeDotGeo = new SphereGeometry(0.07, 14, 14);
    return { coreTubes, evTubes, markerGeo, nodeDotGeo };
  }, [clusters]);

  useEffect(() => {
    return () => {
      geometrySet.coreTubes.forEach((g) => g.dispose());
      geometrySet.evTubes.forEach((g) => g.dispose());
      geometrySet.markerGeo.dispose();
      geometrySet.nodeDotGeo.dispose();
    };
  }, [geometrySet]);

  useFrame(() => {
    const s = stateRef.current;
    if (coreLinksRef.current) {
      coreLinksRef.current.visible = s.organizeT > 0.65;
    }
    if (evidenceLinksRef.current) {
      evidenceLinksRef.current.visible = s.verifyT > 0.12;
      evidenceLinksRef.current.scale.setScalar(0.75 + s.verifyT * 0.25);
    }
    if (designMatRef.current) {
      targetColor.set(designResolved ? '#83B49B' : '#D2AD70');
      designMatRef.current.color.lerp(targetColor, 0.2);
      designMatRef.current.emissive.copy(designMatRef.current.color);
      designMatRef.current.emissiveIntensity = designResolved ? 0.55 : 0.2;
    }
  });

  return (
    <group name="EvidenceConnector3D">
      {/* Core-to-Cluster structural filaments */}
      <group ref={coreLinksRef} visible={false}>
        {clusters.map((cluster, idx) => {
          const isDesign = cluster.category === 'DESIGN';
          const isSel = selectedId === cluster.id;
          return (
            <mesh key={`core-link:${cluster.id}`} geometry={geometrySet.coreTubes[idx]}>
              {isDesign ? (
                <meshStandardMaterial
                  ref={designMatRef}
                  color={designResolved ? '#83B49B' : '#D2AD70'}
                  emissive={designResolved ? '#83B49B' : '#D2AD70'}
                  emissiveIntensity={0.25}
                  metalness={0.8}
                  roughness={0.28}
                />
              ) : (
                <meshStandardMaterial
                  color={isSel ? '#F3EFE5' : '#D2AD70'}
                  emissive={isSel ? '#83B49B' : '#D2AD70'}
                  emissiveIntensity={isSel ? 0.55 : 0.14}
                  metalness={0.85}
                  roughness={0.28}
                />
              )}
            </mesh>
          );
        })}
      </group>

      {/* Cluster-to-Evidence foundation markers (Scene 03+) */}
      <group ref={evidenceLinksRef} visible={false}>
        {clusters.map((cluster, idx) => {
          const hasEvidence = Boolean(cluster.quote) || (cluster.category === 'DESIGN' && designResolved);
          const color =
            cluster.status === 'CONFIRMED' || (cluster.category === 'DESIGN' && designResolved)
              ? '#83B49B'
              : cluster.status === 'UNCLEAR'
              ? '#D2AD70'
              : '#7C7E77';
          return (
            <group key={`ev:${cluster.id}`}>
              <mesh geometry={geometrySet.evTubes[idx]}>
                <meshStandardMaterial
                  color={color}
                  metalness={0.7}
                  roughness={0.32}
                  transparent
                  opacity={hasEvidence ? 0.92 : 0.4}
                />
              </mesh>
              <mesh
                geometry={geometrySet.markerGeo}
                position={cluster.evidencePos}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial
                  color={hasEvidence ? '#1B2A25' : '#28322E'}
                  metalness={0.3}
                  roughness={0.55}
                />
              </mesh>
              <mesh
                geometry={geometrySet.nodeDotGeo}
                material={brassMat}
                position={[
                  cluster.evidencePos[0],
                  cluster.evidencePos[1] + 0.18,
                  cluster.evidencePos[2],
                ]}
              />
            </group>
          );
        })}
      </group>
    </group>
  );
}
