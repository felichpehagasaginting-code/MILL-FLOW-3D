import { useRef } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';
import { getMillTextures } from '../../utils/proceduralTextures';

interface FloodlightTowerSpec {
  id: string;
  position: [number, number, number];
  aimY: number;
  lightOffset: [number, number, number];
}

const FLOODLIGHT_TOWERS: readonly FloodlightTowerSpec[] = [
  { id: 'mast_z1_west', position: [-45.5, 0, -11.5], aimY: 0.45, lightOffset: [2.2, 12.6, 4.5] },
  { id: 'mast_z1_ramp', position: [-24.5, 0, -12.5], aimY: -0.15, lightOffset: [-1.5, 12.8, 5.2] },
  { id: 'mast_z2_proc', position: [-7.5, 0, 11.4], aimY: Math.PI, lightOffset: [0, 12.8, -4.8] },
  { id: 'mast_z3_clar', position: [14.5, 0, -12.5], aimY: 0.0, lightOffset: [0, 12.8, 4.8] },
  { id: 'mast_z4_west', position: [25.5, 0, 11.4], aimY: Math.PI - 0.35, lightOffset: [2.5, 12.8, -4.5] },
  { id: 'mast_z4_east', position: [45.8, 0, -12.2], aimY: -0.45, lightOffset: [-3.0, 13.0, 4.8] },
] as const;

const STREET_LAMP_X = [-46, -30, -14, 2, 18, 34] as const;

function HighMastFloodlight({
  spec,
  isNight,
}: {
  spec: FloodlightTowerSpec;
  isNight: boolean;
}) {
  const textures = getMillTextures();

  return (
    <group name={spec.id} position={spec.position}>
      {/* Concrete pedestal with hazard safety collar */}
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.15, 0.9, 1.15]} />
        <meshStandardMaterial
          map={textures.concreteMap}
          bumpMap={textures.concreteBump}
          bumpScale={0.04}
          roughness={0.9}
        />
      </mesh>
      <mesh position={[0, 0.94, 0]}>
        <boxGeometry args={[1.2, 0.16, 1.2]} />
        <meshStandardMaterial map={textures.hazardMap} roughness={0.6} />
      </mesh>

      {/* Tapered galvanized steel mast (13.8m tall) */}
      <mesh position={[0, 7.6, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.3, 13.6, 12]} />
        <meshStandardMaterial color="#8B9BB0" roughness={0.42} metalness={0.68} />
      </mesh>

      {/* Top service ring & floodlight cross-arm */}
      <group position={[0, 14.3, 0]} rotation={[0, spec.aimY, 0]}>
        <mesh>
          <boxGeometry args={[2.9, 0.18, 0.24]} />
          <meshStandardMaterial color="#64748B" roughness={0.45} metalness={0.7} />
        </mesh>

        {/* Quad angled industrial LED floodlight luminaires */}
        {[-1.1, -0.38, 0.38, 1.1].map((lx) => (
          <group key={lx} position={[lx, -0.05, 0.22]} rotation={[0.48, 0, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.52, 0.28, 0.38]} />
              <meshStandardMaterial color="#2D3948" roughness={0.5} metalness={0.65} />
            </mesh>
            {/* Glowing LED lens panel — turns ON automatically at night */}
            <mesh position={[0, -0.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.44, 0.3]} />
              <meshStandardMaterial
                color={isNight ? '#FFF7DC' : '#94A3B8'}
                emissive={isNight ? '#FFE09A' : '#000000'}
                emissiveIntensity={isNight ? 3.2 : 0}
                roughness={0.2}
              />
            </mesh>
          </group>
        ))}

        {/* Soft downward volumetric light cone at night */}
        {isNight && (
          <mesh position={[0, -6.2, 2.8]} rotation={[-0.36, 0, 0]}>
            <coneGeometry args={[6.4, 13.4, 20, 1, true]} />
            <meshBasicMaterial
              color="#FFE2A3"
              transparent
              opacity={0.055}
              depthWrite={false}
              side={2}
            />
          </mesh>
        )}
      </group>

      {/* Real dynamic illumination cast onto the surrounding mill zone at night */}
      {isNight && (
        <pointLight
          position={spec.lightOffset}
          color="#FFE1A8"
          intensity={62}
          distance={46}
          decay={1.45}
        />
      )}
    </group>
  );
}

