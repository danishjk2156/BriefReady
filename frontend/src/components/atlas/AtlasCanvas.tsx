'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { ACESFilmicToneMapping, Vector3, type Group, type Object3D, type PerspectiveCamera } from 'three';
import { introState } from '@/lib/atlas/introState';
import type { AtlasGraph, AtlasPositions } from '@/lib/atlas/types';
import { AtlasArchitecture3D } from './AtlasArchitecture3D';
import { CameraRig, type CameraCommand } from './CameraRig';
import { ConnectionLine3D } from './ConnectionLine3D';
import { StatusIndicator3D } from './StatusIndicator3D';
import type { ProjectionMap } from './useCardProjection';

export interface AtlasCanvasProps {
  /** Only what should be drawn; positions come from the full graph so cards never jump. */
  graph: AtlasGraph;
  positions: AtlasPositions;
  selectedId: string | null;
  /** Nodes that just transitioned status (e.g. answered question); pulses only their connectors. */
  pulsedIds?: ReadonlySet<string>;
  showConnections: boolean;
  command: CameraCommand | null;
  reducedMotion: boolean;
  parallax: boolean;
  /** True when the entrance animation should play on this mount. */
  playIntro: boolean;
  /** Off on touch screens in page-embedded variants so the page can still scroll. */
  controlsEnabled: boolean;
  /** Off on landing pages so the mouse wheel keeps scrolling the page. */
  zoomEnabled: boolean;
  onClear: () => void;
  /** Receives each frame's screen placement for every drawn card. */
  onProject: (map: ProjectionMap) => void;
}

const INTRO_SECONDS = 1.1;
const MARKER_DROP = 1.05;
/** CSS pixels per world unit at card scale 1 so compact HTML cards remain crisp and legible. */
const PX_PER_UNIT = 26;

function IntroDriver({ progress }: { progress: React.MutableRefObject<number> }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [invalidate]);
  useFrame((_, delta) => {
    if (progress.current >= 1) return;
    progress.current = Math.min(1, progress.current + delta / INTRO_SECONDS);
    if (progress.current >= 1) introState.played = true;
    invalidate();
  });
  return null;
}

/** Tilts the whole scene a few degrees toward the pointer. Skipped under reduced motion. */
function ParallaxRig({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const group = useRef<Group>(null);
  const aim = useRef({ x: 0, y: 0 });
  const dom = useThree((s) => s.gl.domElement);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    const host = dom.parentElement?.parentElement;
    if (!enabled || !host) return;
    const move = (e: PointerEvent) => {
      const box = host.getBoundingClientRect();
      aim.current = { x: ((e.clientX - box.left) / box.width - 0.5) * 2, y: ((e.clientY - box.top) / box.height - 0.5) * 2 };
      invalidate();
    };
    const leave = () => {
      aim.current = { x: 0, y: 0 };
      invalidate();
    };
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerleave', leave);
    return () => {
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerleave', leave);
    };
  }, [dom, enabled, invalidate]);

  useFrame(() => {
    const g = group.current;
    if (!g || !enabled) return;
    const dx = aim.current.x * 0.12 - g.rotation.y;
    const dy = aim.current.y * 0.06 - g.rotation.x;
    g.rotation.y += dx * 0.09;
    g.rotation.x += dy * 0.09;
    if (Math.abs(dx) > 0.0008 || Math.abs(dy) > 0.0008) invalidate();
  });

  return <group ref={group}>{children}</group>;
}

