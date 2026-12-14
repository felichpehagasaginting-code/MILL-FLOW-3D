import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';

const WATER_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIsNight;
  uniform float uIsRain;
  uniform vec3 uSkyTint;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    // Dual-octave animated ripple normal perturbation
    vec2 p = vWorldPos.xz * 0.72;
    float w1 = sin(p.x * 2.1 + uTime * 1.9 + cos(p.y * 1.6 - uTime * 1.3));
    float w2 = cos(p.y * 2.8 - uTime * 2.4 + sin(p.x * 1.9 + uTime * 1.1));
    float ripple = (w1 + w2) * 0.5;

    // Circular ripples around the center aerator + raindrop rings
    vec2 centered = (vUv - 0.5) * vec2(11.0, 7.2);
    float distCenter = length(centered);
    float aeratorWave = sin(distCenter * 6.5 - uTime * 7.5) * exp(-distCenter * 0.45);
    float foam = smoothstep(1.35, 0.35, distCenter) * (0.45 + 0.35 * sin(uTime * 6.0 + distCenter * 8.0));

    float rainRing = 0.0;
    if (uIsRain > 0.2) {
      vec2 cell = fract(vWorldPos.xz * 0.85) - 0.5;
      float r = length(cell);
      rainRing = smoothstep(0.06, 0.0, abs(r - fract(uTime * 1.7 + dot(floor(vWorldPos.xz * 0.85), vec2(0.31, 0.73))) * 0.45)) * uIsRain * 0.28;
    }

    vec3 deepCol = mix(vec3(0.09, 0.24, 0.27), vec3(0.04, 0.11, 0.15), uIsNight);
    vec3 shallowCol = mix(vec3(0.16, 0.42, 0.45), vec3(0.08, 0.21, 0.27), uIsNight);

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0), 2.4);

    vec3 col = mix(deepCol, shallowCol, 0.45 + 0.25 * ripple + 0.2 * aeratorWave);
    col = mix(col, uSkyTint, fresnel * (0.48 + uIsRain * 0.18));

    // Warm night floodlight specular shimmer
    float shimmer = pow(max(0.0, ripple * 0.5 + 0.5), 6.0) * (0.14 + uIsNight * 0.24);
    col += mix(vec3(0.85, 0.94, 1.0), vec3(1.0, 0.84, 0.52), uIsNight) * shimmer;

    // Aerator white foam & rain splash highlights
    col = mix(col, vec3(0.86, 0.93, 0.96), clamp(foam * 0.65 + rainRing, 0.0, 0.85));

    gl_FragColor = vec4(col, 0.94);
  }
`;

/**
 * Custom GLSL Water Surface Shader + 2 rotating mechanical surface aerators for the
 * south IPAL effluent stabilization ponds.
 */
export function EffluentPondWater({ reducedMotion }: { reducedMotion: boolean }) {
  const skyTime = useMillStore((state) => state.skyTime);
  const weatherMode = useMillStore((state) => state.weatherMode);

  const waterMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: WATER_VERTEX_SHADER,
        fragmentShader: WATER_FRAGMENT_SHADER,
        transparent: true,
        uniforms: {
          uTime: { value: 0 },
          uIsNight: { value: 1.0 },
          uIsRain: { value: 0.0 },
          uSkyTint: { value: new THREE.Color('#203854') },
        },
      }),
    [],
  );

  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const aerator1Ref = useRef<THREE.Group | null>(null);
  const aerator2Ref = useRef<THREE.Group | null>(null);

  useEffect(() => {
    matRef.current = waterMat;
    return () => {
      matRef.current = null;
      waterMat.dispose();
    };
  }, [waterMat]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const isPaused = useMillStore.getState().isPaused;
    const mat = matRef.current;

    if (mat) {
      if (!isPaused && !reducedMotion && mat.uniforms.uTime) {
        mat.uniforms.uTime.value += dt;
      }
      if (mat.uniforms.uIsNight) {
        mat.uniforms.uIsNight.value = skyTime === 'night' ? 1.0 : 0.0;
      }
      if (mat.uniforms.uIsRain) {
        mat.uniforms.uIsRain.value = weatherMode === 'rain' ? 1.0 : 0.0;
      }
      if (mat.uniforms.uSkyTint) {
        const col = mat.uniforms.uSkyTint.value as THREE.Color;
        if (skyTime === 'sunset') {
          col.set('#D97E54');
        } else if (skyTime === 'morning') {
          col.set('#DFB98A');
        } else if (skyTime === 'day') {
          col.set('#8DC6E8');
        } else {
          col.set('#223A58');
        }
      }
    }

    if (!isPaused && !reducedMotion) {
      if (aerator1Ref.current) {
        aerator1Ref.current.rotation.y += dt * 4.2;
      }
      if (aerator2Ref.current) {
        aerator2Ref.current.rotation.y -= dt * 3.8;
      }
    }
  });

  return (
    <group name="effluent_pond_water_system">
      {([-6.2, 6.2] as const).map((px, idx) => (
        <group key={px} position={[px, 0.22, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} material={waterMat}>
            <planeGeometry args={[11, 7.2]} />
          </mesh>
          {/* Floating mechanical surface aerator unit */}
          <group ref={idx === 0 ? aerator1Ref : aerator2Ref} position={[0, 0.16, 0]}>
            <mesh>
              <cylinderGeometry args={[0.52, 0.62, 0.24, 14]} />
              <meshStandardMaterial color="#E5A00D" roughness={0.45} metalness={0.35} />
            </mesh>
            <mesh position={[0, 0.22, 0]}>
              <cylinderGeometry args={[0.24, 0.28, 0.34, 12]} />
              <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.7} />
            </mesh>
            <mesh position={[0, 0.02, 0]}>
              <boxGeometry args={[1.45, 0.08, 0.16]} />
              <meshStandardMaterial color="#CBD5E1" roughness={0.35} metalness={0.75} />
            </mesh>
            <mesh position={[0, 0.02, 0]} rotation={[0, Math.PI / 2, 0]}>
              <boxGeometry args={[1.45, 0.08, 0.16]} />
              <meshStandardMaterial color="#CBD5E1" roughness={0.35} metalness={0.75} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}
