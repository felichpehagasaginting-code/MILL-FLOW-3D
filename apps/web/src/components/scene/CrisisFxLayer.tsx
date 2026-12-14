import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';

const JET_PARTICLE_COUNT = 16;

/**
 * Physical Chaos / Crisis visual effects:
 * - TANK_OVERHEAT: rising thermal shimmer rings above CPO Tank #2 + 2 spinning red bundwall rotary beacons
 * - STERILIZER_DROP: high-pressure horizontal side steam jet spraying from Sterilizer #1 flange
 */
export function CrisisFxLayer({ reducedMotion }: { reducedMotion: boolean }) {
  const activeChaos = useMillStore((state) => state.activeChaos);
  const tank2Status = useMillStore((state) => state.tick.assets.cpo_tank_02?.status);
  const ster1Status = useMillStore((state) => state.tick.assets.sterilizer_01?.status);
  const particlesEnabled = useMillStore((state) => state.graphics.particles);

  const isTankOverheat = activeChaos.includes('TANK_OVERHEAT') || tank2Status === 'CRITICAL';
  const isSterilizerDrop = activeChaos.includes('STERILIZER_DROP') || ster1Status === 'CRITICAL';

  const shimmerRefs = useRef<(THREE.Mesh | null)[]>([]);
  const rotary1Ref = useRef<THREE.Group | null>(null);
  const rotary2Ref = useRef<THREE.Group | null>(null);
  const jetInstRef = useRef<THREE.InstancedMesh | null>(null);
  const dummyRef = useRef(new THREE.Object3D());

  const jetGeo = useMemo(() => new THREE.IcosahedronGeometry(0.28, 1), []);
  const jetMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#F0F7FF',
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      jetGeo.dispose();
      jetMat.dispose();
    };
  }, [jetGeo, jetMat]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime();

    // 1. Tank #2 Overheat: rising crimson-amber thermal shimmer rings + spinning bundwall rotary beacons
    if (isTankOverheat) {
      shimmerRefs.current.forEach((ring, idx) => {
        if (!ring) {
          return;
        }
        const p = reducedMotion ? 0.45 : (t * 0.72 + idx / 3) % 1;
        ring.position.y = 10.6 + p * 3.8;
        const s = 0.85 + p * 0.55;
        ring.scale.set(s, s, 1);
        const mat = ring.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.sin(p * Math.PI) * 0.52;
      });
      if (!reducedMotion) {
        if (rotary1Ref.current) {
          rotary1Ref.current.rotation.y += dt * 7.5;
        }
        if (rotary2Ref.current) {
          rotary2Ref.current.rotation.y -= dt * 7.5;
        }
      }
    }

    // 2. Sterilizer #1 Pressure Drop: high-pressure horizontal side steam jet
    const inst = jetInstRef.current;
    if (inst && isSterilizerDrop && particlesEnabled) {
      const dummy = dummyRef.current;
      const speed = reducedMotion ? 0.15 : 1.75;
      for (let i = 0; i < JET_PARTICLE_COUNT; i += 1) {
        const p = (t * speed + i / JET_PARTICLE_COUNT) % 1;
        const spreadX = Math.sin(i * 4.1) * 0.35 * p;
        const riseY = p * p * 1.4;
        const scale = (0.3 + p * 1.65) * Math.sin(p * Math.PI);
        dummy.position.set(-14 + spreadX, 2.35 + riseY, -6.9 - p * 4.6);
        dummy.scale.setScalar(Math.max(0.01, scale));
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    }
  });

  if (!isTankOverheat && !isSterilizerDrop) {
    return null;
  }

  return (
    <group name="crisis_physical_fx_layer">
      {/* Tank #2 Overheat Thermal Shimmer Rings & Bundwall Red Rotary Beacons */}
      {isTankOverheat && (
        <>
          {particlesEnabled &&
            [0, 1, 2].map((idx) => (
              <mesh
                key={idx}
                ref={(el) => {
                  shimmerRefs.current[idx] = el;
                }}
                position={[39.5, 11.2, -0.5]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <ringGeometry args={[2.9, 3.85, 32]} />
                <meshBasicMaterial
                  color="#FF4048"
                  transparent
                  opacity={0.4}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                  blending={THREE.AdditiveBlending}
                />
              </mesh>
            ))}

          {[
            { ref: rotary1Ref, pos: [26.8, 1.45, 12.6] as [number, number, number] },
            { ref: rotary2Ref, pos: [44.8, 1.45, -12.6] as [number, number, number] },
          ].map(({ ref, pos }, idx) => (
            <group key={idx} position={pos}>
              <mesh>
                <cylinderGeometry args={[0.2, 0.24, 0.42, 12]} />
                <meshStandardMaterial color="#E5484D" emissive="#FF2E3B" emissiveIntensity={3.0} />
              </mesh>
              <group ref={ref} position={[0, 0.14, 0]}>
                <mesh position={[0, 0, 2.4]} rotation={[Math.PI / 2, 0, 0]}>
                  <coneGeometry args={[1.4, 4.8, 12, 1, true]} />
                  <meshBasicMaterial
                    color="#FF2E3B"
                    transparent
                    opacity={0.22}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                    blending={THREE.AdditiveBlending}
                  />
                </mesh>
              </group>
            </group>
          ))}
        </>
      )}

      {/* Sterilizer #1 High-Pressure Horizontal Steam Jet */}
      {isSterilizerDrop && particlesEnabled && (
        <instancedMesh ref={jetInstRef} args={[jetGeo, jetMat, JET_PARTICLE_COUNT]} />
      )}
    </group>
  );
}
