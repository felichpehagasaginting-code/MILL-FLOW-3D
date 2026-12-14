import { useEffect, useMemo, useRef } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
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
const LUMINAIRE_OFFSETS = [-1.1, -0.38, 0.38, 1.1] as const;

let cachedGlowTexture: THREE.CanvasTexture | null = null;

function getSoftGlowTexture(): THREE.CanvasTexture {
  if (cachedGlowTexture) {
    return cachedGlowTexture;
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 250, 224, 1.0)');
    grad.addColorStop(0.28, 'rgba(255, 214, 128, 0.65)');
    grad.addColorStop(0.65, 'rgba(255, 178, 72, 0.18)');
    grad.addColorStop(1, 'rgba(255, 160, 40, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGlowTexture = tex;
  return tex;
}

/**
 * Instanced 6 Industrial High-Mast Floodlight Towers + 24 LED heads in 7 draw calls total
 * (reduced from ~78 individual meshes).
 */
function InstancedHighMastFloodlights({
  isNight,
  bloomEnabled,
  shadowsEnabled,
}: {
  isNight: boolean;
  bloomEnabled: boolean;
  shadowsEnabled: boolean;
}) {
  const textures = getMillTextures();
  const glowTex = useMemo(() => getSoftGlowTexture(), []);

  const baseRef = useRef<THREE.InstancedMesh | null>(null);
  const collarRef = useRef<THREE.InstancedMesh | null>(null);
  const mastRef = useRef<THREE.InstancedMesh | null>(null);
  const armRef = useRef<THREE.InstancedMesh | null>(null);
  const housingRef = useRef<THREE.InstancedMesh | null>(null);
  const lensRef = useRef<THREE.InstancedMesh | null>(null);
  const coneRef = useRef<THREE.InstancedMesh | null>(null);

  const count = FLOODLIGHT_TOWERS.length;
  const headCount = count * LUMINAIRE_OFFSETS.length;

  const geos = useMemo(
    () => ({
      base: new THREE.BoxGeometry(1.15, 0.9, 1.15),
      collar: new THREE.BoxGeometry(1.2, 0.16, 1.2),
      mast: new THREE.CylinderGeometry(0.14, 0.3, 13.6, 10),
      arm: new THREE.BoxGeometry(2.9, 0.18, 0.24),
      housing: new THREE.BoxGeometry(0.52, 0.28, 0.38),
      lens: new THREE.PlaneGeometry(0.44, 0.3),
      cone: new THREE.ConeGeometry(6.4, 13.4, 16, 1, true),
    }),
    [],
  );

  const mats = useMemo(
    () => ({
      base: new THREE.MeshStandardMaterial({
        map: textures.concreteMap,
        bumpMap: textures.concreteBump,
        bumpScale: 0.04,
        roughness: 0.9,
      }),
      collar: new THREE.MeshStandardMaterial({ map: textures.hazardMap, roughness: 0.6 }),
      mast: new THREE.MeshStandardMaterial({ color: '#8B9BB0', roughness: 0.42, metalness: 0.68 }),
      arm: new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.45, metalness: 0.7 }),
      housing: new THREE.MeshStandardMaterial({ color: '#2D3948', roughness: 0.5, metalness: 0.65 }),
      cone: new THREE.MeshBasicMaterial({
        color: '#FFE2A3',
        transparent: true,
        opacity: 0.055,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    }),
    [textures],
  );

  const lensMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: isNight ? '#FFF7DC' : '#94A3B8',
        emissive: isNight ? '#FFE09A' : '#000000',
        emissiveIntensity: isNight ? (bloomEnabled ? 4.2 : 2.6) : 0,
        roughness: 0.2,
      }),
    [isNight, bloomEnabled],
  );

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [geos, mats]);

  useEffect(() => {
    return () => {
      lensMat.dispose();
    };
  }, [lensMat]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const headParent = new THREE.Object3D();
    const headLocal = new THREE.Object3D();
    const lensLocal = new THREE.Object3D();
    const coneLocal = new THREE.Object3D();

    let headIdx = 0;
    FLOODLIGHT_TOWERS.forEach((tower, i) => {
      const [tx, ty, tz] = tower.position;

      dummy.position.set(tx, ty + 0.45, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      baseRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, ty + 0.94, tz);
      dummy.updateMatrix();
      collarRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, ty + 7.6, tz);
      dummy.updateMatrix();
      mastRef.current?.setMatrixAt(i, dummy.matrix);

      headParent.position.set(tx, ty + 14.3, tz);
      headParent.rotation.set(0, tower.aimY, 0);
      headParent.updateMatrix();
      armRef.current?.setMatrixAt(i, headParent.matrix);

      coneLocal.position.set(0, -6.2, 2.8);
      coneLocal.rotation.set(-0.36, 0, 0);
      coneLocal.updateMatrix();
      coneLocal.matrix.premultiply(headParent.matrix);
      coneRef.current?.setMatrixAt(i, coneLocal.matrix);

      for (const lx of LUMINAIRE_OFFSETS) {
        headLocal.position.set(lx, -0.05, 0.22);
        headLocal.rotation.set(0.48, 0, 0);
        headLocal.updateMatrix();
        headLocal.matrix.premultiply(headParent.matrix);
        housingRef.current?.setMatrixAt(headIdx, headLocal.matrix);

        lensLocal.position.set(0, -0.15, 0);
        lensLocal.rotation.set(Math.PI / 2, 0, 0);
        lensLocal.updateMatrix();
        lensLocal.matrix.premultiply(headLocal.matrix);
        lensRef.current?.setMatrixAt(headIdx, lensLocal.matrix);
        headIdx += 1;
      }
    });

    [baseRef, collarRef, mastRef, armRef, housingRef, lensRef, coneRef].forEach((ref) => {
      if (ref.current) {
        ref.current.instanceMatrix.needsUpdate = true;
      }
    });
  }, [isNight]);

  return (
    <group name="instanced_high_mast_floodlights">
      <instancedMesh
        ref={baseRef}
        args={[geos.base, mats.base, count]}
        castShadow={shadowsEnabled}
        receiveShadow={shadowsEnabled}
      />
      <instancedMesh ref={collarRef} args={[geos.collar, mats.collar, count]} />
      <instancedMesh ref={mastRef} args={[geos.mast, mats.mast, count]} castShadow={shadowsEnabled} />
      <instancedMesh ref={armRef} args={[geos.arm, mats.arm, count]} />
      <instancedMesh ref={housingRef} args={[geos.housing, mats.housing, headCount]} />
      <instancedMesh ref={lensRef} args={[geos.lens, lensMat, headCount]} />
      {isNight && <instancedMesh ref={coneRef} args={[geos.cone, mats.cone, count]} />}

      {/* Real night illumination & optional Additive Selective Bloom halos */}
      {isNight &&
        FLOODLIGHT_TOWERS.map((tower) => (
          <group key={tower.id} position={tower.position}>
            <pointLight
              position={tower.lightOffset}
              color="#FFE1A8"
              intensity={62}
              distance={46}
              decay={1.45}
            />
            {bloomEnabled && (
              <sprite position={[0, 14.35, 0]} scale={[7.2, 7.2, 1]}>
                <spriteMaterial
                  map={glowTex}
                  color="#FFE09A"
                  transparent
                  opacity={0.72}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </sprite>
            )}
          </group>
        ))}
    </group>
  );
}

