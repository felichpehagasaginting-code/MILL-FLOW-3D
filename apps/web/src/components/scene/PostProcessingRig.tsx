import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { useMillStore } from '../../store/useMillStore';

/**
 * Zero-dependency selective post-processing pipeline using Three.js built-in
 * EffectComposer + UnrealBloomPass + OutputPass.
 * Active on High (subtle) and Ultra (cinematic) presets when Bloom is enabled;
 * completely bypassed on Smooth/Medium or when Bloom is toggled Off.
 */
export function PostProcessingRig() {
  const { gl, scene, camera, size } = useThree();
  const bloomEnabled = useMillStore((state) => state.graphics.bloom);
  const preset = useMillStore((state) => state.graphics.preset);
  const isNight = useMillStore((state) => state.lightingMode === 'night');

  const isActive =
    bloomEnabled && (preset === 'high' || preset === 'ultra' || preset === 'custom');

  const composerRef = useRef<EffectComposer | null>(null);
  const bloomPassRef = useRef<UnrealBloomPass | null>(null);

  useEffect(() => {
    if (!isActive) {
      composerRef.current?.dispose();
      composerRef.current = null;
      bloomPassRef.current = null;
      return;
    }

    const composer = new EffectComposer(gl);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, size.width), Math.max(1, size.height)),
      preset === 'ultra' ? 0.52 : 0.34,
      0.55,
      preset === 'ultra' ? 0.8 : 0.88,
    );
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);
    composer.setPixelRatio(Math.min(gl.getPixelRatio(), 2));
    composer.setSize(size.width, size.height);

    composerRef.current = composer;
    bloomPassRef.current = bloomPass;

    return () => {
      composer.dispose();
      composerRef.current = null;
      bloomPassRef.current = null;
    };
  }, [isActive, gl, scene, camera, preset, size.width, size.height]);

  useEffect(() => {
    const pass = bloomPassRef.current;
    if (!pass) return;
    const baseStrength = preset === 'ultra' ? 0.52 : 0.34;
    pass.strength = isNight ? baseStrength : baseStrength * 0.58;
    pass.threshold = preset === 'ultra' ? 0.8 : 0.88;
  }, [preset, isNight]);

  // Priority 1 takes over rendering cleanly only while composer is active
  useFrame(() => {
    if (composerRef.current) {
      composerRef.current.render();
    }
  }, isActive ? 1 : 0);

  return null;
}
