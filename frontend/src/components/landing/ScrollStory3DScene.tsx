'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import {
  BoxGeometry,
  Color,
  MathUtils,
  MeshStandardMaterial,
  QuadraticBezierCurve3,
  Vector3,
  type Group,
} from 'three';

export interface ScrollStory3DSceneProps {
  /** Normalized scroll progress 0..1 read directly in useFrame for smooth zero-rerender motion. */
  progressRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
}

interface NodeSpec {
  id: number;
  chaosPos: [number, number, number];
  chaosRot: [number, number, number];
  orderedPos: [number, number, number];
  baseColor: string;
  confirmedColor: string;
  morphsToConfirmed: boolean;
  height: number;
}

const NODE_COUNT = 12;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deterministic pseudo-random helper so SSR & hydration never diverge. */
function seeded(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function buildNodes(): NodeSpec[] {
  const palette = ['#26845D', '#C58B3B', '#818A87', '#6D94CC', '#26845D', '#C58B3B'];
  const list: NodeSpec[] = [];
  for (let i = 0; i < NODE_COUNT; i += 1) {
    const angle = (i / NODE_COUNT) * Math.PI * 2;
    const ringRadius = i % 2 === 0 ? 5.6 : 8.2;
    const orderedY = i % 2 === 0 ? 0.45 : -0.35;
    const ox = Math.cos(angle) * ringRadius;
    const oz = Math.sin(angle) * ringRadius;

    const cx = (seeded(i, 1) - 0.5) * 18;
    const cy = (seeded(i, 2) - 0.35) * 9 + 1.2;
    const cz = (seeded(i, 3) - 0.5) * 14;

    const baseColor = palette[i % palette.length];
    list.push({
      id: i,
      chaosPos: [cx, cy, cz],
      chaosRot: [seeded(i, 4) * 1.6, seeded(i, 5) * 1.8, seeded(i, 6) * 1.4],
      orderedPos: [ox, orderedY, oz],
      baseColor,
      confirmedColor: '#26845D',
      morphsToConfirmed: baseColor === '#C58B3B' || baseColor === '#818A87',
      height: i % 2 === 0 ? 1.5 : 1.0,
    });
  }
  return list;
}

const CAMERA_WAYPOINTS: { pos: [number, number, number]; look: [number, number, number] }[] = [
  // 01 Raw client request
  { pos: [11, 7.2, 16.8], look: [0, 0.7, 0] },
  // 02 Requirement extraction
  { pos: [-9.5, 8.0, 14.2], look: [0, 0.4, 0] },
  // 03 Evidence verification
  { pos: [2.4, 4.4, 12.4], look: [0, 0.8, 0] },
  // 04 Client clarification
  { pos: [9.2, 4.0, 12.8], look: [0, 1.1, 0] },
  // 05 Approved project scope
  { pos: [12.0, 6.6, 15.2], look: [1.2, 0.7, 0.2] },
];

function sampleCamera(t: number, outPos: Vector3, outLook: Vector3) {
  const scaled = MathUtils.clamp(t, 0, 1) * (CAMERA_WAYPOINTS.length - 1);
  const idx = Math.min(CAMERA_WAYPOINTS.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  const eased = localT * localT * (3 - 2 * localT);
  const a = CAMERA_WAYPOINTS[idx];
  const b = CAMERA_WAYPOINTS[idx + 1];
  outPos.set(
    MathUtils.lerp(a.pos[0], b.pos[0], eased),
    MathUtils.lerp(a.pos[1], b.pos[1], eased),
    MathUtils.lerp(a.pos[2], b.pos[2], eased)
  );
  outLook.set(
    MathUtils.lerp(a.look[0], b.look[0], eased),
    MathUtils.lerp(a.look[1], b.look[1], eased),
    MathUtils.lerp(a.look[2], b.look[2], eased)
  );
}

function ScrollWorld({ progressRef, reducedMotion }: ScrollStory3DSceneProps) {
  const { camera, pointer } = useThree();
  const nodes = useMemo(buildNodes, []);

  const worldGroup = useRef<Group>(null);
  const hubCore = useRef<Group>(null);
  const lockGroup = useRef<Group>(null);
  const lockRingMat = useRef<MeshStandardMaterial>(null);
  const intruderRef = useRef<Group>(null);
  const nodeRefs = useRef<(Group | null)[]>([]);
  const nodeMatRefs = useRef<(MeshStandardMaterial | null)[]>([]);
  const arcGroupRef = useRef<Group>(null);

  const targetCamPos = useMemo(() => new Vector3(), []);
  const targetLook = useMemo(() => new Vector3(), []);
  const currentLook = useMemo(() => new Vector3(0, 0.7, 0), []);
  const tmpColorA = useMemo(() => new Color(), []);
  const tmpColorB = useMemo(() => new Color(), []);

  // Reusable geometries & materials shared across all 12 monoliths for low GPU draw overhead
  const shared = useMemo(() => {
    const bodyTall = new BoxGeometry(1.38, 1.5, 0.74);
    const bodyShort = new BoxGeometry(1.38, 1.0, 0.74);
    const capGeo = new BoxGeometry(1.4, 0.14, 0.76);
    const plinthGeo = new BoxGeometry(1.44, 0.08, 0.82);
    const bodyMat = new MeshStandardMaterial({ color: '#273236', metalness: 0.35, roughness: 0.52 });
    const plinthMat = new MeshStandardMaterial({ color: '#151C1F', metalness: 0.4, roughness: 0.5 });
    return { bodyTall, bodyShort, capGeo, plinthGeo, bodyMat, plinthMat };
  }, []);

  useEffect(() => {
    return () => {
      shared.bodyTall.dispose();
      shared.bodyShort.dispose();
      shared.capGeo.dispose();
      shared.plinthGeo.dispose();
      shared.bodyMat.dispose();
      shared.plinthMat.dispose();
    };
  }, [shared]);

  // Precompute architectural curved arcs from central hub to each ordered node
  const arcs = useMemo(() => {
    const hub = new Vector3(0, 1.75, 0);
    return nodes.map((n) => {
      const end = new Vector3(n.orderedPos[0], n.orderedPos[1] + n.height * 0.42, n.orderedPos[2]);
      const mid = hub.clone().add(end).multiplyScalar(0.5);
      mid.y += 2.0;
      const curve = new QuadraticBezierCurve3(hub, mid, end);
      return curve.getPoints(20).map((p) => [p.x, p.y, p.z] as [number, number, number]);
    });
  }, [nodes]);

  useFrame((_, delta) => {
    const p = progressRef.current;

    // Stage interpolation factors aligned to 01..05 chapters
    const organizeT = smoothstep(0.08, 0.34, p); // 01 -> 02 Extraction
    const connectT = smoothstep(0.34, 0.56, p);  // 02 -> 03 Evidence
    const clarifyT = smoothstep(0.56, 0.78, p);  // 03 -> 04 Clarification
    const approveT = smoothstep(0.76, 0.98, p);  // 04 -> 05 Approved baseline + ScopeGuard

    // 1. Controlled camera flight + subtle pointer tilt
    sampleCamera(p, targetCamPos, targetLook);
    if (!reducedMotion) {
      targetCamPos.x += pointer.x * 0.75;
      targetCamPos.y += pointer.y * 0.4;
    }
    const damp = reducedMotion ? 1 : 1 - Math.exp(-5.0 * delta);
    camera.position.lerp(targetCamPos, damp);
    currentLook.lerp(targetLook, damp);
    camera.lookAt(currentLook);

    if (worldGroup.current) {
      const targetRotY = p * Math.PI * 0.42;
      worldGroup.current.rotation.y = MathUtils.lerp(worldGroup.current.rotation.y, targetRotY, damp);
    }

    // 2. Restrained central Hub rotation tied to scroll state
    if (hubCore.current) {
      hubCore.current.rotation.y = MathUtils.lerp(hubCore.current.rotation.y, p * Math.PI * 1.2, damp);
    }

    // 3. Deterministic requirement monolith positioning & status colour transition
    for (let i = 0; i < nodes.length; i += 1) {
      const spec = nodes[i];
      const grp = nodeRefs.current[i];
      if (grp) {
        grp.position.set(
          MathUtils.lerp(spec.chaosPos[0], spec.orderedPos[0], organizeT),
          MathUtils.lerp(spec.chaosPos[1], spec.orderedPos[1], organizeT),
          MathUtils.lerp(spec.chaosPos[2], spec.orderedPos[2], organizeT)
        );
        grp.rotation.set(
          MathUtils.lerp(spec.chaosRot[0], 0, organizeT),
          MathUtils.lerp(spec.chaosRot[1], Math.atan2(spec.orderedPos[0], spec.orderedPos[2]), organizeT),
          MathUtils.lerp(spec.chaosRot[2], 0, organizeT)
        );
      }

      const mat = nodeMatRefs.current[i];
      if (mat) {
        tmpColorA.set(spec.baseColor);
        tmpColorB.set(spec.morphsToConfirmed ? spec.confirmedColor : spec.baseColor);
        mat.color.copy(tmpColorA).lerp(tmpColorB, clarifyT);
        mat.emissive.copy(mat.color);
        mat.emissiveIntensity = 0.14 + connectT * 0.12 + clarifyT * 0.08;
      }
    }

    // 4. Reveal structural evidence arcs cleanly during chapter 03+
    if (arcGroupRef.current) {
      arcGroupRef.current.visible = connectT > 0.05;
    }

    // 5. Descending brass Baseline Lock Perimeter Ring (Chapter 04 & 05)
    if (lockGroup.current) {
      lockGroup.current.visible = clarifyT > 0.02;
      lockGroup.current.position.y = MathUtils.lerp(8.0, 0.55, clarifyT);
      lockGroup.current.scale.setScalar(MathUtils.lerp(1.25, 1, clarifyT));
    }
    if (lockRingMat.current) {
      lockRingMat.current.opacity = clarifyT * 0.85;
    }

    // 6. Out-of-Scope boundary prism halted cleanly outside the approved baseline ring
    if (intruderRef.current) {
      intruderRef.current.visible = approveT > 0.04;
      const approach = smoothstep(0, 0.6, approveT);
      const halt = smoothstep(0.6, 1.0, approveT);
      const ix = MathUtils.lerp(16.0, 10.7, approach) + halt * 0.9;
      const iy = 2.0 - approach * 0.6 + halt * 0.4;
      const iz = MathUtils.lerp(-4.2, 1.6, approach) + halt * 1.1;
      intruderRef.current.position.set(ix, iy, iz);
    }
  });

  return (
    <>
      <color attach="background" args={['#101517']} />
      <fog attach="fog" args={['#101517', 28, 72]} />

      {/* Restrained Architectural Studio Lighting */}
      <hemisphereLight args={['#D7E6E3', '#141B1D', 0.95]} />
      <ambientLight intensity={0.55} color="#E6ECEA" />
      <directionalLight position={[14, 20, 14]} intensity={1.35} color="#FFF4E4" />
      <directionalLight position={[-14, 10, -10]} intensity={0.7} color="#9BB9E4" />

      <group ref={worldGroup}>
        {/* Architectural Blueprint Floor */}
        <group position={[0, -2.8, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
            <planeGeometry args={[110, 110]} />
            <meshStandardMaterial color="#0E1315" roughness={0.94} metalness={0.05} />
          </mesh>
          <gridHelper args={[84, 42, '#243033', '#172022']} />
          {[5.6, 8.2, 9.8].map((r, idx) => (
            <mesh key={r} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
              <ringGeometry args={[r - 0.03, r + 0.03, 72]} />
              <meshBasicMaterial
                color={idx === 2 ? '#6D94CC' : '#2C4246'}
                transparent
                opacity={idx === 2 ? 0.36 : 0.25}
              />
            </mesh>
          ))}
        </group>

        {/* Central Architectural Project Hub */}
        <group position={[0, 0, 0]}>
          <mesh position={[0, -2.55, 0]}>
            <cylinderGeometry args={[2.1, 2.5, 0.42, 32]} />
            <meshStandardMaterial color="#1A2124" metalness={0.45} roughness={0.42} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -2.32, 0]}>
            <torusGeometry args={[2.18, 0.035, 10, 56]} />
            <meshStandardMaterial color="#14A392" roughness={0.35} metalness={0.55} />
          </mesh>

          <group ref={hubCore} position={[0, 1.75, 0]}>
            <mesh>
              <octahedronGeometry args={[1.25, 0]} />
              <meshStandardMaterial
                color="#1B2629"
                metalness={0.55}
                roughness={0.32}
                emissive="#0F766E"
                emissiveIntensity={0.18}
              />
            </mesh>
            <mesh>
              <octahedronGeometry args={[1.34, 0]} />
              <meshBasicMaterial color="#6D94CC" wireframe transparent opacity={0.38} />
            </mesh>
          </group>
        </group>

        {/* 12 Requirement Monoliths (shared reusable geometry & matte graphite material) */}
        {nodes.map((spec, idx) => (
          <group
            key={spec.id}
            ref={(el) => {
              nodeRefs.current[idx] = el;
            }}
            position={spec.chaosPos}
            rotation={spec.chaosRot}
          >
            <mesh
              geometry={spec.height > 1.2 ? shared.bodyTall : shared.bodyShort}
              material={shared.bodyMat}
            />
            <mesh geometry={shared.capGeo} position={[0, spec.height / 2 + 0.08, 0]}>
              <meshStandardMaterial
                ref={(el) => {
                  nodeMatRefs.current[idx] = el;
                }}
                color={spec.baseColor}
                emissive={spec.baseColor}
                emissiveIntensity={0.2}
                roughness={0.35}
                metalness={0.25}
              />
            </mesh>
            <mesh
              geometry={shared.plinthGeo}
              material={shared.plinthMat}
              position={[0, -spec.height / 2 - 0.08, 0]}
            />
          </group>
        ))}

        {/* Clean Structural Verification Arcs (no decorative floating orbs) */}
        <group ref={arcGroupRef} visible={false}>
          {arcs.map((points, idx) => (
            <Line
              key={`arc:${idx}`}
              points={points}
              color={idx % 2 === 0 ? '#14A392' : '#6D94CC'}
              lineWidth={1.5}
              transparent
              opacity={0.55}
            />
          ))}
        </group>

        {/* Restrained Baseline Lock Perimeter Ring */}
        <group ref={lockGroup} visible={false} position={[0, 8.0, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[9.8, 0.075, 14, 84]} />
            <meshStandardMaterial
              ref={lockRingMat}
              color="#14A392"
              emissive="#14A392"
              emissiveIntensity={0.22}
              roughness={0.35}
              metalness={0.55}
              transparent
              opacity={0}
            />
          </mesh>
        </group>

        {/* Out-of-Scope Boundary Marker halted outside locked baseline */}
        <group ref={intruderRef} visible={false} position={[16.0, 2.0, -4.2]}>
          <mesh>
            <boxGeometry args={[1.05, 1.05, 1.05]} />
            <meshStandardMaterial
              color="#B84B48"
              emissive="#B84B48"
              emissiveIntensity={0.25}
              metalness={0.3}
              roughness={0.4}
            />
          </mesh>
        </group>
      </group>
    </>
  );
}

export function ScrollStory3DScene(props: ScrollStory3DSceneProps) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    setIsMobile(window.innerWidth < 768);
  }, []);

  return (
    <Canvas
      dpr={isMobile ? [1, 1.35] : [1, 1.75]}
      camera={{ fov: 42, position: [11, 7.2, 16.8], near: 0.1, far: 140 }}
      gl={{ antialias: !isMobile, powerPreference: 'high-performance' }}
    >
      <ScrollWorld {...props} />
    </Canvas>
  );
}
