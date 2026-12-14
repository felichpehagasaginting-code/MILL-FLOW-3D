import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';
import type { SkyTimePreset } from '../../types/mill';

const RAIN_STREAK_COUNT = 850;

const SKY_PALETTE: Record<
  SkyTimePreset,
  { zenith: string; horizon: string; sunColor: string; sunDir: [number, number, number]; stars: number }
> = {
  morning: {
    zenith: '#2E6299',
    horizon: '#F4C690',
    sunColor: '#FFE5B4',
    sunDir: [0.68, 0.34, 0.64],
    stars: 0.0,
  },
  day: {
    zenith: '#2667A8',
    horizon: '#B9DAF2',
    sunColor: '#FFF9E2',
    sunDir: [0.46, 0.78, 0.42],
    stars: 0.0,
  },
  sunset: {
    zenith: '#1E2A54',
    horizon: '#E87C4A',
    sunColor: '#FF9A4D',
    sunDir: [-0.74, 0.2, -0.64],
    stars: 0.22,
  },
  night: {
    zenith: '#050912',
    horizon: '#122036',
    sunColor: '#DCEBFF',
    sunDir: [-0.45, 0.62, -0.64],
    stars: 1.0,
  },
};

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uTime;
  uniform float uStars;
  uniform float uRain;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);

    // Rayleigh-like zenith to horizon blend + overcast darkening during rain
    vec3 sky = mix(uHorizonColor, uZenithColor, pow(h, 0.52));
    vec3 overcast = mix(vec3(0.11, 0.14, 0.19), vec3(0.28, 0.34, 0.41), 1.0 - uStars);
    sky = mix(sky, overcast, uRain * 0.58);

    // Sun / moon glow disc
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float disc = smoothstep(0.9965, 0.9992, sunDot);
    float halo = pow(sunDot, 22.0) * 0.42;
    sky += uSunColor * (disc * 1.15 + halo) * (1.0 - uRain * 0.65);

    // Soft drifting tropical cloud deck
    if (dir.y > 0.04) {
      vec2 uv = dir.xz / (dir.y + 0.18) * 1.45 + vec2(uTime * 0.014, uTime * 0.006);
      float c = noise(uv) * 0.6 + noise(uv * 2.3 + 4.1) * 0.4;
      float cloudMask = smoothstep(0.46 - uRain * 0.16, 0.78, c) * smoothstep(0.04, 0.25, dir.y);
      vec3 cloudCol = mix(uHorizonColor * 1.08, vec3(0.32, 0.38, 0.46), uStars * 0.7 + uRain * 0.45);
      sky = mix(sky, cloudCol, cloudMask * (0.42 + uRain * 0.28));
    }

    // Subtle crisp starfield in clear night sky
    if (uStars > 0.05 && dir.y > 0.12 && uRain < 0.5) {
      vec2 starUv = floor(dir.xz / (dir.y + 0.35) * 140.0);
      float s = hash21(starUv);
      if (s > 0.994) {
        float twinkle = 0.65 + 0.35 * sin(uTime * 2.8 + s * 90.0);
        sky += vec3(0.85, 0.92, 1.0) * twinkle * uStars * smoothstep(0.12, 0.38, dir.y);
      }
    }

    gl_FragColor = vec4(sky, 1.0);
  }
