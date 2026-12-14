import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

interface ShadowSpot {
  x: number;
  z: number;
  rx: number;
  rz: number;
}

const CONTACT_SPOTS: readonly ShadowSpot[] = [
  { x: -39, z: 8, rx: 11.5, rz: 6.2 },       // Weighbridge #1
  { x: -27.5, z: -2, rx: 9.2, rz: 11.5 },    // Loading Ramp
  { x: -14, z: -5.5, rx: 11.5, rz: 4.8 },    // Sterilizer #1
  { x: -14, z: 5.5, rx: 11.5, rz: 4.8 },     // Sterilizer #2
  { x: -3.5, z: -4.5, rx: 7.4, rz: 5.8 },    // Thresher
  { x: -2.5, z: 5, rx: 6.8, rz: 6.2 },       // Digester & Press
  { x: 9.5, z: -5, rx: 6.0, rz: 5.2 },       // Sand Trap
  { x: 15.5, z: 2, rx: 7.8, rz: 7.8 },       // CST
  { x: 21, z: -4.5, rx: 6.2, rz: 5.6 },      // Vacuum Dryer
  { x: 31.5, z: -7.5, rx: 9.4, rz: 9.4 },    // CPO Tank #1
  { x: 39.5, z: -0.5, rx: 10.2, rz: 10.2 },  // CPO Tank #2
  { x: 31.5, z: 7.5, rx: 9.4, rz: 9.4 },     // CPO Tank #3
  { x: -20, z: -12.5, rx: 8.6, rz: 7.0 },    // Boiler House
  { x: 45.2, z: 11.4, rx: 8.8, rz: 3.6 },    // CPO Export Tanker
  { x: -49.5, z: 10.3, rx: 5.2, rz: 4.4 },   // West Gatehouse
] as const;

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(6, 10, 16, 0.56)');
    grad.addColorStop(0.55, 'rgba(6, 10, 16, 0.28)');
    grad.addColorStop(1, 'rgba(6, 10, 16, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft Ground Contact AO Decals beneath all major mill structures in 1 InstancedMesh draw call.
 * Keeps machinery visually grounded even when dynamic shadow maps are disabled on Smooth preset.
 */
export function GroundContactShadows() {
  const instRef = useRef<THREE.InstancedMesh | null>(null);
  const tex = useMemo(() => createContactShadowTexture(), []);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    [tex],
  );

  useEffect(() => {
    return () => {
      tex.dispose();
      geo.dispose();
      mat.dispose();
    };
  }, [tex, geo, mat]);

  useEffect(() => {
    const inst = instRef.current;
    if (!inst) {
      return;
    }
    const dummy = new THREE.Object3D();
    CONTACT_SPOTS.forEach((spot, i) => {
      dummy.position.set(spot.x, 0.11, spot.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(spot.rx, spot.rz, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
  }, []);

  return <instancedMesh ref={instRef} name="ground_contact_shadows" args={[geo, mat, CONTACT_SPOTS.length]} />;
}
