'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import {
  ACESFilmicToneMapping,
  MathUtils,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector3,
  type PerspectiveCamera,
} from 'three';
import {
  createArchitecturalFloorTexture,
  createBrushedMetalTexture,
  createVerdigrisMarbleTexture,
  createWarmTravertineTexture,
} from '@/lib/atlas/proceduralMaterials';
import {
  ArchitecturalPlatform3D,
  BaselineMarker3D,
  CategoryCluster3D,
  EvidenceConnector3D,
  ProjectCore3D,
  STORY_CLUSTERS,
  TimelineStructure3D,
  type StoryClusterSpec,
  type StoryTimelineState,
} from '@/components/story3d';

export interface ProjectedCardPoint {
  x: number;
  y: number;
  opacity: number;
  visible: boolean;
  zIndex: number;
}

export interface ScrollStory3DSceneProps {
  stateRef: React.MutableRefObject<StoryTimelineState>;
  dragOrbitRef: React.MutableRefObject<{ yaw: number; pitch: number }>;
  requestRenderRef: React.MutableRefObject<(() => void) | null>;
  designResolved: boolean;
  selectedClusterId: string | null;
  onSelectCluster: (cluster: StoryClusterSpec | null) => void;
  onProjectCards: (map: Record<string, ProjectedCardPoint>) => void;
}