/**
 * Instanced 6 South Access Road Perimeter Street Lamps in 6 draw calls total
 * (reduced from 36 individual meshes).
 */
function InstancedPerimeterStreetLamps({
  isNight,
  bloomEnabled,
  shadowsEnabled,
}: {
  isNight: boolean;
  bloomEnabled: boolean;
  shadowsEnabled: boolean;
}) {
  const textures = getMillTextures();
  const glowTex = useMemo(() => getSoftGlowTexture(), []);
  const count = STREET_LAMP_X.length;

  const baseRef = useRef<THREE.InstancedMesh | null>(null);
  const poleRef = useRef<THREE.InstancedMesh | null>(null);
  const armRef = useRef<THREE.InstancedMesh | null>(null);
  const headRef = useRef<THREE.InstancedMesh | null>(null);
  const lensRef = useRef<THREE.InstancedMesh | null>(null);
  const poolRef = useRef<THREE.InstancedMesh | null>(null);

  const geos = useMemo(
    () => ({
      base: new THREE.CylinderGeometry(0.24, 0.3, 0.5, 8),
      pole: new THREE.CylinderGeometry(0.07, 0.11, 6.2, 8),
      arm: new THREE.CylinderGeometry(0.05, 0.06, 1.5, 6),
      head: new THREE.BoxGeometry(0.38, 0.14, 0.62),
      lens: new THREE.PlaneGeometry(0.28, 0.44),
      pool: new THREE.PlaneGeometry(8.5, 8.5),
    }),
    [],
  );

  const mats = useMemo(
    () => ({
      base: new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.8 }),
      pole: new THREE.MeshStandardMaterial({ color: '#7E8FA3', roughness: 0.45, metalness: 0.65 }),
      head: new THREE.MeshStandardMaterial({ color: '#273240', roughness: 0.5, metalness: 0.6 }),
      pool: new THREE.MeshBasicMaterial({
        map: textures.lightPoolMap,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    }),
    [textures],
  );

  const lensMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: isNight ? '#FFF3CC' : '#94A3B8',
        emissive: isNight ? '#FFCA64' : '#000000',
        emissiveIntensity: isNight ? (bloomEnabled ? 3.8 : 2.5) : 0,
      }),
    [isNight, bloomEnabled],
  );

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [geos, mats]);

  useEffect(() => {
    return () => {
      lensMat.dispose();
    };
  }, [lensMat]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    STREET_LAMP_X.forEach((lx, i) => {
      const z = 16.5;

      dummy.position.set(lx, 0.25, z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      baseRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 3.3, z);
      dummy.updateMatrix();
      poleRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 6.32, z - 0.75);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      armRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 6.25, z - 1.48);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      headRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 6.17, z - 1.48);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      lensRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 0.1, z - 2.1);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      poolRef.current?.setMatrixAt(i, dummy.matrix);
    });

    [baseRef, poleRef, armRef, headRef, lensRef, poolRef].forEach((ref) => {
      if (ref.current) {
        ref.current.instanceMatrix.needsUpdate = true;
      }
    });
  }, [isNight]);

  return (
    <group name="instanced_perimeter_street_lamps">
      <instancedMesh ref={baseRef} args={[geos.base, mats.base, count]} />
      <instancedMesh ref={poleRef} args={[geos.pole, mats.pole, count]} castShadow={shadowsEnabled} />
      <instancedMesh ref={armRef} args={[geos.arm, mats.pole, count]} />
      <instancedMesh ref={headRef} args={[geos.head, mats.head, count]} />
      <instancedMesh ref={lensRef} args={[geos.lens, lensMat, count]} />
      {isNight && <instancedMesh ref={poolRef} args={[geos.pool, mats.pool, count]} />}

      {isNight &&
        bloomEnabled &&
        STREET_LAMP_X.map((lx) => (
          <sprite key={lx} position={[lx, 6.12, 15.02]} scale={[3.0, 3.0, 1]}>
            <spriteMaterial
              map={glowTex}
              color="#FFCA64"
              transparent
              opacity={0.58}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </sprite>
        ))}
    </group>
  );
}

