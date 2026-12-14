import { useEffect, useMemo, useRef } from 'react';
import { Grid } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MILL_ZONES } from '../../domain/millAssets';
import { useMillStore } from '../../store/useMillStore';
import { getMillTextures } from '../../utils/proceduralTextures';
import { EffluentPondWater } from './EffluentPondWater';

const PALM_TREE_COORDS: readonly [number, number, number][] = [
  [-56, 0, -23],
  [-45, 0, -25],
  [-33, 0, -23],
  [-20, 0, -26],
  [-6, 0, -24],
  [8, 0, -25],
  [24, 0, -24],
  [38, 0, -25],
  [52, 0, -23],
  [56, 0, -10],
  [57, 0, 5],
  [54, 0, 20],
  [-55, 0, 24],
  [-41, 0, 25],
  [-26, 0, 24],
];

const FRONDS_PER_TREE = 7;

/**
 * Renders all 15 perimeter oil-palm trees (15 trunks + 105 upper fronds + 105 frond tips)
 * in just 3 WebGL draw calls via THREE.InstancedMesh (down from 225 individual draw calls).
 */
function InstancedPalmTrees() {
  const trunkRef = useRef<THREE.InstancedMesh | null>(null);
  const upperFrondRef = useRef<THREE.InstancedMesh | null>(null);
  const lowerFrondRef = useRef<THREE.InstancedMesh | null>(null);

  const treeCount = PALM_TREE_COORDS.length;
  const frondCount = treeCount * FRONDS_PER_TREE;

  const trunkGeo = useMemo(() => new THREE.CylinderGeometry(0.26, 0.42, 6.2, 8), []);
  const upperGeo = useMemo(() => new THREE.BoxGeometry(3.0, 0.14, 0.72), []);
  const lowerGeo = useMemo(() => new THREE.BoxGeometry(1.4, 0.1, 0.48), []);

  const trunkMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#5A4634', roughness: 0.92 }), []);
  const upperMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2E5429', roughness: 0.85 }), []);
  const lowerMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#36622F', roughness: 0.85 }), []);

  useEffect(() => {
    const trunkMesh = trunkRef.current;
    const upperMesh = upperFrondRef.current;
    const lowerMesh = lowerFrondRef.current;
    if (!trunkMesh || !upperMesh || !lowerMesh) {
      return;
    }

    const parentMat = new THREE.Matrix4();
    const localMat = new THREE.Matrix4();
    const finalMat = new THREE.Matrix4();
    const dummy = new THREE.Object3D();
    const frondPivot = new THREE.Object3D();

    let frondIdx = 0;
    for (let i = 0; i < PALM_TREE_COORDS.length; i += 1) {
      const pos = PALM_TREE_COORDS[i];
      if (!pos) {
        continue;
      }
      const scale = 0.9 + (i % 3) * 0.14;

      // Trunk instance
      dummy.position.set(pos[0], 3.1 * scale, pos[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);

      // Base tree transform for fronds
      dummy.position.set(pos[0], 6.1 * scale, pos[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      parentMat.copy(dummy.matrix);

      for (let f = 0; f < FRONDS_PER_TREE; f += 1) {
        const yaw = (f / FRONDS_PER_TREE) * Math.PI * 2;

        // Upper frond blade
        frondPivot.position.set(0, 0, 0);
        frondPivot.rotation.set(0, yaw, 0);
        frondPivot.scale.set(1, 1, 1);
        frondPivot.updateMatrix();

        dummy.position.set(1.45, 0.25, 0);
        dummy.rotation.set(0, 0, -0.35);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();

        localMat.multiplyMatrices(frondPivot.matrix, dummy.matrix);
        finalMat.multiplyMatrices(parentMat, localMat);
        upperMesh.setMatrixAt(frondIdx, finalMat);

        // Lower drooping frond tip
        dummy.position.set(3.15, -0.45, 0);
        dummy.rotation.set(0, 0, -0.78);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();

        localMat.multiplyMatrices(frondPivot.matrix, dummy.matrix);
        finalMat.multiplyMatrices(parentMat, localMat);
        lowerMesh.setMatrixAt(frondIdx, finalMat);

        frondIdx += 1;
      }
    }

    trunkMesh.instanceMatrix.needsUpdate = true;
    upperMesh.instanceMatrix.needsUpdate = true;
    lowerMesh.instanceMatrix.needsUpdate = true;
  }, []);

  useEffect(() => {
    return () => {
      trunkGeo.dispose();
      upperGeo.dispose();
      lowerGeo.dispose();
      trunkMat.dispose();
      upperMat.dispose();
      lowerMat.dispose();
    };
  }, [trunkGeo, upperGeo, lowerGeo, trunkMat, upperMat, lowerMat]);

  return (
    <group name="instanced_palm_trees">
      <instancedMesh ref={trunkRef} args={[trunkGeo, trunkMat, treeCount]} castShadow />
      <instancedMesh ref={upperFrondRef} args={[upperGeo, upperMat, frondCount]} castShadow />
      <instancedMesh ref={lowerFrondRef} args={[lowerGeo, lowerMat, frondCount]} castShadow />
    </group>
  );
}

/** Gentle rising steam plumes above the main Boiler Chimney in 1 InstancedMesh draw call. */
function BoilerSteamPlume({ reducedMotion }: { reducedMotion: boolean }) {
  const particlesEnabled = useMillStore((state) => state.graphics.particles);
  const isNight = useMillStore((state) => state.lightingMode === 'night');
  const instRef = useRef<THREE.InstancedMesh | null>(null);
  const dummyRef = useRef(new THREE.Object3D());
  const geo = useMemo(() => new THREE.SphereGeometry(0.68, 10, 8), []);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: isNight ? '#C8D8E8' : '#F4F7FA',
        transparent: true,
        opacity: isNight ? 0.2 : 0.32,
        depthWrite: false,
      }),
    [isNight],
  );

  useEffect(() => {
    return () => {
      geo.dispose();
    };
  }, [geo]);

  useEffect(() => {
    return () => {
      mat.dispose();
    };
  }, [mat]);

  useFrame(({ clock }) => {
    const inst = instRef.current;
    if (!inst || !particlesEnabled) {
      return;
    }
    const state = useMillStore.getState();
    const speed = state.isPaused || reducedMotion ? 0.04 : 0.24;
    const t = clock.getElapsedTime() * speed;
    const dummy = dummyRef.current;
    for (let i = 0; i < 6; i += 1) {
      const p = (t + i / 6) % 1;
      dummy.position.set(p * 3.8, p * 7.5, -p * 1.4);
      const s = (0.55 + p * 1.9) * Math.max(0.12, Math.sin(p * Math.PI));
      dummy.scale.set(s, s * 0.78, s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  if (!particlesEnabled) {
    return null;
  }

  return (
    <group position={[-21.4, 15.2, -13.3]}>
      <instancedMesh ref={instRef} args={[geo, mat, 6]} />
    </group>
  );
}

export function MillEnvironment({ reducedMotion }: { reducedMotion: boolean }) {
  const activeView = useMillStore((state) => state.activeView);
  const lightingMode = useMillStore((state) => state.lightingMode);
  const weatherMode = useMillStore((state) => state.weatherMode);
  const isNight = lightingMode === 'night';
  const isRain = weatherMode === 'rain';
  const textures = getMillTextures();

  const zoneEdgeGeometries = useMemo(() => {
    return MILL_ZONES.map((zone) => {
      const box = new THREE.BoxGeometry(zone.boundsSize[0], 0.02, zone.boundsSize[1]);
      const edges = new THREE.EdgesGeometry(box);
      box.dispose();
      return edges;
    });
  }, []);

  useEffect(() => {
    return () => {
      for (const geo of zoneEdgeGeometries) {
        geo.dispose();
      }
    };
  }, [zoneEdgeGeometries]);

  return (
    <group name="mill_environment">
      {/* Tropical palm oil plantation outer terrain */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]} receiveShadow>
        <planeGeometry args={[280, 220]} />
        <meshStandardMaterial
          map={textures.plantationGroundMap}
          color={isNight ? '#5C6B5A' : '#B8C9AE'}
          roughness={0.96}
          metalness={0.02}
        />
      </mesh>

      {/* Subtle architectural engineering grid */}
      <Grid
        position={[0, -0.03, 0]}
        args={[160, 110]}
        cellSize={2}
        cellThickness={0.45}
        cellColor={isNight ? '#1D2939' : '#4C5E4E'}
        sectionSize={10}
        sectionThickness={0.85}
        sectionColor={isNight ? '#293B52' : '#3E5242'}
        fadeDistance={115}
        fadeStrength={1.6}
      />

      {/* Main textured industrial concrete factory apron with PBR roughnessMap & wet rain sheen */}
      <mesh position={[2, 0, 0]} receiveShadow>
        <boxGeometry args={[102, 0.14, 34]} />
        <meshStandardMaterial
          map={textures.concreteMap}
          bumpMap={textures.concreteBump}
          roughnessMap={textures.concreteRoughness}
          bumpScale={0.04}
          color={isNight ? (isRain ? '#69788A' : '#7E8A98') : isRain ? '#AEB8C2' : '#C8D0D8'}
          roughness={isRain ? 0.28 : 0.9}
          metalness={isRain ? 0.22 : 0.05}
        />
      </mesh>

      {/* Textured Asphalt mill access road with wet specular sheen during tropical rain */}
      <mesh position={[-4, 0.05, 13.8]} receiveShadow>
        <boxGeometry args={[124, 0.06, 4.8]} />
        <meshStandardMaterial
          map={textures.asphaltMap}
          roughnessMap={textures.asphaltRoughness}
          color={isNight ? (isRain ? '#7B8898' : '#96A0AB') : isRain ? '#B2BCC6' : '#D5DCE4'}
          roughness={isRain ? 0.22 : 0.86}
          metalness={isRain ? 0.3 : 0.04}
        />
      </mesh>

      {/* 4 Zone concrete foundation pads with active-zone border highlight */}
      {MILL_ZONES.map((zone, idx) => {
        const isActive = activeView === zone.id;
        return (
          <group key={zone.id} position={[zone.boundsCenter[0], 0.05, zone.boundsCenter[2]]}>
            <mesh receiveShadow>
              <boxGeometry args={[zone.boundsSize[0], 0.08, zone.boundsSize[1]]} />
              <meshStandardMaterial
                map={textures.concreteMap}
                bumpMap={textures.concreteBump}
                bumpScale={0.03}
                color={
                  isActive
                    ? isNight
                      ? '#95A5B8'
                      : '#DDE5EE'
                    : isNight
                      ? '#778494'
                      : '#C4CDD6'
                }
                roughness={0.88}
                metalness={0.08}
              />
            </mesh>
            <lineSegments position={[0, 0.05, 0]} geometry={zoneEdgeGeometries[idx]}>
              <lineBasicMaterial color={isActive ? '#E5A00D' : isNight ? '#34475E' : '#586B7E'} />
            </lineSegments>
          </group>
        );
      })}

      {/* Effluent / IPAL stabilization ponds with GLSL animated water & spinning aerators */}
      <group position={[18, 0.02, 23]}>
        <mesh receiveShadow>
          <boxGeometry args={[26, 0.34, 9.2]} />
          <meshStandardMaterial
            map={textures.concreteMap}
            bumpMap={textures.concreteBump}
            roughnessMap={textures.concreteRoughness}
            bumpScale={0.04}
            color={isNight ? '#6F7D8B' : '#B8C2CC'}
            roughness={isRain ? 0.32 : 0.92}
          />
        </mesh>
        <EffluentPondWater reducedMotion={reducedMotion} />
      </group>

      {/* Boiler steam power house */}
      <group position={[-20, 0, -12.5]}>
        <mesh position={[0, 3.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[5.8, 7, 4.6]} />
          <meshStandardMaterial
            map={textures.corrugatedMap}
            bumpMap={textures.corrugatedBump}
            bumpScale={0.05}
            color={isNight ? '#687789' : '#8A9AAC'}
            roughness={0.62}
            metalness={0.45}
          />
        </mesh>
        {[-1.5, 1.5].map((wx) => (
          <mesh key={wx} position={[wx, 2.4, 2.32]}>
            <planeGeometry args={[1.3, 0.85]} />
            <meshStandardMaterial
              color={isNight ? '#FFE5A3' : '#93C5FD'}
              emissive={isNight ? '#F5A623' : '#3B82F6'}
              emissiveIntensity={isNight ? 1.5 : 0.18}
            />
          </mesh>
        ))}
        <mesh position={[-1.4, 9.5, -0.8]} castShadow>
          <cylinderGeometry args={[0.48, 0.62, 11, 18]} />
          <meshStandardMaterial
            map={textures.steelPlateMap}
            color="#8A99AA"
            roughness={0.48}
            metalness={0.6}
          />
        </mesh>
        <mesh position={[1.4, 8.8, -0.8]} castShadow>
          <cylinderGeometry args={[0.42, 0.56, 9.5, 18]} />
          <meshStandardMaterial
            map={textures.steelPlateMap}
            color="#8A99AA"
            roughness={0.48}
            metalness={0.6}
          />
        </mesh>
        <mesh position={[-1.4, 13.8, -0.8]}>
          <cylinderGeometry args={[0.5, 0.5, 0.8, 16]} />
          <meshStandardMaterial map={textures.hazardMap} roughness={0.45} />
        </mesh>
      </group>

      <BoilerSteamPlume reducedMotion={reducedMotion} />
      <InstancedPalmTrees />
    </group>
  );
}
