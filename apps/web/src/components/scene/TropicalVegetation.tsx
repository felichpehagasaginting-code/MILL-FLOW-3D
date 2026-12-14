import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';
import { getMillTextures } from '../../utils/proceduralTextures';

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

const FRONDS_PER_TREE = 11;
const SHRUB_COUNT = 36;

/**
 * Builds an arched, tapered oil-palm frond blade (with V-fold center rib and drooping tip)
 * so silhouettes look organic from both Overview and Ground Walkthrough viewpoints.
 */
function buildCurvedFrondGeometry(): THREE.BufferGeometry {
  const segs = 10;
  const length = 4.4;
  const maxWidth = 0.72;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const x = t * length;
    // Graceful upward arch near crown then natural tropical droop toward tip
    const y = Math.sin(t * Math.PI * 0.85) * 0.82 - t * t * 1.15;
    const halfW = Math.sin(t * Math.PI) * maxWidth * (1 - t * 0.25);

    // Left edge, center rib (slightly raised), right edge
    positions.push(x, y - halfW * 0.22, -halfW);
    uvs.push(t, 0);

    positions.push(x, y + 0.06, 0);
    uvs.push(t, 0.5);

    positions.push(x, y - halfW * 0.22, halfW);
    uvs.push(t, 1);

    if (i < segs) {
      const row = i * 3;
      const next = (i + 1) * 3;
      indices.push(row, next, row + 1);
      indices.push(row + 1, next, next + 1);
      indices.push(row + 1, next + 1, row + 2);
      indices.push(row + 2, next + 1, next + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Instanced realistic oil-palm trees (diamond bark trunks + curved arched fronds
 * with wind sway) + perimeter tropical shrubs in 3 draw calls total.
 */
export function TropicalVegetation({ reducedMotion }: { reducedMotion: boolean }) {
  const shadows = useMillStore((state) => state.graphics.shadows);
  const textures = getMillTextures();

  const trunkRef = useRef<THREE.InstancedMesh | null>(null);
  const frondRef = useRef<THREE.InstancedMesh | null>(null);
  const shrubRef = useRef<THREE.InstancedMesh | null>(null);
  const crownGroupRef = useRef<THREE.Group | null>(null);

  const treeCount = PALM_TREE_COORDS.length;
  const frondCount = treeCount * FRONDS_PER_TREE;

  const geos = useMemo(
    () => ({
      trunk: new THREE.CylinderGeometry(0.25, 0.44, 6.4, 10, 4),
      frond: buildCurvedFrondGeometry(),
      shrub: new THREE.DodecahedronGeometry(0.82, 1),
    }),
    [],
  );

  const mats = useMemo(
    () => ({
      trunk: new THREE.MeshStandardMaterial({
        map: textures.palmBarkMap,
        normalMap: textures.palmBarkNormal,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughness: 0.92,
      }),
      frond: new THREE.MeshStandardMaterial({
        color: '#2F5E2B',
        roughness: 0.72,
        metalness: 0.04,
        side: THREE.DoubleSide,
      }),
      shrub: new THREE.MeshStandardMaterial({
        color: '#264D24',
        roughness: 0.9,
      }),
    }),
    [textures.palmBarkMap, textures.palmBarkNormal],
  );

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [geos, mats]);

  useEffect(() => {
    const trunkMesh = trunkRef.current;
    const frondMesh = frondRef.current;
    const shrubMesh = shrubRef.current;
    if (!trunkMesh || !frondMesh || !shrubMesh) return;

    const parentMat = new THREE.Matrix4();
    const localMat = new THREE.Matrix4();
    const finalMat = new THREE.Matrix4();
    const dummy = new THREE.Object3D();
    const frondPivot = new THREE.Object3D();

    let frondIdx = 0;
    for (let i = 0; i < PALM_TREE_COORDS.length; i += 1) {
      const pos = PALM_TREE_COORDS[i];
      if (!pos) continue;
      const scale = 0.92 + (i % 3) * 0.14;
      const leanX = ((i % 5) - 2) * 0.025;
      const leanZ = ((i % 4) - 1.5) * 0.02;

      dummy.position.set(pos[0], 3.15 * scale, pos[2]);
      dummy.rotation.set(leanZ, i * 0.7, leanX);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(pos[0] + leanX * 3.2, 6.25 * scale, pos[2] - leanZ * 3.2);
      dummy.rotation.set(0, i * 0.6, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      parentMat.copy(dummy.matrix);

      for (let f = 0; f < FRONDS_PER_TREE; f += 1) {
        const tier = f < 5 ? 0 : 1; // Upper crown ring + lower fuller ring
        const yaw =
          (f / (tier === 0 ? 5 : 6)) * Math.PI * 2 + (tier === 1 ? 0.52 : 0);
        const pitch = tier === 0 ? 0.24 : -0.14;

        frondPivot.position.set(0, tier === 0 ? 0.22 : -0.08, 0);
        frondPivot.rotation.set(0, yaw, pitch);
        frondPivot.scale.setScalar(tier === 0 ? 0.88 : 1.06);
        frondPivot.updateMatrix();

        localMat.copy(frondPivot.matrix);
        finalMat.multiplyMatrices(parentMat, localMat);
        frondMesh.setMatrixAt(frondIdx, finalMat);
        frondIdx += 1;
      }
    }

    // 36 perimeter tropical shrubs around fence line & outer plantation edge
    for (let s = 0; s < SHRUB_COUNT; s += 1) {
      const side = s % 3;
      const t = (s / SHRUB_COUNT) * 2 - 1;
      const sx = side === 0 ? t * 56 : side === 1 ? -55 + (s % 4) * 1.4 : 54.5 - (s % 3) * 1.2;
      const sz = side === 0 ? -24.5 - (s % 3) * 1.1 : t * 22;
      const sc = 0.65 + (s % 5) * 0.2;
      dummy.position.set(sx, 0.35 * sc, sz);
      dummy.rotation.set(0, s * 1.3, 0);
      dummy.scale.set(sc * 1.35, sc * 0.72, sc * 1.25);
      dummy.updateMatrix();
      shrubMesh.setMatrixAt(s, dummy.matrix);
    }

    trunkMesh.instanceMatrix.needsUpdate = true;
    frondMesh.instanceMatrix.needsUpdate = true;
    shrubMesh.instanceMatrix.needsUpdate = true;
  }, []);

  // Gentle wind sway on palm crowns (stronger during tropical rain)
  useFrame(({ clock }) => {
    const group = crownGroupRef.current;
    if (!group || reducedMotion) return;
    const state = useMillStore.getState();
    if (state.isPaused) return;
    const isRain = state.weatherMode === 'rain';
    const t = clock.getElapsedTime();
    const amp = isRain ? 0.022 : 0.008;
    const freq = isRain ? 2.6 : 1.1;
    group.rotation.z = Math.sin(t * freq) * amp;
    group.rotation.x = Math.cos(t * freq * 0.8) * amp * 0.65;
  });

  return (
    <group name="tropical_vegetation">
      <instancedMesh
        ref={trunkRef}
        args={[geos.trunk, mats.trunk, treeCount]}
        castShadow={shadows}
        receiveShadow
      />
      <group ref={crownGroupRef}>
        <instancedMesh
          ref={frondRef}
          args={[geos.frond, mats.frond, frondCount]}
          castShadow={shadows}
        />
      </group>
      <instancedMesh
        ref={shrubRef}
        args={[geos.shrub, mats.shrub, SHRUB_COUNT]}
        receiveShadow
      />
    </group>
  );
}
