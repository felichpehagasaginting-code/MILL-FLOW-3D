import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';
import { getMillTextures } from '../../utils/proceduralTextures';
import { InteractiveAsset } from './InteractiveAsset';

const STEAM_PARTICLE_COUNT = 20;

/**
 * Instanced 20-particle billowing steam vent on Sterilizer relief chimneys (1 draw call).
 * Intensifies automatically during Blowdown / Exhaust phases or STEAM_LEAK / PRESSURE_DROP faults.
 */
function SterilizerSteamPlume({
  assetId,
  reducedMotion,
}: {
  assetId: 'sterilizer_01' | 'sterilizer_02';
  reducedMotion: boolean;
}) {
  const particlesEnabled = useMillStore((state) => state.graphics.particles);
  const instRef = useRef<THREE.InstancedMesh | null>(null);
  const dummyRef = useRef(new THREE.Object3D());
  const geo = useMemo(() => new THREE.IcosahedronGeometry(0.36, 1), []);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#E6F0FA',
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);

  useFrame(({ clock }) => {
    const inst = instRef.current;
    if (!inst || !particlesEnabled) {
      return;
    }
    const state = useMillStore.getState();
    const telemetry = state.tick.assets[assetId];
    const pressure = telemetry?.pressure_bar ?? 1.5;
    const phase = telemetry?.cycle_phase ?? '';
    const hasLeakFault =
      telemetry?.status === 'CRITICAL' ||
      state.anomalies.some((a) => a.asset_id === assetId && a.anomaly_type === 'STEAM_LEAK');
    const isBlowdown =
      phase.includes('Blowdown') || phase.includes('Exhaust') || hasLeakFault;

    inst.visible = pressure > 0.85 || hasLeakFault;
    if (!inst.visible) {
      return;
    }

    const speed = state.isPaused || reducedMotion ? 0.12 : isBlowdown ? 1.15 : 0.55;
    const t = clock.getElapsedTime() * speed;
    const maxRise = isBlowdown ? 4.6 : 2.3;
    const spreadScale = isBlowdown ? 1.35 : 0.62;
    const dummy = dummyRef.current;

    for (let i = 0; i < STEAM_PARTICLE_COUNT; i += 1) {
      const p = (t + i / STEAM_PARTICLE_COUNT) % 1;
      const angle = i * 2.39996;
      const driftR = p * spreadScale * 0.75;
      const y = p * maxRise;
      const s = (0.35 + p * 1.45) * (isBlowdown ? 1.25 : 0.75) * Math.sin(p * Math.PI);
      dummy.position.set(
        2.8 + Math.cos(angle) * driftR + p * 0.55,
        4.95 + y,
        Math.sin(angle) * driftR - p * 0.3,
      );
      dummy.scale.setScalar(Math.max(0.01, s));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  if (!particlesEnabled) {
    return null;
  }

  return <instancedMesh ref={instRef} args={[geo, mat, STEAM_PARTICLE_COUNT]} />;
}

interface SterilizerVesselProps {
  assetId: 'sterilizer_01' | 'sterilizer_02';
  position: [number, number, number];
  reducedMotion: boolean;
}

function SterilizerVessel({ assetId, position, reducedMotion }: SterilizerVesselProps) {
  const textures = getMillTextures();
  const pulseRingRef = useRef<THREE.MeshStandardMaterial | null>(null);

  useFrame(({ clock }) => {
    const state = useMillStore.getState();
    const telemetry = state.tick.assets[assetId];
    const pressure = telemetry?.pressure_bar ?? 1.5;
    const normalized = Math.min(1, Math.max(0, pressure / 3.0));
    const pulse = reducedMotion
      ? 0.5
      : 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * (2.5 + normalized * 3.5));

    if (pulseRingRef.current) {
      pulseRingRef.current.emissiveIntensity = 0.25 + normalized * 1.15 + pulse * normalized * 0.45;
    }
  });

  return (
    <InteractiveAsset
      assetId={assetId}
      position={position}
      ringRadius={4.6}
      labelHeight={5.2}
    >
      {/* Concrete saddle cradles */}
      {[-3.1, 0, 3.1].map((sx) => (
        <mesh key={sx} position={[sx, 0.9, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.7, 1.8, 2.7]} />
          <meshStandardMaterial
            map={textures.concreteMap}
            bumpMap={textures.concreteBump}
            bumpScale={0.04}
            roughness={0.88}
          />
        </mesh>
      ))}

      {/* Main horizontal cylindrical autoclave shell with welded steel texture */}
      <mesh position={[0, 2.2, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[1.45, 1.45, 8.6, 28]} />
        <meshStandardMaterial
          map={textures.steelPlateMap}
          bumpMap={textures.steelPlateBump}
          bumpScale={0.04}
          color="#8697AA"
          roughness={0.44}
          metalness={0.62}
        />
      </mesh>

      {/* Insulated stainless cladding bands */}
      {[-2.4, 0, 2.4].map((bx) => (
        <mesh key={bx} position={[bx, 2.2, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[1.5, 1.5, 0.22, 28]} />
          <meshStandardMaterial color="#B8C5D4" roughness={0.28} metalness={0.8} />
        </mesh>
      ))}

      {/* Thermal / pressure indicator ring reacting live to triple-peak pressure */}
      <mesh position={[0, 2.2, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[1.52, 1.52, 0.34, 28]} />
        <meshStandardMaterial
          ref={pulseRingRef}
          color="#E5A00D"
          emissive="#E5A00D"
          emissiveIntensity={0.6}
          roughness={0.3}
          metalness={0.4}
        />
      </mesh>

      {/* Quick-opening flanged door (west & east ends) */}
      {[-4.38, 4.38].map((dx) => (
        <mesh key={dx} position={[dx, 2.2, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[1.55, 1.55, 0.24, 24]} />
          <meshStandardMaterial color="#3B495B" roughness={0.48} metalness={0.7} />
        </mesh>
      ))}

      {/* Top steam manifold dome & relief chimney */}
      <mesh position={[0, 3.85, 0]} castShadow>
        <cylinderGeometry args={[0.35, 0.4, 0.85, 16]} />
        <meshStandardMaterial color="#7B8DA0" roughness={0.45} metalness={0.7} />
      </mesh>
      <mesh position={[2.8, 4.2, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.18, 1.4, 12]} />
        <meshStandardMaterial color="#A8B8C8" roughness={0.35} metalness={0.78} />
      </mesh>
      <SterilizerSteamPlume assetId={assetId} reducedMotion={reducedMotion} />

      {/* FFB cage rail track underneath */}
      <mesh position={[0, 0.08, 0.65]}>
        <boxGeometry args={[9.6, 0.08, 0.1]} />
        <meshStandardMaterial color="#8A99AA" metalness={0.75} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.08, -0.65]}>
        <boxGeometry args={[9.6, 0.08, 0.1]} />
        <meshStandardMaterial color="#8A99AA" metalness={0.75} roughness={0.4} />
      </mesh>
    </InteractiveAsset>
  );
}

export function Zone2Process({ reducedMotion }: { reducedMotion: boolean }) {
  const textures = getMillTextures();
  const thresherDrumRef = useRef<THREE.Group | null>(null);
  const digesterTopRef = useRef<THREE.Mesh | null>(null);
  const digesterStatus = useMillStore((state) => state.tick.assets.digester_01?.status ?? 'OPTIMAL');

  useFrame((_, delta) => {
    if (reducedMotion) {
      return;
    }
    const state = useMillStore.getState();
    if (state.isPaused) {
      return;
    }
    const dt = Math.min(delta, 0.05);
    if (thresherDrumRef.current) {
      const rpm = state.tick.assets.thresher_01?.rpm ?? 23.5;
      const radPerSec = (rpm * Math.PI * 2) / 60;
      thresherDrumRef.current.rotation.y += radPerSec * dt * 0.45;
    }
    if (digesterTopRef.current) {
      const rpm = state.tick.assets.digester_01?.rpm ?? 26.0;
      digesterTopRef.current.rotation.y += ((rpm * Math.PI * 2) / 60) * dt * 0.6;
    }
  });

  const stackColor =
    digesterStatus === 'CRITICAL'
      ? '#E5484D'
      : digesterStatus === 'WARNING'
        ? '#E5A00D'
        : '#2BB673';

  return (
    <group name="zone_2_process">
      <SterilizerVessel assetId="sterilizer_01" position={[-14, 0, -5.5]} reducedMotion={reducedMotion} />
      <SterilizerVessel assetId="sterilizer_02" position={[-14, 0, 5.5]} reducedMotion={reducedMotion} />

      {/* Rotary Drum Thresher */}
      <InteractiveAsset
        assetId="thresher_01"
        position={[-3.5, 0, -4.5]}
        ringRadius={3.9}
        labelHeight={6.4}
      >
        {([
          [-2.3, -1.6],
          [2.3, -1.6],
          [-2.3, 1.6],
          [2.3, 1.6],
        ] as const).map(([gx, gz]) => (
          <mesh key={`${gx}_${gz}`} position={[gx, 2.2, gz]} castShadow>
            <boxGeometry args={[0.28, 4.4, 0.28]} />
            <meshStandardMaterial color="#475569" roughness={0.55} metalness={0.62} />
          </mesh>
        ))}
        <mesh position={[0, 2.6, 0]} castShadow receiveShadow>
          <boxGeometry args={[5.2, 0.24, 3.8]} />
          <meshStandardMaterial
            map={textures.steelPlateMap}
            color="#556578"
            roughness={0.68}
            metalness={0.45}
          />
        </mesh>

        {/* Rotating stripper drum with visible longitudinal lifter bars driven by live RPM */}
        <group position={[0, 4.1, 0]} rotation={[0, 0, Math.PI / 2]}>
          <group ref={thresherDrumRef}>
            <mesh castShadow>
              <cylinderGeometry args={[1.22, 1.22, 4.6, 14]} />
              <meshStandardMaterial
                map={textures.corrugatedMap}
                color="#8596A8"
                roughness={0.45}
                metalness={0.68}
              />
            </mesh>
            {[0, 1, 2, 3].map((barIdx) => {
              const a = (barIdx * Math.PI) / 2;
              return (
                <mesh
                  key={barIdx}
                  position={[Math.cos(a) * 1.26, 0, Math.sin(a) * 1.26]}
                  rotation={[0, -a, 0]}
                >
                  <boxGeometry args={[0.1, 4.5, 0.14]} />
                  <meshStandardMaterial color="#E5A00D" roughness={0.42} metalness={0.55} />
                </mesh>
              );
            })}
          </group>
        </group>

        {/* Protective upper drum hood */}
        <mesh position={[0, 4.85, 0]} castShadow>
          <boxGeometry args={[4.8, 0.85, 2.8]} />
          <meshStandardMaterial
            map={textures.corrugatedMap}
            bumpMap={textures.corrugatedBump}
            bumpScale={0.04}
            color="#5A6C80"
            roughness={0.52}
            metalness={0.55}
          />
        </mesh>
        <mesh position={[0, 4.42, 1.42]}>
          <boxGeometry args={[4.8, 0.16, 0.06]} />
          <meshStandardMaterial map={textures.hazardMap} roughness={0.45} />
        </mesh>
      </InteractiveAsset>

      {/* Digester & Twin Screw Press */}
      <InteractiveAsset
        assetId="digester_01"
        position={[-2.5, 0, 5]}
        ringRadius={3.8}
        labelHeight={7.4}
      >
        <mesh position={[0, 1.1, 0]} castShadow receiveShadow>
          <boxGeometry args={[4.8, 2.2, 4.2]} />
          <meshStandardMaterial
            map={textures.concreteMap}
            bumpMap={textures.concreteBump}
            bumpScale={0.04}
            color="#667484"
            roughness={0.82}
          />
        </mesh>

        {/* Twin Screw Press horizontal barrels */}
        {[-0.95, 0.95].map((pz) => (
          <group key={pz} position={[0.4, 2.55, pz]}>
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.52, 0.52, 3.2, 20]} />
              <meshStandardMaterial
                map={textures.steelPlateMap}
                color="#7B8DA0"
                roughness={0.44}
                metalness={0.7}
              />
            </mesh>
            <mesh position={[-1.9, 0.05, 0]} castShadow>
              <boxGeometry args={[0.9, 1.05, 0.95]} />
              <meshStandardMaterial color="#2C3847" roughness={0.58} metalness={0.58} />
            </mesh>
          </group>
        ))}

        {/* Vertical steam-jacketed Digester cylinder */}
        <mesh position={[-0.2, 4.9, 0]} castShadow>
          <cylinderGeometry args={[1.18, 1.18, 3.4, 24]} />
          <meshStandardMaterial
            map={textures.steelPlateMap}
            bumpMap={textures.steelPlateBump}
            bumpScale={0.04}
            color="#8A9BAE"
            roughness={0.38}
            metalness={0.72}
          />
        </mesh>
        <mesh ref={digesterTopRef} position={[-0.2, 6.85, 0]} castShadow>
          <cylinderGeometry args={[0.55, 0.65, 0.75, 16]} />
          <meshStandardMaterial color="#D9910A" roughness={0.42} metalness={0.38} />
        </mesh>
        {/* Industrial 3-color status stack light */}
        <group position={[2.1, 2.2, 1.85]}>
          <mesh position={[0, 0.65, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 1.3, 8]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh position={[0, 1.38, 0]}>
            <cylinderGeometry args={[0.14, 0.14, 0.34, 12]} />
            <meshStandardMaterial color={stackColor} emissive={stackColor} emissiveIntensity={2.0} />
          </mesh>
        </group>
      </InteractiveAsset>

      {/* Rail-guided FFB Fruit Cages (Lori) shuttling along Sterilizer tracks */}
      <SterilizerFruitCages reducedMotion={reducedMotion} />
    </group>
  );
}

function SterilizerFruitCages({ reducedMotion }: { reducedMotion: boolean }) {
  const textures = getMillTextures();
  const cage1Ref = useRef<THREE.Group | null>(null);
  const cage2Ref = useRef<THREE.Group | null>(null);

  useFrame(({ clock }) => {
    const isPaused = useMillStore.getState().isPaused;
    if (isPaused || reducedMotion) {
      return;
    }
    const t = clock.getElapsedTime();
    if (cage1Ref.current) {
      cage1Ref.current.position.x = -19.8 + Math.sin(t * 0.42) * 1.35;
    }
    if (cage2Ref.current) {
      cage2Ref.current.position.x = -19.8 + Math.sin(t * 0.36 + 2.1) * 1.35;
    }
  });

  return (
    <group name="sterilizer_fruit_cages">
      {[
        { ref: cage1Ref, z: -5.5 },
        { ref: cage2Ref, z: 5.5 },
      ].map(({ ref, z }) => (
        <group key={z} ref={ref} position={[-19.8, 0.14, z]}>
          <mesh position={[0, 0.62, 0]}>
            <boxGeometry args={[2.1, 0.96, 1.32]} />
            <meshStandardMaterial
              map={textures.steelPlateMap}
              color="#526478"
              roughness={0.58}
              metalness={0.62}
            />
          </mesh>
          <mesh position={[0, 1.14, 0]}>
            <boxGeometry args={[1.9, 0.36, 1.15]} />
            <meshStandardMaterial
              map={textures.tbsFruitMap}
              bumpMap={textures.tbsFruitBump}
              bumpScale={0.08}
              roughness={0.9}
            />
          </mesh>
          <mesh position={[0, 0.12, 0]}>
            <boxGeometry args={[1.85, 0.14, 1.18]} />
            <meshStandardMaterial color="#1E293B" roughness={0.65} metalness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
