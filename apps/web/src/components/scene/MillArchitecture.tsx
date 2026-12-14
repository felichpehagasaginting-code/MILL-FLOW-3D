import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';

const PORTAL_X = [-20, -10, 0, 10, 20] as const;

const TANK_STAIRS = [
  { x: 31.5, z: -7.5, radius: 3.92, height: 9.2, steps: 28, startAngle: 0.4 },
  { x: 39.5, z: -0.5, radius: 4.22, height: 10.0, steps: 32, startAngle: 2.2 },
  { x: 31.5, z: 7.5, radius: 3.92, height: 9.2, steps: 28, startAngle: -0.8 },
] as const;

const TOTAL_STAIR_STEPS = TANK_STAIRS.reduce((acc, t) => acc + t.steps, 0);

/**
 * Industrial open-bay steel portal frames & roof trusses over Zones 2–3,
 * spiral staircases + safety yellow handrails wrapping all 3 CPO tanks, and
 * an elevated operator catwalk — batched into 6 InstancedMesh draw calls.
 */
export function MillArchitecture() {
  const shadows = useMillStore((state) => state.graphics.shadows);

  const colRef = useRef<THREE.InstancedMesh | null>(null);
  const rafterRef = useRef<THREE.InstancedMesh | null>(null);
  const purlinRef = useRef<THREE.InstancedMesh | null>(null);
  const treadRef = useRef<THREE.InstancedMesh | null>(null);
  const railPostRef = useRef<THREE.InstancedMesh | null>(null);

  const geos = useMemo(
    () => ({
      col: new THREE.BoxGeometry(0.32, 10.4, 0.32),
      rafter: new THREE.BoxGeometry(0.24, 0.36, 22.8),
      purlin: new THREE.BoxGeometry(40.4, 0.16, 0.16),
      tread: new THREE.BoxGeometry(0.92, 0.08, 0.44),
      railPost: new THREE.CylinderGeometry(0.035, 0.035, 1.05, 6),
    }),
    [],
  );

  const mats = useMemo(
    () => ({
      steel: new THREE.MeshStandardMaterial({ color: '#4E5F73', roughness: 0.48, metalness: 0.72 }),
      tread: new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.55, metalness: 0.65 }),
      yellow: new THREE.MeshStandardMaterial({ color: '#E5A00D', roughness: 0.45, metalness: 0.38 }),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [geos, mats]);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    // 1. Open-bay steel portal columns (5 frames x 2 sides = 10 columns)
    let colIdx = 0;
    for (const px of PORTAL_X) {
      for (const pz of [-11.2, 11.2]) {
        dummy.position.set(px, 5.2, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        colRef.current?.setMatrixAt(colIdx, dummy.matrix);
        colIdx += 1;
      }
    }

    // 2. Overhead steel roof truss girders spanning north-south
    PORTAL_X.forEach((px, i) => {
      dummy.position.set(px, 10.45, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      rafterRef.current?.setMatrixAt(i, dummy.matrix);
    });

    // 3. Longitudinal roof purlins connecting frames west-east (5 lines)
    [-10.5, -5.2, 0, 5.2, 10.5].forEach((pz, i) => {
      dummy.position.set(0, 10.72, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      purlinRef.current?.setMatrixAt(i, dummy.matrix);
    });

    // 4. Spiral staircase treads + yellow handrail stanchions around all 3 CPO Tanks
    let stepIdx = 0;
    for (const tank of TANK_STAIRS) {
      const arcSpan = Math.PI * 1.15;
      for (let s = 0; s < tank.steps; s += 1) {
        const frac = s / (tank.steps - 1);
        const angle = tank.startAngle + frac * arcSpan;
        const y = 0.65 + frac * (tank.height - 0.5);
        const sx = tank.x + Math.cos(angle) * tank.radius;
        const sz = tank.z + Math.sin(angle) * tank.radius;

        dummy.position.set(sx, y, sz);
        dummy.rotation.set(0, -angle, 0);
        dummy.updateMatrix();
        treadRef.current?.setMatrixAt(stepIdx, dummy.matrix);

        const rx = tank.x + Math.cos(angle) * (tank.radius + 0.42);
        const rz = tank.z + Math.sin(angle) * (tank.radius + 0.42);
        dummy.position.set(rx, y + 0.54, rz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        railPostRef.current?.setMatrixAt(stepIdx, dummy.matrix);

        stepIdx += 1;
      }
    }

    [colRef, rafterRef, purlinRef, treadRef, railPostRef].forEach((ref) => {
      if (ref.current) {
        ref.current.instanceMatrix.needsUpdate = true;
      }
    });
  }, []);

  return (
    <group name="mill_industrial_architecture">
      <instancedMesh
        ref={colRef}
        args={[geos.col, mats.steel, PORTAL_X.length * 2]}
        castShadow={shadows}
      />
      <instancedMesh ref={rafterRef} args={[geos.rafter, mats.steel, PORTAL_X.length]} />
      <instancedMesh ref={purlinRef} args={[geos.purlin, mats.steel, 5]} />
      <instancedMesh ref={treadRef} args={[geos.tread, mats.tread, TOTAL_STAIR_STEPS]} />
      <instancedMesh ref={railPostRef} args={[geos.railPost, mats.yellow, TOTAL_STAIR_STEPS]} />

      {/* Elevated steel operator catwalk & pipe-rack bridge linking Zone 2 -> Zone 3 -> Zone 4 */}
      <group position={[6, 4.75, -10.8]}>
        <mesh>
          <boxGeometry args={[46, 0.14, 1.35]} />
          <meshStandardMaterial color="#58697B" roughness={0.55} metalness={0.68} />
        </mesh>
        <mesh position={[0, 0.95, 0.64]}>
          <boxGeometry args={[46, 0.08, 0.08]} />
          <meshStandardMaterial color="#E5A00D" roughness={0.45} metalness={0.38} />
        </mesh>
        <mesh position={[0, 0.95, -0.64]}>
          <boxGeometry args={[46, 0.08, 0.08]} />
          <meshStandardMaterial color="#E5A00D" roughness={0.45} metalness={0.38} />
        </mesh>
      </group>
    </group>
  );
}
