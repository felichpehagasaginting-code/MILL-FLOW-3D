import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';
import { getMillTextures } from '../../utils/proceduralTextures';

interface FenceSegment {
  x: number;
  z: number;
  rotY: number;
}

function buildPerimeterFence(): { posts: [number, number][]; rails: FenceSegment[] } {
  const posts: [number, number][] = [];
  const rails: FenceSegment[] = [];
  const step = 6.0;

  // North boundary (z = -17.4, x = -50..54)
  for (let x = -50; x <= 52; x += step) {
    posts.push([x, -17.4]);
    if (x + step <= 54) {
      rails.push({ x: x + step / 2, z: -17.4, rotY: 0 });
    }
  }
  // East boundary (x = 53.5, z = -17.4..17.4)
  for (let z = -17.4; z <= 17.4; z += step) {
    posts.push([53.5, z]);
    if (z + step <= 18) {
      rails.push({ x: 53.5, z: z + step / 2, rotY: Math.PI / 2 });
    }
  }
  // West boundary north of access road (x = -50.5, z = -17.4..9.6)
  for (let z = -17.4; z <= 9.6; z += step) {
    posts.push([-50.5, z]);
    if (z + step <= 10.2) {
      rails.push({ x: -50.5, z: z + step / 2, rotY: Math.PI / 2 });
    }
  }
  return { posts, rails };
}

function createBacklitMonumentTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0B121B';
    ctx.fillRect(0, 0, 512, 144);
    ctx.strokeStyle = '#E5A00D';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 502, 134);

    ctx.fillStyle = '#E5A00D';
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MILL-FLOW 3D', 256, 68);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 21px sans-serif';
    ctx.fillText('PALM OIL MILL · DIGITAL TWIN PKS', 256, 108);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSafetySignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#E5A00D';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#0B0F14';
    ctx.fillRect(8, 8, 240, 112);
    ctx.fillStyle = '#E5A00D';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('UTAMAKAN K3', 128, 46);
    ctx.fillStyle = '#EDF2F7';
    ctx.font = '600 17px sans-serif';
    ctx.fillText('WAJIB HELM & ROMPI', 128, 76);
    ctx.fillText('MAX 15 KM/JAM', 128, 102);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Factory perimeter security fence (instanced), West Security Gatehouse + boom,
 * K3 safety signage, and backlit 3D entrance monument "MILL-FLOW 3D".
 */