function PerimeterStreetLamp({
  x,
  isNight,
}: {
  x: number;
  isNight: boolean;
}) {
  const textures = getMillTextures();
  return (
    <group position={[x, 0, 16.5]}>
      {/* Base footing */}
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.24, 0.3, 0.5, 10]} />
        <meshStandardMaterial color="#475569" roughness={0.8} />
      </mesh>
      {/* Vertical pole */}
      <mesh position={[0, 3.3, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.11, 6.2, 10]} />
        <meshStandardMaterial color="#7E8FA3" roughness={0.45} metalness={0.65} />
      </mesh>
      {/* Arm extending north over access road */}
      <mesh position={[0, 6.32, -0.75]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.05, 0.06, 1.5, 8]} />
        <meshStandardMaterial color="#7E8FA3" roughness={0.45} metalness={0.65} />
      </mesh>
      {/* Cobra-head street lamp housing */}
      <mesh position={[0, 6.25, -1.48]}>
        <boxGeometry args={[0.38, 0.14, 0.62]} />
        <meshStandardMaterial color="#273240" roughness={0.5} metalness={0.6} />
      </mesh>
      {/* Lamp emitter lens */}
      <mesh position={[0, 6.17, -1.48]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.28, 0.44]} />
        <meshStandardMaterial
          color={isNight ? '#FFF3CC' : '#94A3B8'}
          emissive={isNight ? '#FFCA64' : '#000000'}
          emissiveIntensity={isNight ? 3.0 : 0}
        />
      </mesh>
      {/* Soft Gaussian road light pool at night */}
      {isNight && (
        <mesh position={[0, 0.1, -2.1]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[8.5, 8.5]} />
          <meshBasicMaterial
            map={textures.lightPoolMap}
            transparent
            opacity={0.75}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

function ChimneyObstructionBeacon({ isNight }: { isNight: boolean }) {
  const matRef = useRef<THREE.MeshStandardMaterial | null>(null);

  useFrame(({ clock }) => {
    if (!matRef.current) {
      return;
    }
    if (!isNight) {
      matRef.current.emissiveIntensity = 0.05;
      return;
    }
    const blink = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 3.8);
    matRef.current.emissiveIntensity = 0.8 + blink * 2.8;
  });

  return (
    <mesh position={[-21.4, 15.25, -13.3]}>
      <sphereGeometry args={[0.24, 12, 12]} />
      <meshStandardMaterial
        ref={matRef}
        color="#E5484D"
        emissive="#E5484D"
        emissiveIntensity={isNight ? 2.5 : 0.05}
      />
    </mesh>
  );
}

export function FactoryLighting() {
  const lightingMode = useMillStore((state) => state.lightingMode);
  const isNight = lightingMode === 'night';

  return (
    <group name="factory_lighting_system">
      {/* Dynamic Day / Night sky backdrop and atmospheric distance fog */}
      <color attach="background" args={[isNight ? '#090E16' : '#8DBCE0']} />
      <fog
        attach="fog"
        args={[isNight ? '#090E16' : '#B8D4E8', isNight ? 88 : 105, isNight ? 210 : 250]}
      />

      {/* Procedural PBR Environment reflections tailored for Day vs Night */}
      <Environment resolution={256} frames={1} key={lightingMode}>
        {isNight ? (
          <>
            <Lightformer
              form="rect"
              intensity={1.3}
              color="#7CC4FA"
              scale={[65, 24, 1]}
              position={[0, 32, 18]}
              rotation={[Math.PI / 2.4, 0, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.15}
              color="#F5C065"
              scale={[55, 14, 1]}
              position={[24, 16, 16]}
              rotation={[0, -Math.PI / 4, 0]}
            />
          </>
        ) : (
          <>
            <Lightformer
              form="rect"
              intensity={2.6}
              color="#FFFFFF"
              scale={[90, 40, 1]}
              position={[10, 45, 25]}
              rotation={[Math.PI / 2.2, 0, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.8}
              color="#CFE8FF"
              scale={[80, 26, 1]}
              position={[-40, 20, -25]}
              rotation={[0, Math.PI / 3, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.4}
              color="#FFF0D4"
              scale={[60, 20, 1]}
              position={[45, 22, 24]}
              rotation={[0, -Math.PI / 3, 0]}
            />
          </>
        )}
      </Environment>

      {/* Primary Sunlight (Day) vs Moonlight (Night) with crisp shadow map */}
      <ambientLight
        intensity={isNight ? 0.18 : 0.45}
        color={isNight ? '#8EB2D9' : '#FFFDF8'}
      />
      <hemisphereLight
        args={
          isNight
            ? ['#52749E', '#141B24', 0.42]
            : ['#D6ECFF', '#4C5B44', 1.15]
        }
      />
      <directionalLight
        position={isNight ? [-32, 46, -26] : [44, 62, 34]}
        intensity={isNight ? 0.62 : 2.65}
        color={isNight ? '#9CC4F0' : '#FFF6E5'}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-65}
        shadow-camera-right={65}
        shadow-camera-top={48}
        shadow-camera-bottom={-48}
        shadow-camera-near={5}
        shadow-camera-far={185}
        shadow-bias={-0.0004}
      />
      {/* Gentle fill directional light so shadowed machine details stay legible */}
      <directionalLight
        position={isNight ? [36, 20, 32] : [-42, 28, -28]}
        intensity={isNight ? 0.25 : 0.7}
        color={isNight ? '#FFD89A' : '#B9DAFA'}
      />

      {/* Celestial Sun / Moon indicator high in sky */}
      {isNight ? (
        <mesh position={[-52, 62, -58]}>
          <sphereGeometry args={[2.6, 20, 20]} />
          <meshBasicMaterial color="#DCEBFF" />
        </mesh>
      ) : (
        <mesh position={[56, 72, 42]}>
          <sphereGeometry args={[4.0, 24, 24]} />
          <meshBasicMaterial color="#FFF7D6" />
        </mesh>
      )}

      {/* 6 Industrial High-Mast Floodlight Towers illuminating the entire mill at night */}
      {FLOODLIGHT_TOWERS.map((tower) => (
        <HighMastFloodlight key={tower.id} spec={tower} isNight={isNight} />
      ))}

      {/* 6 South Access Road Perimeter Street Lamps */}
      {STREET_LAMP_X.map((lx) => (
        <PerimeterStreetLamp key={lx} x={lx} isNight={isNight} />
      ))}

      {/* Road wash fill lights at night along the weighbridge/ramp logistics lane */}
      {isNight && (
        <>
          <pointLight position={[-38, 7.2, 11.5]} color="#FFD88F" intensity={34} distance={28} decay={1.5} />
          <pointLight position={[-12, 7.2, 14.0]} color="#FFD88F" intensity={24} distance={26} decay={1.5} />
          <pointLight position={[22, 7.2, 14.0]} color="#FFD88F" intensity={24} distance={26} decay={1.5} />
        </>
      )}

      {/* Blinking red aviation beacon atop the Boiler Chimney */}
      <ChimneyObstructionBeacon isNight={isNight} />
    </group>
  );
}
