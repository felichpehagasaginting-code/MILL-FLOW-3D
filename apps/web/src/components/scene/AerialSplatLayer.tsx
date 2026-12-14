import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';
import { buildSyntheticAerialSplatCloud } from '../../utils/splatParser';

const SPLAT_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aOpacity;

  uniform float uPixelRatio;
  uniform float uBrightness;

  varying vec3 vColor;
  varying float vOpacity;

  void main() {
    vColor = aColor * uBrightness;
    vOpacity = aOpacity;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.0, -mvPosition.z);
    gl_PointSize = clamp((aSize * 340.0 * uPixelRatio) / dist, 2.5, 48.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const SPLAT_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vOpacity;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float r2 = dot(centered, centered);
    if (r2 > 0.25) discard;

    // Smooth isotropic 2D Gaussian splat kernel: exp(-r^2 / (2 * sigma^2))
    float gaussian = exp(-r2 * 16.0);
    float alpha = gaussian * vOpacity;
    if (alpha < 0.02) discard;

    gl_FragColor = vec4(vColor, alpha);
  }
`;

/**
 * Hybrid 3D Gaussian Splatting (3DGS) Aerial Exterior Layer rendered in 1 draw call.
 * Uses the built-in 10,000-splat plantation perimeter reconstruction by default, or any
 * local standard 32-byte `.splat` file loaded by the user.
 */
export function AerialSplatLayer() {
  const enabled = useMillStore((state) => state.splatLayerEnabled);
  const customCloud = useMillStore((state) => state.customSplatCloud);
  const lightingMode = useMillStore((state) => state.lightingMode);

  const builtInCloud = useMemo(() => buildSyntheticAerialSplatCloud(10_000), []);
  const activeCloud = customCloud ?? builtInCloud;

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(activeCloud.positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(activeCloud.colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(activeCloud.sizes, 1));
    geo.setAttribute('aOpacity', new THREE.BufferAttribute(activeCloud.opacities, 1));
    return geo;
  }, [activeCloud]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SPLAT_VERTEX_SHADER,
        fragmentShader: SPLAT_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio, 2) : 1 },
          uBrightness: { value: 1.0 },
        },
      }),
    [],
  );

  const materialRef = useRef<THREE.ShaderMaterial | null>(null);

  useEffect(() => {
    materialRef.current = material;
    return () => {
      materialRef.current = null;
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(() => {
    const mat = materialRef.current;
    if (!mat || !enabled) {
      return;
    }
    const uBrightness = mat.uniforms.uBrightness;
    if (uBrightness) {
      uBrightness.value = lightingMode === 'day' ? 1.25 : 0.62;
    }
  });

  if (!enabled) {
    return null;
  }

  return <points name="hybrid_3dgs_aerial_layer" geometry={geometry} material={material} />;
}