`;

/**
 * Instanced 850-streak tropical rainfall rendered in 1 WebGL draw call.
 */
function TropicalRainStreaks({ reducedMotion }: { reducedMotion: boolean }) {
  const weatherMode = useMillStore((state) => state.weatherMode);
  const particlesEnabled = useMillStore((state) => state.graphics.particles);
  const instRef = useRef<THREE.InstancedMesh | null>(null);
  const dummyRef = useRef(new THREE.Object3D());

  const geo = useMemo(() => new THREE.PlaneGeometry(0.035, 1.45), []);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#B8D4EE',
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    [],
  );

  // Deterministic raindrop seeds spread across the entire mill compound
  const drops = useMemo(() => {
    const arr: Array<{ x: number; z: number; phase: number; speed: number }> = [];
    for (let i = 0; i < RAIN_STREAK_COUNT; i += 1) {
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233) * 43758.5453;
      const s3 = Math.sin(i * 39.425) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const r3 = s3 - Math.floor(s3);
      arr.push({
        x: (r1 - 0.5) * 116,
        z: (r2 - 0.5) * 58,
        phase: r3,
        speed: 0.75 + (i % 5) * 0.14,
      });
    }
    return arr;
  }, []);

  useEffect(() => {
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);

  useFrame(({ clock }) => {
    const inst = instRef.current;
    if (!inst || weatherMode !== 'rain' || !particlesEnabled) {
      return;
    }
    const t = clock.getElapsedTime() * (reducedMotion ? 0.12 : 1.0);
    const dummy = dummyRef.current;
    for (let i = 0; i < RAIN_STREAK_COUNT; i += 1) {
      const d = drops[i];
      if (!d) {
        continue;
      }
      const u = (d.phase + t * d.speed) % 1;
      const y = 26 * (1 - u);
      const windX = -u * 3.4;
      dummy.position.set(d.x + windX, y, d.z);
      dummy.rotation.set(0, 0, -0.14);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  if (weatherMode !== 'rain' || !particlesEnabled) {
    return null;
  }

  return <instancedMesh ref={instRef} name="tropical_rain_streaks" args={[geo, mat, RAIN_STREAK_COUNT]} />;
}

export function SkyAndWeatherLayer({ reducedMotion }: { reducedMotion: boolean }) {
  const skyTime = useMillStore((state) => state.skyTime);
  const weatherMode = useMillStore((state) => state.weatherMode);

  const skyGeo = useMemo(() => new THREE.SphereGeometry(205, 28, 18), []);
  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uZenithColor: { value: new THREE.Color(SKY_PALETTE.night.zenith) },
          uHorizonColor: { value: new THREE.Color(SKY_PALETTE.night.horizon) },
          uSunColor: { value: new THREE.Color(SKY_PALETTE.night.sunColor) },
          uSunDir: { value: new THREE.Vector3(...SKY_PALETTE.night.sunDir) },
          uTime: { value: 0 },
          uStars: { value: 1.0 },
          uRain: { value: 0.0 },
        },
      }),
    [],
  );

  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const targetZenith = useMemo(() => new THREE.Color(), []);
  const targetHorizon = useMemo(() => new THREE.Color(), []);
  const targetSun = useMemo(() => new THREE.Color(), []);
  const targetDir = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    matRef.current = skyMat;
    return () => {
      matRef.current = null;
      skyGeo.dispose();
      skyMat.dispose();
    };
  }, [skyGeo, skyMat]);

  useFrame((_, delta) => {
    const mat = matRef.current;
    if (!mat) {
      return;
    }
    const dt = Math.min(delta, 0.05);
    const preset = SKY_PALETTE[skyTime];
    const alpha = reducedMotion ? 1 : 1 - Math.exp(-4.0 * dt);

    targetZenith.set(preset.zenith);
    targetHorizon.set(preset.horizon);
    targetSun.set(preset.sunColor);
    targetDir.set(...preset.sunDir);

    (mat.uniforms.uZenithColor?.value as THREE.Color | undefined)?.lerp(targetZenith, alpha);
    (mat.uniforms.uHorizonColor?.value as THREE.Color | undefined)?.lerp(targetHorizon, alpha);
    (mat.uniforms.uSunColor?.value as THREE.Color | undefined)?.lerp(targetSun, alpha);
    (mat.uniforms.uSunDir?.value as THREE.Vector3 | undefined)?.lerp(targetDir, alpha);

    if (mat.uniforms.uTime && !reducedMotion) {
      mat.uniforms.uTime.value += dt;
    }
    if (mat.uniforms.uStars) {
      mat.uniforms.uStars.value += (preset.stars - mat.uniforms.uStars.value) * alpha;
    }
    if (mat.uniforms.uRain) {
      const targetRain = weatherMode === 'rain' ? 1.0 : 0.0;
      mat.uniforms.uRain.value += (targetRain - mat.uniforms.uRain.value) * alpha;
    }
  });

  return (
    <group name="sky_and_weather_layer">
      <mesh geometry={skyGeo} material={skyMat} renderOrder={-2} />
      <TropicalRainStreaks reducedMotion={reducedMotion} />
    </group>
  );
}
