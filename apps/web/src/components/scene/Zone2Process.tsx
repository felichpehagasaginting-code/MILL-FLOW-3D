import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';
import { getMillTextures } from '../../utils/proceduralTextures';
import { InteractiveAsset } from './InteractiveAsset';

interface SterilizerVesselProps {
  assetId: 'sterilizer_01' | 'sterilizer_02';
  position: [number, number, number];
  reducedMotion: boolean;
}

function SterilizerVessel({ assetId, position, reducedMotion }: SterilizerVesselProps) {
  const textures = getMillTextures();
  const pulseRingRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const steamRef = useRef<THREE.Mesh | null>(null);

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

    // Vent subtle visible steam wisp during high-pressure hold / blowdown
    if (steamRef.current) {
      const p = (clock.getElapsedTime() * (reducedMotion ? 0.1 : 0.75)) % 1;
      steamRef.current.visible = pressure > 1.2;
      steamRef.current.position.y = 5.05 + p * 2.1;
      const s = 0.35 + p * 0.9;
      steamRef.current.scale.set(s, s, s);
      const mat = steamRef.current.material as THREE.MeshStandardMaterial;
      mat.opacity = Math.sin(p * Math.PI) * 0.34 * normalized;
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
      <mesh ref={steamRef} position={[2.8, 5.2, 0]}>
        <sphereGeometry args={[0.45, 10, 8]} />
        <meshStandardMaterial color="#E6F0FA" transparent opacity={0.24} depthWrite={false} />
      </mesh>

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
  const thresherDrumRef = useRef<THREE.Mesh | null>(null);

  useFrame((_, delta) => {
    if (!thresherDrumRef.current || reducedMotion) {
      return;
    }
    const state = useMillStore.getState();
    if (state.isPaused) {
      return;
    }
    const rpm = state.tick.assets.thresher_01?.rpm ?? 23.5;
    const radPerSec = (rpm * Math.PI * 2) / 60;
    thresherDrumRef.current.rotation.y += radPerSec * Math.min(delta, 0.05) * 0.45;
  });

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

        {/* Rotating stripper drum */}
        <group position={[0, 4.1, 0]} rotation={[0, 0, Math.PI / 2]}>
          <mesh ref={thresherDrumRef} castShadow>
            <cylinderGeometry args={[1.22, 1.22, 4.6, 14]} />
            <meshStandardMaterial
              map={textures.corrugatedMap}
              color="#8596A8"
              roughness={0.45}
              metalness={0.68}
            />
          </mesh>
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
        <mesh position={[-0.2, 6.85, 0]} castShadow>
          <cylinderGeometry args={[0.55, 0.65, 0.75, 16]} />
          <meshStandardMaterial color="#D9910A" roughness={0.42} metalness={0.38} />
        </mesh>
      </InteractiveAsset>
    </group>
  );
}