/** Projects each card's anchor through the camera and the scene tilt into screen pixels. */
function CardProjector({
  positions,
  ids,
  onProject,
}: {
  positions: AtlasPositions;
  ids: readonly string[];
  onProject: (map: ProjectionMap) => void;
}) {
  const anchor = useRef<Object3D>(null);
  const point = useMemo(() => new Vector3(), []);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => invalidate(), [ids, invalidate]);

  useFrame(({ camera, size }) => {
    const parent = anchor.current?.parent;
    if (!parent) return;
    parent.updateWorldMatrix(true, false);
    const cam = camera as PerspectiveCamera;
    const pxPerUnitAtOne = size.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
    const out: Record<string, ProjectionMap[string]> = {};
    for (const id of ids) {
      const p = positions[id];
      if (!p) continue;
      point.set(p[0], p[1], p[2]).applyMatrix4(parent.matrixWorld);
      const dist = point.distanceTo(cam.position);
      point.project(cam);
      out[id] = {
        x: (point.x * 0.5 + 0.5) * size.width,
        y: (-point.y * 0.5 + 0.5) * size.height,
        scale: pxPerUnitAtOne / dist / PX_PER_UNIT,
        z: Math.round(10000 - dist * 100),
        visible: point.z < 1,
      };
    }
    onProject(out);
  });

  return <object3D ref={anchor} />;
}

function Scene(props: AtlasCanvasProps) {
  const { graph, positions, selectedId, pulsedIds, showConnections, command } = props;
  const intro = useRef(props.playIntro ? 0 : 1);
  const nodes = useMemo(() => [graph.hub, ...graph.categories, ...graph.nodes], [graph]);
  const ids = useMemo(() => nodes.map((n) => n.id), [nodes]);

  return (
    <>
      <color attach="background" args={['#171311']} />
      <fog attach="fog" args={['#171311', 38, 102]} />
      <IntroDriver progress={intro} />
      <CameraRig command={command} positions={positions} visibleIds={ids} reducedMotion={props.reducedMotion} />
      {props.controlsEnabled ? (
        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.1}
          enablePan={props.zoomEnabled}
          enableZoom={props.zoomEnabled}
          screenSpacePanning
          minDistance={7}
          maxDistance={72}
          minPolarAngle={Math.PI * 0.16}
          maxPolarAngle={Math.PI * 0.76}
          minAzimuthAngle={-Math.PI * 0.65}
          maxAzimuthAngle={Math.PI * 0.65}
        />
      ) : null}
      <ParallaxRig enabled={props.parallax && !props.reducedMotion}>
        <CardProjector positions={positions} ids={ids} onProject={props.onProject} />
        <AtlasArchitecture3D
          graph={graph}
          positions={positions}
          selectedId={selectedId}
          reducedMotion={props.reducedMotion}
          ambientSpin={false}
        />
        {showConnections
          ? graph.edges.map((e) => (
              <ConnectionLine3D
                key={e.id}
                from={positions[e.from]}
                to={positions[e.to]}
                kind={e.kind}
                highlighted={selectedId !== null && (e.from === selectedId || e.to === selectedId)}
                pulsed={Boolean(pulsedIds && (pulsedIds.has(e.from) || pulsedIds.has(e.to)))}
                dimmed={selectedId !== null && e.from !== selectedId && e.to !== selectedId}
                intro={intro}
              />
            ))
          : null}
        {nodes.map((node) =>
          node.status ? (
            <StatusIndicator3D
              key={`marker:${node.id}`}
              status={node.status}
              position={[positions[node.id][0], positions[node.id][1] - MARKER_DROP, positions[node.id][2]]}
              reducedMotion={props.reducedMotion}
            />
          ) : null
        )}
      </ParallaxRig>
    </>
  );
}

export function AtlasCanvas(props: AtlasCanvasProps) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    setIsMobile(window.innerWidth < 768);
  }, []);

  return (
    <Canvas
      frameloop="demand"
      dpr={isMobile ? [1, 1.35] : [1, 1.75]}
      camera={{ fov: 40, position: [0, 4, 32], near: 0.1, far: 300 }}
      gl={{
        antialias: !isMobile,
        powerPreference: 'high-performance',
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: 1.12,
      }}
      onPointerMissed={props.onClear}
    >
      <Scene {...props} />
    </Canvas>
  );
}
