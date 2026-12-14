import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface VolumetricPlumeProps {
  count?: number;
  origin: [number, number, number];
  maxRise: number;
  spread: number;
  baseScale?: number;
  speed?: number;
  colorHex?: string;
  opacity?: number;
  windX?: number;
  windZ?: number;
  visible?: boolean;
  paused?: boolean;
  reducedMotion?: boolean;
}

const PLUME_VERT = /* glsl */ `
  attribute vec4 aParams; // x: phaseOffset, y: angle, z: seed, w: scaleJitter
  uniform float uTime;
  uniform float uMaxRise;
  uniform float uSpread;
  uniform float uBaseScale;
  uniform float uWindX;
  uniform float uWindZ;

  varying vec2 vUv;
  varying float vLife;
  varying float vSeed;

  void main() {
    float life = fract(uTime + aParams.x);
    vLife = life;
    vSeed = aParams.z;
    vUv = uv;

    float swirl = aParams.y + life * 1.4;
    float radial = life * uSpread;
    vec3 center = vec3(
      cos(swirl) * radial + uWindX * life * life,
      life * uMaxRise,
      sin(swirl) * radial + uWindZ * life * life
    );

    // Billowing expansion that fades in smoothly at birth and disperses at top
    float size = uBaseScale * aParams.w * (0.45 + life * 1.65) * smoothstep(0.0, 0.14, life);

    // Camera-facing billboard in view space
    vec4 mvCenter = modelViewMatrix * vec4(center, 1.0);
    float rot = aParams.z * 6.2831 + life * 0.85;
    float c = cos(rot);
    float s = sin(rot);
    vec2 rotated = vec2(
      position.x * c - position.y * s,
      position.x * s + position.y * c
    ) * size;
    mvCenter.xy += rotated;

    gl_Position = projectionMatrix * mvCenter;
  }
`;

const PLUME_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;

  varying vec2 vUv;
  varying float vLife;
  varying float vSeed;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec2(3.1, 1.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float dist = length(p);
    if (dist > 1.0) discard;

    float n = fbm(vUv * 3.4 + vec2(vSeed * 9.3, vLife * 1.6));
    float radialMask = smoothstep(1.0, 0.12, dist + (n - 0.5) * 0.42);
    float lifeAlpha = smoothstep(0.0, 0.16, vLife) * smoothstep(1.0, 0.35, vLife);
    float alpha = radialMask * lifeAlpha * uOpacity;
    if (alpha < 0.01) discard;

    // Subtle self-shading: brighter sunlit top edge, cooler core
    vec3 shaded = uColor * (0.82 + 0.28 * (1.0 - vUv.y) + n * 0.16);
    gl_FragColor = vec4(shaded, alpha);
  }
`;

/**
 * 1-draw-call GPU-instanced soft billboard plume with procedural fBM noise shader.
 * Replaces geometric sphere particles for boiler smoke and sterilizer steam vents.
 */
export function VolumetricPlume({
  count = 22,
  origin,
  maxRise,
  spread,
  baseScale = 1.4,
  speed = 0.35,
  colorHex = '#E6F0FA',
  opacity = 0.42,
  windX = 1.6,
  windZ = -0.6,
  visible = true,
  paused = false,
  reducedMotion = false,
}: VolumetricPlumeProps) {
  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const timeRef = useRef(0);

  const geo = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1);
    const inst = new THREE.InstancedBufferGeometry();
    inst.index = base.index;
    const posAttr = base.getAttribute('position');
    const uvAttr = base.getAttribute('uv');
    if (posAttr) inst.setAttribute('position', posAttr);
    if (uvAttr) inst.setAttribute('uv', uvAttr);

    const params = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) {
      params[i * 4] = i / count;
      params[i * 4 + 1] = i * 2.39996;
      params[i * 4 + 2] = ((i * 73.13) % 100) / 100;
      params[i * 4 + 3] = 0.78 + ((i * 19) % 10) * 0.045;
    }
    inst.setAttribute('aParams', new THREE.InstancedBufferAttribute(params, 4));
    inst.instanceCount = count;
    base.dispose();
    return inst;
  }, [count]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: PLUME_VERT,
        fragmentShader: PLUME_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uMaxRise: { value: maxRise },
          uSpread: { value: spread },
          uBaseScale: { value: baseScale },
          uWindX: { value: windX },
          uWindZ: { value: windZ },
          uColor: { value: new THREE.Color(colorHex) },
          uOpacity: { value: opacity },
        },
      }),
    [baseScale, colorHex, maxRise, opacity, spread, windX, windZ],
  );

  useEffect(() => {
    matRef.current = material;
    return () => {
      matRef.current = null;
      geo.dispose();
      material.dispose();
    };
  }, [geo, material]);

  useFrame((_, delta) => {
    const m = matRef.current;
    if (!m || !visible) return;
    const dt = Math.min(delta, 0.08);
    if (!paused) {
      timeRef.current += dt * (reducedMotion ? speed * 0.18 : speed);
    }
    const uTime = m.uniforms.uTime;
    const uMaxRise = m.uniforms.uMaxRise;
    const uSpread = m.uniforms.uSpread;
    const uOpacity = m.uniforms.uOpacity;
    if (uTime) uTime.value = timeRef.current;
    if (uMaxRise) uMaxRise.value = maxRise;
    if (uSpread) uSpread.value = spread;
    if (uOpacity) uOpacity.value = opacity;
  });

  if (!visible) return null;

  return <mesh position={origin} geometry={geo} material={material} frustumCulled={false} />;
}