export function MillPerimeter() {
  const lightingMode = useMillStore((state) => state.lightingMode);
  const skyTime = useMillStore((state) => state.skyTime);
  const shadows = useMillStore((state) => state.graphics.shadows);
  const isLit = lightingMode === 'night' || skyTime === 'sunset';
  const textures = getMillTextures();

  const fence = useMemo(() => buildPerimeterFence(), []);
  const postRef = useRef<THREE.InstancedMesh | null>(null);
  const railRef = useRef<THREE.InstancedMesh | null>(null);

  const monumentTex = useMemo(() => createBacklitMonumentTexture(), []);
  const safetyTex = useMemo(() => createSafetySignTexture(), []);
  const postGeo = useMemo(() => new THREE.CylinderGeometry(0.06, 0.07, 2.3, 6), []);
  const railGeo = useMemo(() => new THREE.BoxGeometry(6.0, 0.08, 0.05), []);
  const postMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.5, metalness: 0.72 }),
    [],
  );
  const railMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#8A9BB0', roughness: 0.45, metalness: 0.65 }),
    [],
  );

  useEffect(() => {
    return () => {
      monumentTex.dispose();
      safetyTex.dispose();
      postGeo.dispose();
      railGeo.dispose();
      postMat.dispose();
      railMat.dispose();
    };
  }, [monumentTex, safetyTex, postGeo, railGeo, postMat, railMat]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    fence.posts.forEach(([x, z], i) => {
      dummy.position.set(x, 1.15, z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      postRef.current?.setMatrixAt(i, dummy.matrix);
    });

    let railIdx = 0;
    for (const seg of fence.rails) {
      for (const y of [0.9, 1.95]) {
        dummy.position.set(seg.x, y, seg.z);
        dummy.rotation.set(0, seg.rotY, 0);
        dummy.updateMatrix();
        railRef.current?.setMatrixAt(railIdx, dummy.matrix);
        railIdx += 1;
      }
    }

    if (postRef.current) {
      postRef.current.instanceMatrix.needsUpdate = true;
    }
    if (railRef.current) {
      railRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [fence]);

  return (
    <group name="mill_perimeter_framing">
      {/* Instanced Perimeter Security Fence (2 draw calls) */}
      <instancedMesh ref={postRef} args={[postGeo, postMat, fence.posts.length]} />
      <instancedMesh ref={railRef} args={[railGeo, railMat, fence.rails.length * 2]} />

      {/* West Main Entrance Security Gatehouse & Boom */}
      <group position={[-49.5, 0.08, 10.3]}>
        <mesh position={[0, 1.35, 0]} castShadow={shadows} receiveShadow={shadows}>
          <boxGeometry args={[3.2, 2.7, 2.5]} />
          <meshStandardMaterial
            map={textures.corrugatedMap}
            color="#47586B"
            roughness={0.62}
            metalness={0.35}
          />
        </mesh>
        <mesh position={[0, 2.8, 0]} castShadow={shadows}>
          <boxGeometry args={[3.8, 0.22, 3.0]} />
          <meshStandardMaterial color="#334155" roughness={0.48} metalness={0.6} />
        </mesh>
        {/* Illuminated security office window */}
        <mesh position={[0, 1.58, 1.27]}>
          <planeGeometry args={[2.1, 0.85]} />
          <meshStandardMaterial
            color={isLit ? '#FFEAB8' : '#7CC4FA'}
            emissive={isLit ? '#F5B731' : '#3B82F6'}
            emissiveIntensity={isLit ? 1.55 : 0.2}
          />
        </mesh>
        {/* Entry security barrier pedestal + lifted arm */}
        <mesh position={[1.85, 0.58, 1.45]}>
          <boxGeometry args={[0.38, 1.16, 0.38]} />
          <meshStandardMaterial color="#E5A00D" roughness={0.45} metalness={0.4} />
        </mesh>
        <mesh position={[1.85, 1.65, 2.55]} rotation={[0.72, 0, 0]}>
          <boxGeometry args={[0.1, 0.1, 3.8]} />
          <meshStandardMaterial map={textures.hazardMap} roughness={0.5} />
        </mesh>
      </group>

      {/* Backlit 3D Mill Entrance Monument "MILL-FLOW 3D · PALM OIL MILL" */}
      <group position={[-44.5, 0.05, 18.2]}>
        <mesh position={[0, 0.45, 0]} castShadow={shadows}>
          <boxGeometry args={[7.2, 0.9, 1.1]} />
          <meshStandardMaterial map={textures.concreteMap} roughness={0.85} />
        </mesh>
        <mesh position={[0, 1.85, 0]} castShadow={shadows}>
          <boxGeometry args={[6.6, 1.9, 0.55]} />
          <meshStandardMaterial color="#18212C" roughness={0.5} metalness={0.65} />
        </mesh>
        <mesh position={[0, 1.85, 0.29]}>
          <planeGeometry args={[6.2, 1.7]} />
          <meshStandardMaterial
            map={monumentTex}
            emissiveMap={monumentTex}
            emissive="#FFFFFF"
            emissiveIntensity={isLit ? 1.45 : 0.35}
            roughness={0.3}
          />
        </mesh>
      </group>

      {/* K3 Safety Signage Board beside Access Road */}
      <group position={[-33.5, 0.05, 17.6]}>
        {[-0.85, 0.85].map((px) => (
          <mesh key={px} position={[px, 1.1, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 2.2, 8]} />
            <meshStandardMaterial color="#94A3B8" roughness={0.45} metalness={0.7} />
          </mesh>
        ))}
        <mesh position={[0, 1.8, 0]}>
          <boxGeometry args={[2.1, 1.05, 0.1]} />
          <meshStandardMaterial color="#1E293B" roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.8, 0.06]}>
          <planeGeometry args={[1.98, 0.96]} />
          <meshStandardMaterial
            map={safetyTex}
            emissiveMap={safetyTex}
            emissive="#FFFFFF"
            emissiveIntensity={isLit ? 0.65 : 0.12}
          />
        </mesh>
      </group>
    </group>
  );
}
