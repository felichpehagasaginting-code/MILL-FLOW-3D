import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';

function createStencilTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 192);
    ctx.fillStyle = 'rgba(11, 15, 20, 0.55)';
    ctx.fillRect(16, 20, 480, 152);
    ctx.strokeStyle = '#E5A00D';
    ctx.lineWidth = 6;
    ctx.strokeRect(20, 24, 472, 144);

    ctx.fillStyle = '#EDF2F7';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 78);

    ctx.fillStyle = '#E5A00D';
    ctx.font = 'bold 30px monospace';
    ctx.fillText(subtitle, 256, 134);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createWayfindingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = '#E5A00D';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 500, 180);

    ctx.fillStyle = '#E5A00D';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DIREKTORI ZONA PKS', 256, 44);

    ctx.fillStyle = '#EDF2F7';
    ctx.font = 'bold 24px monospace';
    ctx.fillText('← ZONA 1 TIMBANG  |  ZONA 2 PROSES ↑', 256, 102);
    ctx.fillStyle = '#7CC4FA';
    ctx.fillText('ZONA 3 PEMURNIAN ↑  |  ZONA 4 TANGKI →', 256, 148);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSafetyLedTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#080D14';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#2BB673';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 148);

    ctx.fillStyle = '#2BB673';
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('UTAMAKAN KESELAMATAN K3', 256, 54);

    ctx.fillStyle = '#FACC15';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('ZERO ACCIDENT · 365 HARI AMAN', 256, 114);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const TANK_STENCIL_SPECS = [
  { id: 'cpo_tank_01', x: 31.5, z: -7.5, radius: 3.56, y: 5.8, title: 'CPO-01', sub: 'KAP. 2000 TON' },
  { id: 'cpo_tank_02', x: 39.5, z: -0.5, radius: 3.86, y: 6.2, title: 'CPO-02', sub: 'UTAMA · 2000T' },
  { id: 'cpo_tank_03', x: 31.5, z: 7.5, radius: 3.56, y: 5.8, title: 'CPO-03', sub: 'DISPATCH · 2000T' },
] as const;

/**
 * 3D curved Tank ID stencils on all 3 CPO Storage Tanks, intersection zone wayfinding
 * signboards, and a backlit K3 Safety LED Marquee near the main logistics avenue.
 */
export function IndustrialSignage() {
  const xrayTankIds = useMillStore((state) => state.xrayTankIds);
  const isNight = useMillStore((state) => state.lightingMode === 'night');

  const textures = useMemo(
    () => ({
      tanks: TANK_STENCIL_SPECS.map((t) => createStencilTexture(t.title, t.sub)),
      wayfinding: createWayfindingTexture(),
      safetyLed: createSafetyLedTexture(),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      textures.tanks.forEach((t) => t.dispose());
      textures.wayfinding.dispose();
      textures.safetyLed.dispose();
    };
  }, [textures]);

  return (
    <group name="industrial_signage">
      {/* Curved Stencil Labels mounted onto CPO Storage Tank shells (hidden while X-Ray is on) */}
      {TANK_STENCIL_SPECS.map((tank, idx) => {
        if (xrayTankIds[tank.id]) return null;
        return (
          <mesh
            key={tank.id}
            position={[tank.x, tank.y, tank.z]}
            rotation={[0, -Math.PI * 0.16, 0]}
          >
            <cylinderGeometry
              args={[tank.radius, tank.radius, 1.85, 20, 1, true, -0.52, 1.04]}
            />
            <meshStandardMaterial
              map={textures.tanks[idx]}
              transparent
              roughness={0.45}
              metalness={0.25}
              depthWrite={false}
            />
          </mesh>
        );
      })}

      {/* Zone Wayfinding Signboard at Central Factory Intersection */}
      <group position={[-4.5, 0, 10.6]}>
        <mesh position={[-1.2, 1.5, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 3.0, 8]} />
          <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.7} />
        </mesh>
        <mesh position={[1.2, 1.5, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 3.0, 8]} />
          <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.7} />
        </mesh>
        <mesh position={[0, 2.55, 0]}>
          <boxGeometry args={[3.1, 1.15, 0.1]} />
          <meshStandardMaterial color="#1E293B" roughness={0.5} metalness={0.5} />
        </mesh>
        <mesh position={[0, 2.55, 0.056]}>
          <planeGeometry args={[2.98, 1.05]} />
          <meshStandardMaterial
            map={textures.wayfinding}
            emissive="#CBD5E1"
            emissiveMap={textures.wayfinding}
            emissiveIntensity={isNight ? 0.65 : 0.12}
          />
        </mesh>
      </group>

      {/* Backlit K3 Safety LED Marquee near Weighbridge / Main Access Road */}
      <group position={[-25.5, 0, 15.8]} rotation={[0, Math.PI, 0]}>
        <mesh position={[-1.6, 1.85, 0]}>
          <boxGeometry args={[0.14, 3.7, 0.14]} />
          <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.7} />
        </mesh>
        <mesh position={[1.6, 1.85, 0]}>
          <boxGeometry args={[0.14, 3.7, 0.14]} />
          <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.7} />
        </mesh>
        <mesh position={[0, 3.15, 0]}>
          <boxGeometry args={[3.8, 1.2, 0.16]} />
          <meshStandardMaterial color="#0F172A" roughness={0.4} metalness={0.6} />
        </mesh>
        <mesh position={[0, 3.15, 0.088]}>
          <planeGeometry args={[3.65, 1.08]} />
          <meshStandardMaterial
            map={textures.safetyLed}
            emissive="#FFFFFF"
            emissiveMap={textures.safetyLed}
            emissiveIntensity={isNight ? 1.35 : 0.45}
          />
        </mesh>
      </group>
    </group>
  );
}
