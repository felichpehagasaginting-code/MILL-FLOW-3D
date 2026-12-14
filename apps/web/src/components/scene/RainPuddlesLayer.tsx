import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';

const PUDDLE_SPECS: readonly [number, number, number, number][] = [
  [-38, 12.6, 3.4, 2.1],
  [-26, 13.4, 4.1, 2.4],
  [-12, 12.8, 3.8, 2.2],
  [2, 13.2, 4.4, 2.5],
  [18, 12.9, 3.9, 2.2],
  [34, 13.1, 4.2, 2.4],
  [-32, 4.8, 3.2, 2.6],
  [-18, 0.5, 3.6, 2.4],
  [-6, 1.2, 3.4, 2.5],
  [8, 1.5, 3.8, 2.6],
  [21, 3.4, 3.2, 2.2],
  [35, 3.6, 3.6, 2.4],
  [28, -2.0, 3.2, 2.3],
  [-24, -8.5, 3.5, 2.5],
];

const PUDDLE_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const PUDDLE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSkyTint;
  uniform float uNightFactor;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float edgeNoise = sin(p.x * 4.5 + vWorldPos.x * 0.4) * 0.14
                    + cos(p.y * 5.2 + vWorldPos.z * 0.4) * 0.14;
    float dist = length(p) + edgeNoise;
    float mask = smoothstep(0.95, 0.48, dist);
    if (mask < 0.02) discard;

    // Animated concentric raindrop ripples across puddle surface
    float rippleSum = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec2 cell = floor(vWorldPos.xz * 1.45 + vec2(fi * 7.3, fi * 4.1));
      vec2 local = fract(vWorldPos.xz * 1.45 + vec2(fi * 7.3, fi * 4.1)) - 0.5;
      float phase = fract(uTime * 1.35 + hash(cell) * 6.0);
      float r = length(local);
      float ring = exp(-pow((r - phase * 0.46) * 24.0, 2.0)) * (1.0 - phase);
      rippleSum += ring;
    }

    vec3 baseReflect = mix(uSkyTint * 0.72, vec3(0.24, 0.30, 0.38), 0.35);
    vec3 highlight = mix(vec3(0.82, 0.90, 0.98), vec3(1.0, 0.84, 0.56), uNightFactor * 0.65);
    vec3 color = baseReflect + highlight * clamp(rippleSum * 0.55, 0.0, 0.75);

    gl_FragColor = vec4(color, mask * 0.58);
  }
`;

/**
 * 1-draw-call reflective puddles with animated GLSL raindrop ripples across
 * factory asphalt and concrete slabs during Tropical Rain mode (0 draw calls when clear).
 */
export function RainPuddlesLayer({ reducedMotion }: { reducedMotion: boolean }) {
  const weatherMode = useMillStore((state) => state.weatherMode);
  const skyTime = useMillStore((state) => state.skyTime);
  const instRef = useRef<THREE.InstancedMesh | null>(null);
  const matRef = useRef<THREE.ShaderMaterial | null>(null);

  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: PUDDLE_VERT,
        fragmentShader: PUDDLE_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uSkyTint: { value: new THREE.Color('#64748B') },
          uNightFactor: { value: 0 },
        },
      }),
    [],
  );

  useEffect(() => {
    matRef.current = material;
    return () => {
      matRef.current = null;
      geo.dispose();
      material.dispose();
    };
  }, [geo, material]);

  useEffect(() => {
    const inst = instRef.current;
    if (!inst || weatherMode !== 'rain') return;
    const dummy = new THREE.Object3D();
    PUDDLE_SPECS.forEach(([x, z, sx, sz], i) => {
      dummy.position.set(x, 0.088, z);
      dummy.rotation.set(-Math.PI / 2, 0, (i % 5) * 0.45);
      dummy.scale.set(sx, sz, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
  }, [weatherMode]);

  useFrame((_, delta) => {
    const m = matRef.current;
    if (!m || weatherMode !== 'rain') return;
    const state = useMillStore.getState();
    const uTime = m.uniforms.uTime;
    const uSkyTint = m.uniforms.uSkyTint;
    const uNightFactor = m.uniforms.uNightFactor;
    if (uTime && !state.isPaused && !reducedMotion) {
      uTime.value += Math.min(delta, 0.08);
    }
    if (uSkyTint) {
      const hex =
        skyTime === 'night'
          ? '#1E293B'
          : skyTime === 'sunset'
            ? '#B4694C'
            : skyTime === 'morning'
              ? '#7C9BB5'
              : '#6E8BA4';
      (uSkyTint.value as THREE.Color).set(hex);
    }
    if (uNightFactor) {
      uNightFactor.value = skyTime === 'night' ? 1.0 : skyTime === 'sunset' ? 0.55 : 0.1;
    }
  });

  if (weatherMode !== 'rain') {
    return null;
  }

  return (
    <instancedMesh
      ref={instRef}
      args={[geo, material, PUDDLE_SPECS.length]}
      frustumCulled={false}
    />
  );
}
