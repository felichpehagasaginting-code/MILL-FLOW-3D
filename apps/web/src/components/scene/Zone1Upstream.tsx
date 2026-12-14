import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { liveClock } from '../../domain/liveClock';
import { evaluateTruckCycle } from '../../domain/truckCycle';
import { useMillStore } from '../../store/useMillStore';
import { getMillTextures } from '../../utils/proceduralTextures';
import { InteractiveAsset } from './InteractiveAsset';

const FALLING_BUNCH_COUNT = 16;
const CONVEYOR_BUNCH_COUNT = 8;

/**
 * Offscreen 2D canvas LED board for Weighbridge #1 showing real-time scale weight (e.g. "24.6 t")
 * directly inside the 3D scene without overlapping HTML overlays.
 */
function WeighbridgeLedBoard() {
  const displayRef = useRef<{
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D | null;
    texture: THREE.CanvasTexture;
    lastKey: string;
  } | null>(null);

  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => {
    const canvas = texture.image as HTMLCanvasElement;
    displayRef.current = {
      canvas,
      ctx: canvas.getContext('2d'),
      texture,
      lastKey: '',
    };
    return () => {
      displayRef.current = null;
      texture.dispose();
    };
  }, [texture]);

  useFrame(() => {
    const board = displayRef.current;
    if (!board || !board.ctx) {
      return;
    }
    const frame = evaluateTruckCycle(liveClock.truckElapsedSec);
    const weightStr = `${frame.weighbridgeTons.toFixed(1)} t`;
    const statusText =
      frame.phase === 'WEIGHING'
        ? frame.barrierOpen > 0.2
          ? 'LOLOS · JALAN'
          : 'MENIMBANG TBS'
        : frame.weighbridgeTons > 0.5
          ? 'SENSOR AKTIF'
          : 'SIAP TIMBANG';
    const key = `${weightStr}|${statusText}`;
    if (key === board.lastKey) {
      return;
    }
    board.lastKey = key;

    const { ctx, canvas } = board;
    ctx.fillStyle = '#090E14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#2B3B4E';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

    ctx.fillStyle = frame.phase === 'WEIGHING' && frame.barrierOpen > 0.2 ? '#2BB673' : '#F5B731';
    ctx.font = 'bold 42px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(weightStr, canvas.width / 2, 42);

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(statusText, canvas.width / 2, 76);

    board.texture.needsUpdate = true;
  });

  return (
    <group position={[0.4, 3.35, -2.32]}>
      <mesh castShadow>
        <boxGeometry args={[2.3, 0.9, 0.16]} />
        <meshStandardMaterial color="#18212C" roughness={0.6} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.09]}>
        <planeGeometry args={[2.12, 0.76]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </group>
  );
}

/**
 * Animated FFB Haul Truck that drives onto Weighbridge #1, pauses to weigh, backs up to
 * the Loading Ramp dock, tilts its hydraulic dump bed, pours 3D TBS bunches into the hopper,
 * lowers the bed, and departs along the mill access road.
 */