function StoryWorld({
  stateRef,
  dragOrbitRef,
  requestRenderRef,
  designResolved,
  selectedClusterId,
  onSelectCluster,
  onProjectCards,
  isMobile,
}: ScrollStory3DSceneProps & { isMobile: boolean }) {
  const { camera, size, gl, invalidate } = useThree();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const settleFramesRef = useRef<number>(24);

  const desiredPos = useMemo(() => new Vector3(), []);
  const desiredLook = useMemo(() => new Vector3(), []);
  const currentLook = useMemo(() => new Vector3(0, 0.2, 0), []);
  const projVec = useMemo(() => new Vector3(), []);

  useEffect(() => {
    const triggerRender = () => {
      settleFramesRef.current = 28;
      invalidate();
    };
    requestRenderRef.current = triggerRender;
    triggerRender();
    return () => {
      requestRenderRef.current = null;
    };
  }, [invalidate, requestRenderRef]);

  // Re-render cleanly whenever selection, hover, resolution, or viewport size changes
  useEffect(() => {
    settleFramesRef.current = 28;
    invalidate();
  }, [designResolved, selectedClusterId, hoveredId, size.width, size.height, invalidate]);

  useEffect(() => {
    gl.domElement.style.cursor = hoveredId !== null ? 'pointer' : 'grab';
    return () => {
      gl.domElement.style.cursor = 'auto';
    };
  }, [hoveredId, gl]);

  // Shared procedural PBR architectural materials (disposed cleanly on unmount)
  const mats = useMemo(() => {
    const brushedTex = createBrushedMetalTexture();
    const marbleTex = createVerdigrisMarbleTexture();
    const travertineTex = createWarmTravertineTexture();
    const floorTex = createArchitecturalFloorTexture();

    const marbleMat = new MeshPhysicalMaterial({
      map: marbleTex,
      roughness: 0.48,
      metalness: 0.14,
      clearcoat: 0.24,
      clearcoatRoughness: 0.34,
    });
    const marbleActiveMat = new MeshPhysicalMaterial({
      map: marbleTex,
      color: '#B6D2C6',
      roughness: 0.36,
      metalness: 0.2,
      clearcoat: 0.36,
      clearcoatRoughness: 0.24,
    });
    const travertineMat = new MeshPhysicalMaterial({
      map: travertineTex,
      roughness: 0.64,
      metalness: 0.04,
      clearcoat: 0.1,
      clearcoatRoughness: 0.58,
    });
    const brassMat = new MeshPhysicalMaterial({
      color: '#D2AD70',
      metalness: 0.88,
      roughness: 0.28,
      roughnessMap: brushedTex,
      clearcoat: 0.26,
      clearcoatRoughness: 0.28,
    });
    const copperMat = new MeshPhysicalMaterial({
      color: '#C16A4A',
      metalness: 0.7,
      roughness: 0.36,
      roughnessMap: brushedTex,
      clearcoat: 0.22,
      clearcoatRoughness: 0.32,
    });
    const accentPinMat = new MeshStandardMaterial({
      color: '#E6CB9A',
      emissive: '#D2AD70',
      emissiveIntensity: 0.55,
      metalness: 0.85,
      roughness: 0.22,
    });

    return {
      brushedTex,
      marbleTex,
      travertineTex,
      floorTex,
      marbleMat,
      marbleActiveMat,
      travertineMat,
      brassMat,
      copperMat,
      accentPinMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [mats]);

  useFrame((_, delta) => {
    const s = stateRef.current;

    desiredPos.set(s.camX, s.camY, s.camZ);
    desiredLook.set(s.lookX, s.lookY, s.lookZ);

    // Blend interactive drag orbit on top of GSAP scroll-driven camera
    const dragYaw = dragOrbitRef.current.yaw;
    const dragPitch = dragOrbitRef.current.pitch;
    if (Math.abs(dragYaw) > 0.001 || Math.abs(dragPitch) > 0.001) {
      const offset = desiredPos.clone().sub(desiredLook);
      const radius = offset.length();
      const theta = Math.atan2(offset.x, offset.z) + dragYaw;
      const phi = MathUtils.clamp(
        Math.acos(MathUtils.clamp(offset.y / Math.max(radius, 0.01), -1, 1)) + dragPitch,
        0.38,
        1.24
      );
      desiredPos.set(
        desiredLook.x + radius * Math.sin(phi) * Math.sin(theta),
        desiredLook.y + radius * Math.cos(phi),
        desiredLook.z + radius * Math.sin(phi) * Math.cos(theta)
      );
    }

    const damp = 1 - Math.exp(-8.0 * Math.min(delta, 0.05));
    camera.position.lerp(desiredPos, damp);
    currentLook.lerp(desiredLook, damp);
    camera.lookAt(currentLook);
    camera.updateMatrixWorld();

    // Project real HTML RequirementCard3D overlays cleanly above each cluster (Scene 03–05)
    const cam = camera as PerspectiveCamera;
    const cardOpacity = MathUtils.clamp((s.verifyT - 0.12) / 0.45, 0, 1);
    const out: Record<string, ProjectedCardPoint> = {};
    for (const c of STORY_CLUSTERS) {
      projVec.set(c.orderedPos[0], c.orderedPos[1] + 1.55, c.orderedPos[2]);
      const dist = projVec.distanceTo(cam.position);
      projVec.project(cam);
      const x = (projVec.x * 0.5 + 0.5) * size.width;
      const y = (-projVec.y * 0.5 + 0.5) * size.height;
      const inBounds =
        projVec.z < 1 && x > 60 && x < size.width - 60 && y > 84 && y < size.height - 96;
      out[c.id] = {
        x,
        y,
        opacity: cardOpacity,
        visible: cardOpacity > 0.02 && inBounds,
        zIndex: Math.round(500 - dist * 10),
      };
    }
    onProjectCards(out);

    // Keep rendering smoothly while camera settles, then pause cleanly to 0% idle GPU
    const camDelta =
      camera.position.distanceTo(desiredPos) + currentLook.distanceTo(desiredLook);
    if (camDelta > 0.015 || settleFramesRef.current > 0) {
      settleFramesRef.current = Math.max(0, settleFramesRef.current - 1);
      invalidate();
    }
  });

  return (
    <>
      <color attach="background" args={['#15221F']} />
      <fog attach="fog" args={['#15221F', 28, 70]} />

      {/* Restrained Offline Studio Environment */}
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.0}
          color="#FFFCF6"
          position={[0, 14, 4]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[18, 12, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.7}
          color="#E6CB9A"
          position={[-14, 7, -8]}
          rotation={[0, Math.PI / 3, 0]}
          scale={[14, 4, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.1}
          color="#83B49B"
          position={[14, 5, 8]}
          rotation={[0, -Math.PI / 3, 0]}
          scale={[12, 3.5, 1]}
        />
      </Environment>

      <hemisphereLight args={['#F3EFE5', '#15221F', 0.52]} />
      <directionalLight
        position={[12, 18, 14]}
        intensity={1.45}
        color="#FFFCF6"
        castShadow={!isMobile}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={2}
        shadow-camera-far={48}
        shadow-camera-left={-15}
        shadow-camera-right={15}
        shadow-camera-top={15}
        shadow-camera-bottom={-15}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-14, 9, -11]} intensity={0.68} color="#D2AD70" />

      {/* Reusable Architectural 3D Components */}
      <ArchitecturalPlatform3D
        floorTex={mats.floorTex}
        marbleMat={mats.marbleMat}
        travertineMat={mats.travertineMat}
        isMobile={isMobile}
      />

      <ProjectCore3D
        marbleMat={mats.marbleActiveMat}
        brassMat={mats.brassMat}
        accentMat={mats.accentPinMat}
      />

      {STORY_CLUSTERS.map((spec) => (
        <CategoryCluster3D
          key={spec.id}
          spec={spec}
          stateRef={stateRef}
          resolved={spec.category === 'DESIGN' && designResolved}
          selected={selectedClusterId === spec.id}
          hovered={hoveredId === spec.id}
          marbleMat={mats.marbleMat}
          marbleActiveMat={mats.marbleActiveMat}
          brassMat={mats.brassMat}
          onHover={setHoveredId}
          onSelect={(c) => onSelectCluster(selectedClusterId === c.id ? null : c)}
        />
      ))}

      <EvidenceConnector3D
        clusters={STORY_CLUSTERS}
        stateRef={stateRef}
        designResolved={designResolved}
        selectedId={selectedClusterId}
        brassMat={mats.brassMat}
      />

      <TimelineStructure3D
        stateRef={stateRef}
        brassMat={mats.brassMat}
        marbleMat={mats.marbleMat}
      />

      <BaselineMarker3D
        stateRef={stateRef}
        brassMat={mats.brassMat}
        copperMat={mats.copperMat}
      />
    </>
  );
}

export function ScrollStory3DScene(props: ScrollStory3DSceneProps) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  return (
    <Canvas
      frameloop="demand"
      shadows={!isMobile}
      dpr={isMobile ? [1, 1.25] : [1, 1.75]}
      camera={{ fov: 38, position: [0.4, 5.4, 15.8], near: 0.1, far: 140 }}
      gl={{
        antialias: !isMobile,
        powerPreference: 'high-performance',
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: 1.1,
      }}
      onPointerMissed={() => props.onSelectCluster(null)}
    >
      <StoryWorld {...props} isMobile={isMobile} />
    </Canvas>
  );
}
