import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';

const VALVE_POSITIONS: readonly [number, number, number][] = [
  [-15.5, 5.4, -10.5],
  [-19.5, 5.4, 5.5],
  [3.5, 2.2, 5.0],
  [3.5, 4.2, -5.0],
  [13.0, 3.1, -5.0],
  [13.0, 6.2, 2.0],
  [19.2, 5.6, 2.0],
  [26.5, 2.4, -4.5],
  [26.5, 2.4, -7.5],
  [26.5, 2.4, -0.5],
  [26.5, 2.4, 7.5],
  [36.2, 2.4, -0.5],
];

const SCADA_PANELS: readonly [number, number, number, number][] = [
  [-21.2, 1.45, 7.6, 0],
  [-10.2, 1.45, 8.8, 0],
  [-0.2, 1.45, 8.8, 0],
  [10.2, 1.45, 8.8, 0],
  [20.2, 1.45, 8.8, 0],
  [26.2, 1.45, 9.4, -Math.PI / 2],
];

const APAR_COLUMNS: readonly [number, number][] = [
  [-20, 11.2],
  [-10, 11.2],
  [0, 11.2],
  [10, 11.2],
  [20, 11.2],
  [-10, -11.2],
  [0, -11.2],
  [10, -11.2],
];

const OIL_DRUMS: readonly [number, number, number][] = [
  [-23.5, 0.52, -7.8],
  [-22.7, 0.52, -7.5],
  [-23.1, 0.52, -8.4],
  [5.4, 0.52, -9.8],
  [6.2, 0.52, -9.5],
  [25.6, 0.52, -10.2],
  [26.4, 0.52, -9.9],
  [26.0, 0.52, -10.8],
];

/**
 * Instanced close-range industrial micro-props for Ground Walkthrough immersion:
 * red pipe handwheel valves, local SCADA LED panels, red APAR fire extinguishers on portal columns,
 * and workshop oil drums — batched into 6 draw calls total.
 */
export function IndustrialMicroProps() {
  const shadows = useMillStore((state) => state.graphics.shadows);

  const valveRef = useRef<THREE.InstancedMesh | null>(null);
  const scadaBoxRef = useRef<THREE.InstancedMesh | null>(null);
  const scadaScreenRef = useRef<THREE.InstancedMesh | null>(null);
  const aparRef = useRef<THREE.InstancedMesh | null>(null);
  const drumRef = useRef<THREE.InstancedMesh | null>(null);

  const geos = useMemo(
    () => ({
      valve: new THREE.TorusGeometry(0.32, 0.045, 8, 16),
      scadaBox: new THREE.BoxGeometry(0.72, 1.25, 0.36),
      scadaScreen: new THREE.PlaneGeometry(0.46, 0.34),
      apar: new THREE.CylinderGeometry(0.11, 0.11, 0.58, 10),
      drum: new THREE.CylinderGeometry(0.32, 0.32, 0.92, 12),
    }),
    [],
  );

  const mats = useMemo(
    () => ({
      valve: new THREE.MeshStandardMaterial({
        color: '#DC2626',
        roughness: 0.42,
        metalness: 0.45,
      }),
      scadaBox: new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.48,
        metalness: 0.65,
      }),
      scadaScreen: new THREE.MeshStandardMaterial({
        color: '#0F2922',
        emissive: '#2BB673',
        emissiveIntensity: 1.4,
        roughness: 0.2,
      }),
      apar: new THREE.MeshStandardMaterial({
        color: '#B91C1C',
        roughness: 0.35,
        metalness: 0.35,
      }),
      drum: new THREE.MeshStandardMaterial({
        color: '#1D4ED8',
        roughness: 0.52,
        metalness: 0.55,
      }),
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

    VALVE_POSITIONS.forEach(([x, y, z], i) => {
      dummy.position.set(x, y + 0.32, z);
      dummy.rotation.set(Math.PI / 2, 0, i * 0.4);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      valveRef.current?.setMatrixAt(i, dummy.matrix);
    });

    SCADA_PANELS.forEach(([x, y, z, rotY], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      scadaBoxRef.current?.setMatrixAt(i, dummy.matrix);

      // Glowing HMI status screen slightly in front of cabinet face
      const sx = x + Math.sin(rotY) * 0.19;
      const sz = z + Math.cos(rotY) * 0.19;
      dummy.position.set(sx, y + 0.24, sz);
      dummy.rotation.set(0, rotY, 0);
      dummy.updateMatrix();
      scadaScreenRef.current?.setMatrixAt(i, dummy.matrix);
    });

    APAR_COLUMNS.forEach(([cx, cz], i) => {
      const zOff = cz > 0 ? 0.24 : -0.24;
      dummy.position.set(cx, 1.35, cz + zOff);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      aparRef.current?.setMatrixAt(i, dummy.matrix);
    });

    OIL_DRUMS.forEach(([dx, dy, dz], i) => {
      dummy.position.set(dx, dy, dz);
      dummy.rotation.set(0, i * 0.6, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      drumRef.current?.setMatrixAt(i, dummy.matrix);
    });

    [valveRef, scadaBoxRef, scadaScreenRef, aparRef, drumRef].forEach((ref) => {
      if (ref.current) {
        ref.current.instanceMatrix.needsUpdate = true;
      }
    });
  }, []);

  return (
    <group name="industrial_micro_props">
      <instancedMesh
        ref={valveRef}
        args={[geos.valve, mats.valve, VALVE_POSITIONS.length]}
        castShadow={shadows}
      />
      <instancedMesh
        ref={scadaBoxRef}
        args={[geos.scadaBox, mats.scadaBox, SCADA_PANELS.length]}
        castShadow={shadows}
        receiveShadow
      />
      <instancedMesh
        ref={scadaScreenRef}
        args={[geos.scadaScreen, mats.scadaScreen, SCADA_PANELS.length]}
      />
      <instancedMesh
        ref={aparRef}
        args={[geos.apar, mats.apar, APAR_COLUMNS.length]}
        castShadow={shadows}
      />
      <instancedMesh
        ref={drumRef}
        args={[geos.drum, mats.drum, OIL_DRUMS.length]}
        castShadow={shadows}
        receiveShadow
      />
    </group>
  );
}