function AnimatedFfbTruck({
  isNight,
  reducedMotion,
}: {
  isNight: boolean;
  reducedMotion: boolean;
}) {
  const textures = getMillTextures();
  const rootRef = useRef<THREE.Group | null>(null);
  const bedPivotRef = useRef<THREE.Group | null>(null);
  const tailgatePivotRef = useRef<THREE.Group | null>(null);
  const cargoMeshRef = useRef<THREE.Mesh | null>(null);
  const pistonRef = useRef<THREE.Mesh | null>(null);
  const wheelRefs = useRef<(THREE.Group | null)[]>([]);
  const brakeMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const beaconMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const fallingInstRef = useRef<THREE.InstancedMesh | null>(null);
  const tempObjRef = useRef(new THREE.Object3D());

  const wheelAngleRef = useRef(0);

  const bunchGeo = useMemo(() => new THREE.DodecahedronGeometry(0.32, 0), []);
  const bunchMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.tbsFruitMap,
        bumpMap: textures.tbsFruitBump,
        bumpScale: 0.08,
        roughness: 0.88,
        metalness: 0.04,
      }),
    [textures],
  );

  useEffect(() => {
    return () => {
      bunchGeo.dispose();
      bunchMat.dispose();
    };
  }, [bunchGeo, bunchMat]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const state = useMillStore.getState();
    const frame = evaluateTruckCycle(liveClock.truckElapsedSec);

    if (rootRef.current) {
      rootRef.current.position.set(frame.x, 0.24, frame.z);
      rootRef.current.rotation.y = frame.yaw;
    }

    // Rotate dump bed around rear hinge pivot (+Z raises front cab-side upward)
    if (bedPivotRef.current) {
      bedPivotRef.current.rotation.z = frame.bedTiltRad;
    }

    // Open rear tailgate flap outward as TBS slides out
    if (tailgatePivotRef.current) {
      tailgatePivotRef.current.rotation.z = -frame.tailgateRad;
    }

    // Extend telescoping hydraulic hoist cylinder directly into the tilted bed underside
    if (pistonRef.current) {
      const ext = 0.45 + frame.bedTiltRad * 2.55;
      pistonRef.current.scale.set(1, ext, 1);
      pistonRef.current.position.set(-0.95, 0.68 + ext * 0.46, 0);
      pistonRef.current.rotation.z = frame.bedTiltRad * 0.32;
    }

    // Shrink & slide TBS cargo inside truck bed smoothly during dumping
    if (cargoMeshRef.current) {
      const fill = frame.cargoFill;
      cargoMeshRef.current.visible = fill > 0.03;
      cargoMeshRef.current.scale.set(0.35 + fill * 0.65, 0.25 + fill * 0.75, 1);
      cargoMeshRef.current.position.x = 1.95 - (1 - fill) * 1.15;
      cargoMeshRef.current.position.y = 0.72 + fill * 0.42;
    }

    // Spin wheels proportionally to travel speed
    if (!state.isPaused && !reducedMotion) {
      wheelAngleRef.current -= frame.wheelSpeed * dt;
    }
    for (const wheel of wheelRefs.current) {
      if (wheel) {
        wheel.rotation.z = wheelAngleRef.current;
      }
    }

    // Brake lights
    if (brakeMatRef.current) {
      brakeMatRef.current.emissiveIntensity = frame.brakeLightsOn ? 2.4 : isNight ? 0.65 : 0.12;
    }

    // Roof amber safety beacon flashes when weighing, reversing, or dumping
    if (beaconMatRef.current) {
      const active =
        frame.phase === 'WEIGHING' ||
        frame.reverseWarningOn ||
        frame.phase === 'DUMPING' ||
        isNight;
      const pulse = reducedMotion ? 0.8 : 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 8.0);
      beaconMatRef.current.emissiveIntensity = active ? 0.6 + pulse * 2.2 : 0.08;
    }

    // Animate falling 3D TBS fruit bunches pouring from rear tailgate in 1 InstancedMesh draw call
    const inst = fallingInstRef.current;
    if (inst) {
      const isPouring =
        state.graphics.particles &&
        frame.phase === 'DUMPING' &&
        frame.dumpProgress > 0.02 &&
        frame.dumpProgress < 0.98;
      inst.visible = isPouring;
      if (isPouring) {
        const dummy = tempObjRef.current;
        for (let i = 0; i < FALLING_BUNCH_COUNT; i += 1) {
          const phaseOffset = i / FALLING_BUNCH_COUNT;
          const u = (clock.getElapsedTime() * 1.45 + phaseOffset) % 1;
          const spreadZ = (((i * 37) % 11) / 10 - 0.5) * 1.55;
          const vx = -2.8 - (i % 3) * 0.45;
          dummy.position.set(
            -3.05 + vx * u,
            1.45 + u * 0.25 - 2.65 * u * u,
            spreadZ * (0.65 + u * 0.55),
          );
          dummy.rotation.set(u * 5 + i, u * 4, u * 3);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
      }
    }
  });

  const wheelPositions = [-2.25, -1.05, 2.05] as const;

  return (
    <group ref={rootRef} name="animated_ffb_truck" position={[-39, 0.24, 8]}>
      {/* Steel ladder chassis frame */}
      <mesh position={[0, 0.62, 0]} castShadow receiveShadow>
        <boxGeometry args={[6.4, 0.3, 1.95]} />
        <meshStandardMaterial color="#1E293B" roughness={0.65} metalness={0.6} />
      </mesh>

      {/* Cab assembly (front +X side) */}
      <group position={[2.28, 0.78, 0]}>
        <mesh position={[0, 0.82, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.75, 1.58, 2.08]} />
          <meshStandardMaterial color="#D97706" roughness={0.4} metalness={0.32} />
        </mesh>
        {/* Cab roof & safety amber strobe beacon */}
        <mesh position={[-0.08, 1.66, 0]} castShadow>
          <boxGeometry args={[1.55, 0.14, 1.96]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.45} metalness={0.25} />
        </mesh>
        <mesh position={[0.1, 1.84, 0]}>
          <cylinderGeometry args={[0.12, 0.14, 0.22, 12]} />
          <meshStandardMaterial
            ref={beaconMatRef}
            color="#F59E0B"
            emissive="#F59E0B"
            emissiveIntensity={1.2}
          />
        </mesh>
        {/* Tinted windshield */}
        <mesh position={[0.89, 1.02, 0]}>
          <boxGeometry args={[0.04, 0.68, 1.76]} />
          <meshStandardMaterial color="#0F172A" roughness={0.18} metalness={0.85} />
        </mesh>
        {/* Front bumper & radiator grille */}
        <mesh position={[0.92, 0.18, 0]} castShadow>
          <boxGeometry args={[0.2, 0.34, 2.16]} />
          <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.7} />
        </mesh>
        {/* Headlights — illuminate brightly at night */}
        {[-0.72, 0.72].map((hz) => (
          <group key={hz} position={[0.95, 0.36, hz]}>
            <mesh>
              <boxGeometry args={[0.08, 0.18, 0.28]} />
              <meshStandardMaterial
                color={isNight ? '#FFFBE6' : '#CBD5E1'}
                emissive={isNight ? '#FFF1C2' : '#000000'}
                emissiveIntensity={isNight ? 3.2 : 0}
              />
            </mesh>
            {isNight && (
              <mesh position={[2.2, -0.25, 0]} rotation={[0, 0, -Math.PI / 2 + 0.12]}>
                <coneGeometry args={[0.95, 4.4, 12, 1, true]} />
                <meshBasicMaterial
                  color="#FFF2C6"
                  transparent
                  opacity={0.1}
                  depthWrite={false}
                  side={2}
                />
              </mesh>
            )}
          </group>
        ))}
      </group>

      {/* Rear brake / tail lights on chassis rear */}
      {[-0.78, 0.78].map((tz) => (
        <mesh key={tz} position={[-3.22, 0.66, tz]}>
          <boxGeometry args={[0.08, 0.16, 0.26]} />
          <meshStandardMaterial
            ref={tz > 0 ? brakeMatRef : undefined}
            color="#E5484D"
            emissive="#E5484D"
            emissiveIntensity={0.8}
          />
        </mesh>
      ))}

      {/* Telescoping hydraulic lift cylinder */}
      <mesh ref={pistonRef} position={[-0.95, 0.9, 0]}>
        <cylinderGeometry args={[0.1, 0.14, 1, 12]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.22} metalness={0.9} />
      </mesh>

      {/* Tilting hydraulic dump bed pivoted at rear hinge (-2.95, 0.84, 0) */}
      <group ref={bedPivotRef} position={[-2.95, 0.84, 0]}>
        {/* Steel bed floor */}
        <mesh position={[2.0, 0.08, 0]} castShadow receiveShadow>
          <boxGeometry args={[4.25, 0.16, 2.18]} />
          <meshStandardMaterial
            map={textures.steelPlateMap}
            roughness={0.58}
            metalness={0.55}
          />
        </mesh>
        {/* Front headboard */}
        <mesh position={[4.06, 0.78, 0]} castShadow>
          <boxGeometry args={[0.14, 1.4, 2.18]} />
          <meshStandardMaterial color="#3B495C" roughness={0.55} metalness={0.55} />
        </mesh>
        {/* Left & Right dump sidewalls with corrugated ribs */}
        {[-1.04, 1.04].map((sz) => (
          <mesh key={sz} position={[2.0, 0.76, sz]} castShadow receiveShadow>
            <boxGeometry args={[4.2, 1.32, 0.12]} />
            <meshStandardMaterial
              map={textures.corrugatedMap}
              bumpMap={textures.corrugatedBump}
              bumpScale={0.04}
              color="#526275"
              roughness={0.52}
              metalness={0.55}
            />
          </mesh>
        ))}

        {/* Swinging rear tailgate pivoted at top-rear lip */}
        <group ref={tailgatePivotRef} position={[-0.08, 1.36, 0]}>
          <mesh position={[0, -0.62, 0]} castShadow>
            <boxGeometry args={[0.12, 1.24, 2.12]} />
            <meshStandardMaterial map={textures.hazardMap} roughness={0.55} />
          </mesh>
        </group>

        {/* Textured Fresh Fruit Bunch (TBS) cargo mound inside bed */}
        <mesh ref={cargoMeshRef} position={[1.95, 1.14, 0]} castShadow>
          <boxGeometry args={[3.75, 0.92, 1.88]} />
          <meshStandardMaterial
            map={textures.tbsFruitMap}
            bumpMap={textures.tbsFruitBump}
            bumpScale={0.12}
            roughness={0.9}
            metalness={0.04}
          />
        </mesh>
      </group>

      {/* Falling 3D TBS bunches pouring out during DUMPING phase (1 draw call via InstancedMesh) */}
      <instancedMesh
        ref={fallingInstRef}
        args={[bunchGeo, bunchMat, FALLING_BUNCH_COUNT]}
        visible={false}
      />

      {/* Rotating rubber tires + steel rims */}
      {wheelPositions.map((wx, idx) => (
        <group
          key={wx}
          ref={(el) => {
            wheelRefs.current[idx] = el;
          }}
          position={[wx, 0.42, 0]}
        >
          {[-1.02, 1.02].map((wz) => (
            <group key={wz} position={[0, 0, wz]} rotation={[Math.PI / 2, 0, 0]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.42, 0.42, 0.3, 18]} />
                <meshStandardMaterial color="#151A21" roughness={0.92} />
              </mesh>
              {/* Wheel hub spokes so spin is visibly unmistakable */}
              <mesh>
                <boxGeometry args={[0.46, 0.32, 0.14]} />
                <meshStandardMaterial color="#94A3B8" roughness={0.4} metalness={0.75} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

const QUEUE_TRUCK_X = [-52, -61.5, -71] as const;
const QUEUE_CAB_COLORS = ['#CBD5E1', '#F59E0B', '#60A5FA'] as const;

/**
 * Dynamic multi-truck queue on the west entry road reacting to `weighbridge_01.queue_trucks`
 * and `graphics.maxQueuedTrucks`, with all queued tires instanced into 1 draw call.
 */
function QueuedFfbTrucks({ isNight }: { isNight: boolean }) {
  const queueTrucks = useMillStore(
    (state) => state.tick.assets.weighbridge_01?.queue_trucks ?? 2,
  );
  const maxQueued = useMillStore((state) => state.graphics.maxQueuedTrucks);
  const shadows = useMillStore((state) => state.graphics.shadows);
  const textures = getMillTextures();

  const visibleCount = Math.max(1, Math.min(maxQueued, queueTrucks));
  const tireInstRef = useRef<THREE.InstancedMesh | null>(null);
  const tireGeo = useMemo(() => new THREE.CylinderGeometry(0.4, 0.4, 0.28, 12), []);
  const tireMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#151A21', roughness: 0.92 }), []);

  useEffect(() => {
    return () => {
      tireGeo.dispose();
      tireMat.dispose();
    };
  }, [tireGeo, tireMat]);

  useEffect(() => {
    const inst = tireInstRef.current;
    if (!inst) {
      return;
    }
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let t = 0; t < visibleCount; t += 1) {
      const tx = QUEUE_TRUCK_X[t] ?? -52;
      for (const wx of [-2.1, -1.0, 2.0]) {
        for (const wz of [-1.0, 1.0]) {
          dummy.position.set(tx + wx, 0.5, 13.8 + wz);
          dummy.rotation.set(Math.PI / 2, 0, 0);
          dummy.updateMatrix();
          inst.setMatrixAt(idx, dummy.matrix);
          idx += 1;
        }
      }
    }
    inst.count = idx;
    inst.instanceMatrix.needsUpdate = true;
  }, [visibleCount]);

  return (
    <group name="queued_ffb_trucks">
      {QUEUE_TRUCK_X.slice(0, visibleCount).map((tx, idx) => (
        <group key={tx} position={[tx, 0.1, 13.8]}>
          <mesh position={[0, 0.62, 0]} castShadow={shadows}>
            <boxGeometry args={[6.1, 0.3, 1.9]} />
            <meshStandardMaterial color="#1E293B" roughness={0.68} metalness={0.55} />
          </mesh>
          <mesh position={[2.2, 1.56, 0]} castShadow={shadows}>
            <boxGeometry args={[1.65, 1.5, 2.0]} />
            <meshStandardMaterial
              color={QUEUE_CAB_COLORS[idx] ?? '#CBD5E1'}
              roughness={0.45}
              metalness={0.3}
            />
          </mesh>
          <mesh position={[3.04, 1.72, 0]}>
            <boxGeometry args={[0.04, 0.62, 1.7]} />
            <meshStandardMaterial color="#0F172A" roughness={0.2} metalness={0.85} />
          </mesh>
          <mesh position={[-1.0, 1.48, 0]} castShadow={shadows}>
            <boxGeometry args={[4.1, 1.32, 2.1]} />
            <meshStandardMaterial
              map={textures.corrugatedMap}
              color="#475569"
              roughness={0.55}
              metalness={0.5}
            />
          </mesh>
          <mesh position={[-1.0, 2.22, 0]}>
            <boxGeometry args={[3.75, 0.55, 1.85]} />
            <meshStandardMaterial
              map={textures.tbsFruitMap}
              bumpMap={textures.tbsFruitBump}
              bumpScale={0.1}
              roughness={0.9}
            />
          </mesh>
          {[-0.68, 0.68].map((hz) => (
            <mesh key={hz} position={[3.06, 1.12, hz]}>
              <boxGeometry args={[0.08, 0.16, 0.24]} />
              <meshStandardMaterial
                color={isNight ? '#FFF8DB' : '#CBD5E1'}
                emissive={isNight ? '#FFE6A0' : '#000000'}
                emissiveIntensity={isNight ? 2.4 : 0}
              />
            </mesh>
          ))}
        </group>
      ))}
      <instancedMesh ref={tireInstRef} args={[tireGeo, tireMat, QUEUE_TRUCK_X.length * 6]} />
    </group>
  );
}

/** TBS fruit bunches riding continuously up the inclined scraper conveyor in 1 InstancedMesh draw call. */
function ConveyorTbsStream({
  reducedMotion,
  unripeBatch,
}: {
  reducedMotion: boolean;
  unripeBatch: boolean;
}) {
  const textures = getMillTextures();
  const instRef = useRef<THREE.InstancedMesh | null>(null);
  const dummyRef = useRef(new THREE.Object3D());
  const geo = useMemo(() => new THREE.DodecahedronGeometry(0.3, 0), []);
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: unripeBatch ? textures.tbsUnripeMap : textures.tbsFruitMap,
        bumpMap: textures.tbsFruitBump,
        bumpScale: 0.08,
        roughness: 0.9,
      }),
    [textures, unripeBatch],
  );

  useEffect(() => {
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);

  useFrame(({ clock }) => {
    const inst = instRef.current;
    if (!inst) {
      return;
    }
    const state = useMillStore.getState();
    const speed = state.isPaused || reducedMotion ? 0 : 0.26;
    const t = clock.getElapsedTime() * speed;
    const dummy = dummyRef.current;
    for (let i = 0; i < CONVEYOR_BUNCH_COUNT; i += 1) {
      const p = (t + i / CONVEYOR_BUNCH_COUNT) % 1;
      const localX = -3.4 + p * 6.8;
      const localY = 0.26 + localX * 0.14;
      const offsetZ = ((i % 2) * 2 - 1) * 0.24;
      dummy.position.set(localX, localY, offsetZ);
      dummy.rotation.set(i * 0.5, i * 0.8, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <group position={[6.5, 2.38, 0]}>
      <instancedMesh ref={instRef} args={[geo, mat, CONVEYOR_BUNCH_COUNT]} />
    </group>
  );
}

export function Zone1Upstream({ reducedMotion }: { reducedMotion: boolean }) {
  const lightingMode = useMillStore((state) => state.lightingMode);
  const unripeBatch = useMillStore(
    (state) =>
      state.activeChaos.includes('LOW_GRADE_TBS') ||
      (state.tick.assets.loading_ramp_01?.unripe_pct ?? 0) >= 10,
  );
  const isNight = lightingMode === 'night';
  const textures = getMillTextures();
  const activeFruitMap = unripeBatch ? textures.tbsUnripeMap : textures.tbsFruitMap;

  const barrierArmRef = useRef<THREE.Group | null>(null);
  const rampPileRef = useRef<THREE.Mesh | null>(null);

  useFrame(() => {
    const frame = evaluateTruckCycle(liveClock.truckElapsedSec);

    if (barrierArmRef.current) {
      // Arm extends along -Z; rotating around -X lifts the barrier cleanly skyward
      barrierArmRef.current.rotation.x = -frame.barrierOpen * 1.42;
    }

    if (rampPileRef.current) {
      // Fresh dumped TBS heap visibly rises as the truck pours fruit into the hopper
      const swell =
        frame.phase === 'DUMPING'
          ? 0.55 + frame.dumpProgress * 0.65
          : frame.phase === 'LOWERING'
            ? 1.15
            : 0.75;
      rampPileRef.current.scale.set(1, swell, 1);
    }
  });

  return (
    <group name="zone_1_upstream">
      {/* Weighbridge #1 Station */}
      <InteractiveAsset
        assetId="weighbridge_01"
        position={[-39, 0, 8]}
        ringRadius={4.9}
        labelHeight={5.0}
      >
        {/* Textured heavy steel weighbridge platform */}
        <mesh position={[0, 0.18, 0]} castShadow receiveShadow>
          <boxGeometry args={[8.8, 0.26, 3.6]} />
          <meshStandardMaterial
            map={textures.steelPlateMap}
            bumpMap={textures.steelPlateBump}
            bumpScale={0.04}
            color="#5C6C7E"
            roughness={0.58}
            metalness={0.55}
          />
        </mesh>
        {/* Concrete approach & exit ramps */}
        <mesh position={[-5.1, 0.12, 0]} rotation={[0, 0, 0.12]} receiveShadow>
          <boxGeometry args={[1.8, 0.16, 3.6]} />
          <meshStandardMaterial map={textures.concreteMap} roughness={0.88} />
        </mesh>
        <mesh position={[5.1, 0.12, 0]} rotation={[0, 0, -0.12]} receiveShadow>
          <boxGeometry args={[1.8, 0.16, 3.6]} />
          <meshStandardMaterial map={textures.concreteMap} roughness={0.88} />
        </mesh>
        {/* Hazard chevron safety curbs */}
        <mesh position={[0, 0.36, 1.74]}>
          <boxGeometry args={[8.6, 0.14, 0.18]} />
          <meshStandardMaterial map={textures.hazardMap} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.36, -1.74]}>
          <boxGeometry args={[8.6, 0.14, 0.18]} />
          <meshStandardMaterial map={textures.hazardMap} roughness={0.5} />
        </mesh>

        {/* Automatic Exit Barrier Gate */}
        <group position={[4.55, 0.1, 2.05]}>
          <mesh position={[0, 0.65, 0]} castShadow>
            <boxGeometry args={[0.42, 1.3, 0.42]} />
            <meshStandardMaterial color="#D97706" roughness={0.45} metalness={0.4} />
          </mesh>
          <group ref={barrierArmRef} position={[0, 1.05, -0.15]}>
            <mesh position={[0, 0, -1.85]} rotation={[0, Math.PI / 2, 0]} castShadow>
              <boxGeometry args={[3.7, 0.12, 0.12]} />
              <meshStandardMaterial map={textures.hazardMap} roughness={0.45} />
            </mesh>
          </group>
        </group>

        {/* Weighbridge Operator Cabin + Live Digital LED Weight Board */}
        <group position={[0.4, 0.1, -3.6]}>
          <mesh position={[0, 1.35, 0]} castShadow receiveShadow>
            <boxGeometry args={[3.4, 2.5, 2.3]} />
            <meshStandardMaterial
              map={textures.corrugatedMap}
              bumpMap={textures.corrugatedBump}
              bumpScale={0.03}
              color="#47586B"
              roughness={0.62}
              metalness={0.35}
            />
          </mesh>
          <mesh position={[0, 2.68, 0]} castShadow>
            <boxGeometry args={[3.8, 0.18, 2.7]} />
            <meshStandardMaterial
              map={textures.corrugatedMap}
              color="#64748B"
              roughness={0.48}
              metalness={0.55}
            />
          </mesh>
          {/* Illuminated operator office window */}
          <mesh position={[0, 1.6, 1.17]}>
            <planeGeometry args={[2.2, 0.88]} />
            <meshStandardMaterial
              color={isNight ? '#FFEAB8' : '#7CC4FA'}
              emissive={isNight ? '#F5B731' : '#3B82F6'}
              emissiveIntensity={isNight ? 1.45 : 0.22}
              roughness={0.2}
            />
          </mesh>
        </group>

        <WeighbridgeLedBoard />
      </InteractiveAsset>

      {/* Moving Real-Life FFB Delivery Truck (Weigh -> Dump TBS -> Depart Loop) */}
      <AnimatedFfbTruck isNight={isNight} reducedMotion={reducedMotion} />

      {/* Dynamic Multi-Truck Queue waiting at the west entrance lane */}
      <QueuedFfbTrucks isNight={isNight} />

      {/* Loading Ramp Station (12-bay inclined steel hopper + unloading dock + live scraper conveyor) */}
      <InteractiveAsset
        assetId="loading_ramp_01"
        position={[-27.5, 0, -2]}
        ringRadius={6.5}
        labelHeight={6.8}
      >
        {/* Heavy concrete foundation piers */}
        {[-3.4, 0, 3.4].map((pz) => (
          <mesh key={pz} position={[0, 1.2, pz]} castShadow receiveShadow>
            <boxGeometry args={[6.4, 2.4, 0.72]} />
            <meshStandardMaterial
              map={textures.concreteMap}
              bumpMap={textures.concreteBump}
              bumpScale={0.05}
              roughness={0.9}
            />
          </mesh>
        ))}

        {/* Hazard bumper stop bar at west dumping rim where truck backs up */}
        <mesh position={[-3.35, 0.45, 0]} castShadow>
          <boxGeometry args={[0.38, 0.9, 8.8]} />
          <meshStandardMaterial map={textures.hazardMap} roughness={0.55} />
        </mesh>

        {/* Inclined loading ramp hopper floor */}
        <mesh position={[0.1, 2.05, 0]} rotation={[0, 0, -0.26]} castShadow receiveShadow>
          <boxGeometry args={[6.8, 0.36, 8.6]} />
          <meshStandardMaterial
            map={textures.steelPlateMap}
            bumpMap={textures.steelPlateBump}
            bumpScale={0.04}
            color="#5A6A7C"
            roughness={0.58}
            metalness={0.55}
          />
        </mesh>

        {/* Hopper bay dividers & textured TBS fruit mounds */}
        {[-3.0, -1.0, 1.0, 3.0].map((bz) => (
          <group key={bz}>
            <mesh position={[0.1, 2.65, bz]} rotation={[0, 0, -0.26]} castShadow>
              <boxGeometry args={[6.4, 0.9, 0.18]} />
              <meshStandardMaterial
                map={textures.steelPlateMap}
                color="#64748B"
                roughness={0.52}
                metalness={0.55}
              />
            </mesh>
            <mesh position={[0.25, 2.55, bz - 0.95]} rotation={[0, 0, -0.26]} castShadow>
              <boxGeometry args={[4.4, 0.62, 1.4]} />
              <meshStandardMaterial
                map={activeFruitMap}
                bumpMap={textures.tbsFruitBump}
                bumpScale={0.11}
                roughness={0.9}
              />
            </mesh>
          </group>
        ))}

        {/* Active central receiving TBS heap that swells live as truck dumps */}
        <mesh
          ref={rampPileRef}
          position={[-1.9, 2.68, 0]}
          rotation={[0, 0, -0.26]}
          castShadow
        >
          <boxGeometry args={[2.5, 0.72, 2.2]} />
          <meshStandardMaterial
            map={activeFruitMap}
            bumpMap={textures.tbsFruitBump}
            bumpScale={0.12}
            roughness={0.9}
          />
        </mesh>

        {/* Corrugated steel canopy roof + under-canopy work lamps */}
        <mesh position={[-0.2, 5.75, 0]} rotation={[0, 0, -0.08]} castShadow>
          <boxGeometry args={[7.0, 0.18, 9.4]} />
          <meshStandardMaterial
            map={textures.corrugatedMap}
            bumpMap={textures.corrugatedBump}
            bumpScale={0.04}
            color="#58687B"
            roughness={0.48}
            metalness={0.58}
          />
        </mesh>
        {/* Under-canopy work light strips glowing at night */}
        {[-2.5, 2.5].map((lz) => (
          <mesh key={lz} position={[-0.5, 5.58, lz]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[3.2, 0.32]} />
            <meshStandardMaterial
              color={isNight ? '#FFF7DC' : '#94A3B8'}
              emissive={isNight ? '#FFE09A' : '#000000'}
              emissiveIntensity={isNight ? 2.6 : 0}
            />
          </mesh>
        ))}

        {/* Steel canopy columns */}
        {[-4.3, 4.3].map((cz) => (
          <group key={cz}>
            <mesh position={[-3.2, 2.95, cz]} castShadow>
              <boxGeometry args={[0.26, 5.9, 0.26]} />
              <meshStandardMaterial color="#738496" roughness={0.48} metalness={0.68} />
            </mesh>
            <mesh position={[2.8, 2.7, cz]} castShadow>
              <boxGeometry args={[0.26, 5.4, 0.26]} />
              <meshStandardMaterial color="#738496" roughness={0.48} metalness={0.68} />
            </mesh>
          </group>
        ))}

        {/* Enclosed scraper conveyor bridge toward Zone 2 Sterilizer feed */}
        <group position={[6.5, 2.3, 0]}>
          <mesh rotation={[0, 0, 0.14]} castShadow>
            <boxGeometry args={[7.8, 0.72, 1.48]} />
            <meshStandardMaterial
              map={textures.steelPlateMap}
              color="#475569"
              roughness={0.55}
              metalness={0.6}
            />
          </mesh>
          <mesh position={[0, 0.4, 0.76]} rotation={[0, 0, 0.14]}>
            <boxGeometry args={[7.6, 0.14, 0.06]} />
            <meshStandardMaterial map={textures.hazardMap} roughness={0.5} />
          </mesh>
        </group>

        {/* Animated TBS fruit bunches traveling up the scraper conveyor to Zone 2 */}
        <ConveyorTbsStream reducedMotion={reducedMotion} unripeBatch={unripeBatch} />
      </InteractiveAsset>
    </group>
  );
}
