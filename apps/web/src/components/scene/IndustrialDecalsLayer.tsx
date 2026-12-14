import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

function createZebraTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 128);
    ctx.fillStyle = 'rgba(235, 240, 246, 0.72)';
    for (let y = 10; y < 120; y += 22) {
      ctx.fillRect(14, y, 228, 12);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createArrowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 128);
    ctx.fillStyle = 'rgba(229, 160, 13, 0.74)';
    ctx.beginPath();
    ctx.moveTo(28, 46);
    ctx.lineTo(160, 46);
    ctx.lineTo(160, 20);
    ctx.lineTo(232, 64);
    ctx.lineTo(160, 108);
    ctx.lineTo(160, 82);
    ctx.lineTo(28, 82);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createGrimeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
    grad.addColorStop(0, 'rgba(18, 14, 10, 0.56)');
    grad.addColorStop(0.55, 'rgba(34, 24, 14, 0.28)');
    grad.addColorStop(1, 'rgba(34, 24, 14, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTireTracksTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(10, 12, 15, 0.34)';
    ctx.fillRect(0, 18, 512, 22);
    ctx.fillRect(0, 88, 512, 22);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Industrial weathering, grime/oil stains, tire skid marks on weighbridge approach,
 * and K3 pedestrian zebra crossings & directional road arrows.
 */
export function IndustrialDecalsLayer() {
  const textures = useMemo(
    () => ({
      zebra: createZebraTexture(),
      arrow: createArrowTexture(),
      grime: createGrimeTexture(),
      tires: createTireTracksTexture(),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      Object.values(textures).forEach((t) => t.dispose());
    };
  }, [textures]);

  return (
    <group name="industrial_decals_layer">
      {/* K3 Pedestrian Zebra Crossings across main factory access road */}
      {[-22, 6, 26].map((zx) => (
        <mesh key={zx} position={[zx, 0.085, 13.0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
          <planeGeometry args={[4.4, 2.2]} />
          <meshBasicMaterial map={textures.zebra} transparent depthWrite={false} />
        </mesh>
      ))}

      {/* Directional Truck Flow Arrows on access road */}
      {[-36, -6, 18, 38].map((ax) => (
        <mesh key={ax} position={[ax, 0.086, 13.0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[3.4, 1.4]} />
          <meshBasicMaterial map={textures.arrow} transparent depthWrite={false} />
        </mesh>
      ))}

      {/* Truck tire tracks leading into Weighbridge & Loading Ramp */}
      <mesh position={[-39, 0.084, 8.0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[12.5, 2.7]} />
        <meshBasicMaterial map={textures.tires} transparent depthWrite={false} />
      </mesh>
      <mesh position={[-31.5, 0.084, 3.0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
        <planeGeometry args={[8.5, 2.6]} />
        <meshBasicMaterial map={textures.tires} transparent depthWrite={false} />
      </mesh>

      {/* Industrial Oil / Grime Weathering Patches under Digester, CST, Sterilizers & Tank Farm */}
      {(
        [
          [-2.5, 5.0, 5.8],
          [15.5, 2.0, 6.2],
          [-14.0, -5.5, 5.2],
          [-14.0, 5.5, 5.2],
          [31.5, -7.5, 8.4],
          [39.5, -0.5, 9.0],
          [31.5, 7.5, 8.4],
        ] as const
      ).map(([gx, gz, size], idx) => (
        <mesh key={idx} position={[gx, 0.078, gz]} rotation={[-Math.PI / 2, 0, idx * 0.7]}>
          <planeGeometry args={[size, size]} />
          <meshBasicMaterial map={textures.grime} transparent depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
