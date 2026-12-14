import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';

interface HexCellSpec {
  cx: number;
  cz: number;
}

const HEX_RADIUS = 3.2;
const HEX_HORIZ_STEP = HEX_RADIUS * 1.78;
const HEX_VERT_STEP = HEX_RADIUS * 1.54;

/** Generates a neat flat-top hexagonal lattice covering all 4 mill zones (~120 cells, 1 draw call). */
function buildMillHexGrid(): HexCellSpec[] {
  const cells: HexCellSpec[] = [];
  let row = 0;
  for (let z = -15.5; z <= 15.5; z += HEX_VERT_STEP) {
    const xOffset = (row % 2) * (HEX_HORIZ_STEP * 0.5);
    for (let x = -46; x <= 46; x += HEX_HORIZ_STEP) {
      cells.push({ cx: x + xOffset, cz: z });
    }
    row += 1;
  }
  return cells;
}

const tempObj = new THREE.Object3D();
const tempColor = new THREE.Color();
const COLOR_IDLE = new THREE.Color('#1E344D');
const COLOR_WARN = new THREE.Color('#F59E0B');
const COLOR_CRIT = new THREE.Color('#FF2E3B');

/**
 * Renders the H3 Hexagonal Spatial Anomaly Heatmap over the factory surface in a
 * SINGLE WebGL draw call via THREE.InstancedMesh.
 */
export function H3HeatmapLayer({ reducedMotion }: { reducedMotion: boolean }) {
  const visible = useMillStore((state) => state.h3HeatmapEnabled);
  const anomalies = useMillStore((state) => state.anomalies);
  const meshRef = useRef<THREE.InstancedMesh | null>(null);

  const cells = useMemo(() => buildMillHexGrid(), []);
  const geometry = useMemo(() => new THREE.CylinderGeometry(HEX_RADIUS * 0.92, HEX_RADIUS * 0.92, 1, 6), []);
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    [],
  );

  // Pre-compute per-cell severity heat whenever anomalies update
  const cellHeats = useMemo(() => {
    const heats = new Float32Array(cells.length);
    const coreRadius = HEX_RADIUS * 1.28;
    const haloRadius = 11.5;
    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      if (!cell) {
        continue;
      }
      let maxHeat = 0;
      for (const anom of anomalies) {
        const dx = cell.cx - anom.position_3d[0];
        const dz = cell.cz - anom.position_3d[2];
        const dist = Math.hypot(dx, dz);
        if (dist <= coreRadius) {
          // Direct hit on the anomaly's H3 cell preserves full severity
          if (anom.severity > maxHeat) {
            maxHeat = anom.severity;
          }
        } else if (dist < haloRadius) {
          // Smooth neighbor-ring attenuation from core edge to halo boundary
          const falloff = Math.max(0, 1 - (dist - coreRadius) / (haloRadius - coreRadius));
          const weighted = anom.severity * (0.28 + 0.56 * falloff);
          if (weighted > maxHeat) {
            maxHeat = weighted;
          }
        }
      }
      heats[i] = maxHeat;
    }
    return heats;
  }, [cells, anomalies]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(({ clock }) => {
    const inst = meshRef.current;
    if (!inst || !visible) {
      return;
    }

    const t = clock.getElapsedTime();
    const pulse = reducedMotion ? 0 : 0.5 + 0.5 * Math.sin(t * 3.6);

    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      const heat = cellHeats[i] ?? 0;
      if (!cell) {
        continue;
      }

      const isHot = heat >= 0.68;
      const height = heat > 0.05 ? 0.24 + heat * 1.45 + (isHot ? pulse * 0.28 : 0) : 0.09;

      tempObj.position.set(cell.cx, 0.14 + height * 0.5, cell.cz);
      tempObj.scale.set(1, height, 1);
      tempObj.updateMatrix();
      inst.setMatrixAt(i, tempObj.matrix);

      if (heat < 0.08) {
        tempColor.copy(COLOR_IDLE);
      } else if (heat < 0.58) {
        tempColor.copy(COLOR_IDLE).lerp(COLOR_WARN, Math.min(1, heat / 0.58));
      } else {
        tempColor.copy(COLOR_WARN).lerp(COLOR_CRIT, Math.min(1, (heat - 0.58) / 0.24));
      }
      inst.setColorAt(i, tempColor);
    }

    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) {
      inst.instanceColor.needsUpdate = true;
    }
  });

  if (!visible) {
    return null;
  }

  return (
    <instancedMesh
      ref={meshRef}
      name="h3_hexagonal_heatmap"
      args={[geometry, material, cells.length]}
      renderOrder={1}
    />
  );
}