function ChimneyObstructionBeacon({
  isNight,
  bloomEnabled,
}: {
  isNight: boolean;
  bloomEnabled: boolean;
}) {
  const matRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const haloRef = useRef<THREE.Sprite | null>(null);
  const glowTex = useMemo(() => getSoftGlowTexture(), []);

  useFrame(({ clock }) => {
    if (!matRef.current) {
      return;
    }
    if (!isNight) {
      matRef.current.emissiveIntensity = 0.05;
      if (haloRef.current) {
        haloRef.current.visible = false;
      }
      return;
    }
    const blink = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 3.8);
    matRef.current.emissiveIntensity = 0.8 + blink * 2.8;
    if (haloRef.current) {
      haloRef.current.visible = bloomEnabled;
      const scale = 1.6 + blink * 1.4;
      haloRef.current.scale.set(scale, scale, 1);
    }
  });

  return (
    <group position={[-21.4, 15.25, -13.3]}>
      <mesh>
        <sphereGeometry args={[0.24, 12, 12]} />
        <meshStandardMaterial
          ref={matRef}
          color="#E5484D"
          emissive="#E5484D"
          emissiveIntensity={isNight ? 2.5 : 0.05}
        />
      </mesh>
      <sprite ref={haloRef} visible={isNight && bloomEnabled} scale={[2.4, 2.4, 1]}>
        <spriteMaterial
          map={glowTex}
          color="#FF4048"
          transparent
          opacity={0.78}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </sprite>
    </group>
  );
}

