'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3, type PerspectiveCamera } from 'three';
import { fitView } from '@/lib/atlas/camera';
import type { AtlasPositions, Vec3 } from '@/lib/atlas/types';

/** The slice of OrbitControls this rig drives. */
interface OrbitControlsLike {
  target: Vector3;
  update: () => void;
}

export type CameraCommand =
  | { type: 'reset' | 'fit'; nonce: number }
  | { type: 'focus'; nonce: number; targetId: string };

export interface CameraRigProps {
  command: CameraCommand | null;
  positions: AtlasPositions;
  /** Ids currently drawn; "fit" frames these, "reset" frames the whole graph. */
  visibleIds: readonly string[];
  reducedMotion: boolean;
}

// Controlled isometric three-quarter architectural angle so the central hub and radial clusters separate cleanly.
const VIEW_DIRECTION = new Vector3(0.22, 0.62, 0.75).normalize();
const FOCUS_DIRECTION = new Vector3(0.16, 0.34, 0.92).normalize();
const FOCUS_DISTANCE = 11.5;
const SETTLE = 0.01;

interface Goal {
  position: Vector3;
  target: Vector3;
}

/** Moves the camera for Reset View, Fit All and Focus Selection; instant under reduced motion. */
export function CameraRig({ command, positions, visibleIds, reducedMotion }: CameraRigProps) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const controls = useThree((s) => s.controls) as OrbitControlsLike | null;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const goal = useRef<Goal | null>(null);
  const fitted = useRef(false);
  const touched = useRef(false);
  const latest = useRef<CameraCommand>({ type: 'reset', nonce: 0 });

  const frame = (cmd: CameraCommand, instant: boolean) => {
    if (!controls) return;
    const aspect = size.width / size.height;
    let center: Vec3;
    let distance: number;
    if (cmd.type === 'focus' && positions[cmd.targetId]) {
      center = positions[cmd.targetId];
      distance = FOCUS_DISTANCE;
    } else {
      const ids = cmd.type === 'fit' ? visibleIds : Object.keys(positions);
      ({ center, distance } = fitView(ids.map((id) => positions[id]).filter(Boolean), camera.fov, aspect));
    }
    const target = new Vector3(...center);
    const dir = cmd.type === 'focus' ? FOCUS_DIRECTION : VIEW_DIRECTION;
    const next = { target, position: target.clone().addScaledVector(dir, distance) };
    if (instant) {
      camera.position.copy(next.position);
      controls.target.copy(next.target);
      controls.update();
      goal.current = null;
    } else {
      goal.current = next;
    }
    invalidate();
  };

  // A person grabbing the camera ends automatic refitting.
  useEffect(() => {
    const emitter = controls as unknown as EventTarget | null;
    if (!emitter?.addEventListener) return;
    const mark = () => {
      touched.current = true;
    };
    emitter.addEventListener('start', mark);
    return () => emitter.removeEventListener('start', mark);
  }, [controls]);

  // Commands are the trigger; positions and visibleIds are read at that moment on purpose.
  useEffect(() => {
    if (!command || !controls || size.width === 0) return;
    latest.current = command;
    touched.current = false;
    frame(command, reducedMotion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command]);

  // The canvas can settle after first paint, so refit to the real size until the camera is touched.
  useEffect(() => {
    if (!controls || size.width === 0 || size.height === 0) return;
    if (fitted.current && touched.current) return;
    fitted.current = true;
    frame(latest.current, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controls, size.width, size.height]);

  useFrame((_, delta) => {
    const g = goal.current;
    if (!g || !controls) return;
    const k = 1 - Math.exp(-9 * delta);
    camera.position.lerp(g.position, k);
    controls.target.lerp(g.target, k);
    controls.update();
    if (camera.position.distanceTo(g.position) < SETTLE && controls.target.distanceTo(g.target) < SETTLE) {
      camera.position.copy(g.position);
      controls.target.copy(g.target);
      controls.update();
      goal.current = null;
    }
    invalidate();
  });

  return null;
}
