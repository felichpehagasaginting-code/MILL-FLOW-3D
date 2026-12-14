import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';
import { getMillTextures } from '../../utils/proceduralTextures';
import { InteractiveAsset } from './InteractiveAsset';

export function Zone3Clarification({ reducedMotion = false }: { reducedMotion?: boolean }) {
  const textures = getMillTextures();
  const fanRef = useRef<THREE.Group | null>(null);
  const cstStatus = useMillStore((state) => state.tick.assets.cst_01?.status ?? 'OPTIMAL');

  useFrame((_, delta) => {
    if (!fanRef.current || reducedMotion || useMillStore.getState().isPaused) {
      return;
    }
    fanRef.current.rotation.y += Math.min(delta, 0.05) * 6.5;
  });

  const stackColor =
    cstStatus === 'CRITICAL' ? '#E5484D' : cstStatus === 'WARNING' ? '#E5A00D' : '#2BB673';

  return (
    <group name="zone_3_clarification">
      {/* Sand Trap Tank */}
      <InteractiveAsset
        assetId="sand_trap_01"
        position={[9.5, 0, -5]}
        ringRadius={3.4}
        labelHeight={5.2}
      >
        {([
          [-1.6, -1.2],
          [1.6, -1.2],
          [-1.6, 1.2],
          [1.6, 1.2],
        ] as const).map(([lx, lz]) => (
          <mesh key={`${lx}_${lz}`} position={[lx, 0.9, lz]} castShadow>
            <boxGeometry args={[0.24, 1.8, 0.24]} />
            <meshStandardMaterial color="#475569" roughness={0.6} metalness={0.6} />
          </mesh>
        ))}
        <mesh position={[0, 2.75, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.8, 2.2, 2.9]} />
          <meshStandardMaterial
            map={textures.steelPlateMap}
            bumpMap={textures.steelPlateBump}
            bumpScale={0.04}
            color="#758698"
            roughness={0.48}
            metalness={0.62}
          />
        </mesh>
        <mesh position={[0, 3.88, 0]}>
          <boxGeometry args={[3.4, 0.08, 2.5]} />
          <meshStandardMaterial
            color="#C97616"
            emissive="#7C3F08"
            emissiveIntensity={0.22}
            roughness={0.26}
            metalness={0.22}
          />
        </mesh>
        {[-0.95, 0.95].map((hx) => (
          <mesh key={hx} position={[hx, 1.25, 0]} rotation={[Math.PI, 0, 0]} castShadow>
            <coneGeometry args={[0.72, 1.1, 4]} />
            <meshStandardMaterial color="#4A5A6D" roughness={0.55} metalness={0.62} />
          </mesh>
        ))}
      </InteractiveAsset>

      {/* Continuous Settling Tank (CST) */}
      <InteractiveAsset
        assetId="cst_01"
        position={[15.5, 0, 2]}
        ringRadius={4.2}
        labelHeight={8.5}
      >
        <mesh position={[0, 0.35, 0]} receiveShadow>
          <cylinderGeometry args={[3.1, 3.25, 0.7, 32]} />
          <meshStandardMaterial
            map={textures.concreteMap}
            bumpMap={textures.concreteBump}
            bumpScale={0.04}
            roughness={0.88}
          />
        </mesh>
        <mesh position={[0, 3.8, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.55, 2.55, 6.2, 32]} />
          <meshStandardMaterial
            map={textures.steelPlateMap}
            bumpMap={textures.steelPlateBump}
            bumpScale={0.04}
            color="#8597AA"
            roughness={0.4}
            metalness={0.68}
          />
        </mesh>
        <mesh position={[0, 7.25, 0]} castShadow>
          <coneGeometry args={[2.65, 0.8, 32]} />
          <meshStandardMaterial
            map={textures.steelPlateMap}
            color="#58697D"
            roughness={0.48}
            metalness={0.62}
          />
        </mesh>
        <mesh position={[0, 6.85, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[2.82, 0.09, 10, 32]} />
          <meshStandardMaterial color="#D9910A" roughness={0.45} metalness={0.42} />
        </mesh>
        <mesh position={[0, 4.1, 2.58]}>
          <boxGeometry args={[0.24, 3.8, 0.08]} />
          <meshStandardMaterial
            color="#E5A00D"
            emissive="#E5A00D"
            emissiveIntensity={0.45}
            roughness={0.2}
          />
        </mesh>
        <mesh position={[0, 7.9, 0]} castShadow>
          <cylinderGeometry args={[0.42, 0.48, 0.7, 16]} />
          <meshStandardMaterial color="#273240" roughness={0.5} metalness={0.68} />
        </mesh>
        {/* Spinning exhaust cooling fan atop CST & Industrial Stack Light */}
        <group ref={fanRef} position={[0, 8.32, 0]}>
          <mesh>
            <boxGeometry args={[1.6, 0.06, 0.2]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.35} metalness={0.75} />
          </mesh>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <boxGeometry args={[1.6, 0.06, 0.2]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.35} metalness={0.75} />
          </mesh>
        </group>
        <group position={[2.65, 0.7, 2.2]}>
          <mesh position={[0, 0.7, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 1.4, 8]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh position={[0, 1.48, 0]}>
            <cylinderGeometry args={[0.14, 0.14, 0.34, 12]} />
            <meshStandardMaterial color={stackColor} emissive={stackColor} emissiveIntensity={2.0} />
          </mesh>
        </group>
      </InteractiveAsset>

      {/* Vacuum Oil Dryer */}
      <InteractiveAsset
        assetId="vacuum_dryer_01"
        position={[21, 0, -4.5]}
        ringRadius={3.2}
        labelHeight={7.4}
      >
        <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
          <boxGeometry args={[4.4, 0.8, 3.8]} />
          <meshStandardMaterial
            map={textures.concreteMap}
            bumpMap={textures.concreteBump}
            bumpScale={0.04}
            roughness={0.85}
          />
        </mesh>
        <mesh position={[0, 3.65, 0]} castShadow>
          <cylinderGeometry args={[1.15, 1.15, 5.1, 28]} />
          <meshStandardMaterial
            map={textures.steelPlateMap}
            color="#B5C3D2"
            roughness={0.26}
            metalness={0.82}
          />
        </mesh>
        <mesh position={[0, 6.2, 0]} castShadow>
          <sphereGeometry args={[1.15, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#B5C3D2" roughness={0.26} metalness={0.82} />
        </mesh>
        <mesh position={[1.45, 1.35, 0.9]} castShadow>
          <boxGeometry args={[1.1, 1.1, 1.2]} />
          <meshStandardMaterial color="#475569" roughness={0.52} metalness={0.62} />
        </mesh>
        <mesh position={[1.45, 2.0, 0.9]}>
          <boxGeometry args={[0.9, 0.16, 1.0]} />
          <meshStandardMaterial color="#2BB673" emissive="#2BB673" emissiveIntensity={0.4} />
        </mesh>
      </InteractiveAsset>
    </group>
  );
}