export function FactoryLighting() {
  const skyTime = useMillStore((state) => state.skyTime);
  const weatherMode = useMillStore((state) => state.weatherMode);
  const graphics = useMillStore((state) => state.graphics);
  const isNight = skyTime === 'night';
  const isRain = weatherMode === 'rain';
  const rainDim = isRain ? 0.68 : 1.0;

  const sunConfig: Record<
    typeof skyTime,
    {
      pos: [number, number, number];
      intensity: number;
      color: string;
      fogColor: string;
      ambient: number;
      hemiSky: string;
      hemiGround: string;
      hemiInt: number;
    }
  > = {
    morning: {
      pos: [52, 34, 42],
      intensity: 2.15 * rainDim,
      color: '#FFD9A8',
      fogColor: isRain ? '#728496' : '#DFC5A8',
      ambient: 0.42,
      hemiSky: '#FFE5C2',
      hemiGround: '#4A5542',
      hemiInt: 0.95,
    },
    day: {
      pos: [44, 62, 34],
      intensity: 2.65 * rainDim,
      color: '#FFF6E5',
      fogColor: isRain ? '#6C7E90' : '#B8D4E8',
      ambient: 0.45,
      hemiSky: '#D6ECFF',
      hemiGround: '#4C5B44',
      hemiInt: 1.15,
    },
    sunset: {
      pos: [-56, 22, -44],
      intensity: 1.85 * rainDim,
      color: '#FF9E5C',
      fogColor: isRain ? '#4C4A56' : '#B5725C',
      ambient: 0.34,
      hemiSky: '#FFAE78',
      hemiGround: '#32303B',
      hemiInt: 0.8,
    },
    night: {
      pos: [-32, 46, -26],
      intensity: 0.62 * rainDim,
      color: '#9CC4F0',
      fogColor: '#090E16',
      ambient: graphics.environmentReflections ? 0.18 : 0.34,
      hemiSky: '#52749E',
      hemiGround: '#141B24',
      hemiInt: 0.42,
    },
  };

  const activeSun = sunConfig[skyTime];

  return (
    <group name="factory_lighting_system">
      {/* Atmospheric distance fog synced with SkyTimePreset & Tropical Rain */}
      <color attach="background" args={[activeSun.fogColor]} />
      <fog
        attach="fog"
        args={[activeSun.fogColor, isRain ? 62 : isNight ? 88 : 105, isRain ? 165 : isNight ? 210 : 250]}
      />

      {/* Procedural PBR Environment reflections (controlled by Graphics Settings) */}
      {graphics.environmentReflections && (
        <Environment resolution={256} frames={1} key={skyTime}>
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
                intensity={skyTime === 'sunset' ? 2.8 : 2.6}
                color={
                  skyTime === 'sunset'
                    ? '#FF9E5E'
                    : skyTime === 'morning'
                      ? '#FFE5BA'
                      : '#FFFFFF'
                }
                scale={[90, 40, 1]}
                position={[10, 45, 25]}
                rotation={[Math.PI / 2.2, 0, 0]}
              />
              <Lightformer
                form="rect"
                intensity={skyTime === 'sunset' ? 2.1 : 1.8}
                color={
                  skyTime === 'sunset'
                    ? '#F97316'
                    : skyTime === 'morning'
                      ? '#BFDFF8'
                      : '#CFE8FF'
                }
                scale={[80, 26, 1]}
                position={[-40, 20, -25]}
                rotation={[0, Math.PI / 3, 0]}
              />
              <Lightformer
                form="rect"
                intensity={1.5}
                color={skyTime === 'sunset' ? '#FDBA74' : '#FFF0D4'}
                scale={[60, 20, 1]}
                position={[45, 22, 24]}
                rotation={[0, -Math.PI / 3, 0]}
              />
            </>
          )}
        </Environment>
      )}

      {/* Primary Sunlight (Morning/Day/Sunset) vs Moonlight (Night) with configurable shadow map */}
      <ambientLight
        intensity={activeSun.ambient}
        color={isNight ? '#8EB2D9' : '#FFFDF8'}
      />
      <hemisphereLight args={[activeSun.hemiSky, activeSun.hemiGround, activeSun.hemiInt]} />
      <directionalLight
        key={`sun_${graphics.shadowMapSize}_${graphics.shadows}`}
        position={activeSun.pos}
        intensity={activeSun.intensity}
        color={activeSun.color}
        castShadow={graphics.shadows}
        shadow-mapSize={[graphics.shadowMapSize, graphics.shadowMapSize]}
        shadow-camera-left={-65}
        shadow-camera-right={65}
        shadow-camera-top={48}
        shadow-camera-bottom={-48}
        shadow-camera-near={5}
        shadow-camera-far={185}
        shadow-bias={-0.0004}
      />
      <directionalLight
        position={isNight ? [36, 20, 32] : [-42, 28, -28]}
        intensity={isNight ? 0.25 : 0.7 * rainDim}
        color={isNight ? '#FFD89A' : '#B9DAFA'}
      />

      {/* Instanced High-Mast Floodlights & Perimeter Street Lamps (active in Night & Sunset!) */}
      <InstancedHighMastFloodlights
        isNight={isNight || skyTime === 'sunset'}
        bloomEnabled={graphics.bloom}
        shadowsEnabled={graphics.shadows}
      />
      <InstancedPerimeterStreetLamps
        isNight={isNight || skyTime === 'sunset'}
        bloomEnabled={graphics.bloom}
        shadowsEnabled={graphics.shadows}
      />

      {/* Road wash fill lights at night & sunset along the weighbridge/ramp logistics lane */}
      {(isNight || skyTime === 'sunset') && (
        <>
          <pointLight position={[-38, 7.2, 11.5]} color="#FFD88F" intensity={34} distance={28} decay={1.5} />
          <pointLight position={[-12, 7.2, 14.0]} color="#FFD88F" intensity={24} distance={26} decay={1.5} />
          <pointLight position={[22, 7.2, 14.0]} color="#FFD88F" intensity={24} distance={26} decay={1.5} />
        </>
      )}

      {/* Volumetric Sun God-Rays during Morning & Sunset golden hour */}
      {(skyTime === 'morning' || skyTime === 'sunset') && graphics.bloom && (
        <group name="sun_god_rays">
          {(
            [
              [-28, 16, -6, 0.32],
              [4, 17, -4, 0.28],
              [34, 16, -2, 0.3],
            ] as const
          ).map(([rx, ry, rz, tilt], idx) => (
            <mesh
              key={idx}
              position={[rx, ry, rz]}
              rotation={[0.18, 0, skyTime === 'sunset' ? -tilt : tilt]}
            >
              <coneGeometry args={[7.5, 34, 16, 1, true]} />
              <meshBasicMaterial
                color={skyTime === 'sunset' ? '#FF9447' : '#FFE4B5'}
                transparent
                opacity={isRain ? 0.025 : 0.055}
                blending={THREE.AdditiveBlending}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* Blinking red aviation beacon atop the Boiler Chimney */}
      <ChimneyObstructionBeacon isNight={isNight || skyTime === 'sunset'} bloomEnabled={graphics.bloom} />
    </group>
  );
}
