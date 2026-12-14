import { useEffect, useRef } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { OVERVIEW_CAMERA } from '../../domain/millAssets';
import { useMillStore } from '../../store/useMillStore';
import { CameraRig } from './CameraRig';
import { FlowPipes } from './FlowPipes';
import { MillEnvironment } from './MillEnvironment';
import { Zone1Upstream } from './Zone1Upstream';
import { Zone2Process } from './Zone2Process';
import { Zone3Clarification } from './Zone3Clarification';
import { Zone4TankFarm } from './Zone4TankFarm';

interface MillSceneProps {
  reducedMotion: boolean;
  onSceneReady: () => void;
  onContextLost: () => void;
}

/**
 * Drives the local physics telemetry simulator at ~6 Hz inside R3F's animation loop,
 * matching the 5-10 Hz TELEMETRY_TICK budget without extra intervals or frame drops.
 */
function SimulationTicker() {
  const accumulatorRef = useRef(0);

  useFrame((_, delta) => {
    accumulatorRef.current += Math.min(delta, 0.1);
    if (accumulatorRef.current >= 0.16) {
      useMillStore.getState().stepSimulation(accumulatorRef.current);
      accumulatorRef.current = 0;
    }
  });

  return null;
}

export function MillScene({
  reducedMotion,
  onSceneReady,
  onContextLost,
}: MillSceneProps) {
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{
        position: OVERVIEW_CAMERA.position,
        fov: 42,
        near: 0.5,
        far: 320,
      }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
      }}
      onCreated={({ gl }) => {
        cleanupRef.current?.();
        const el = gl.domElement;
        const handleLost = (event: Event) => {
          event.preventDefault();
          onContextLost();
        };
        el.addEventListener('webglcontextlost', handleLost, false);
        cleanupRef.current = () => {
          el.removeEventListener('webglcontextlost', handleLost, false);
        };
        onSceneReady();
      }}
      onPointerMissed={() => {
        useMillStore.getState().selectAsset(null);
      }}
      className="h-full w-full"
    >
      <color attach="background" args={['#0B0F14']} />
      <fog attach="fog" args={['#0B0F14', 85, 190]} />

      {/* Procedural studio/industrial environment reflections (zero external HDRI fetch) */}
      <Environment resolution={256} frames={1}>
        <Lightformer
          form="rect"
          intensity={1.8}
          color="#DCEBF8"
          scale={[60, 24, 1]}
          position={[0, 32, 18]}
          rotation={[Math.PI / 2.4, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.1}
          color="#7CC4FA"
          scale={[50, 14, 1]}
          position={[-38, 16, -24]}
          rotation={[0, Math.PI / 3, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.95}
          color="#F5C065"
          scale={[32, 12, 1]}
          position={[42, 14, 18]}
          rotation={[0, -Math.PI / 3, 0]}
        />
      </Environment>

      {/* Calibrated Industrial Dark 3-point lighting rig */}
      <ambientLight intensity={0.35} color="#CBD5E1" />
      <hemisphereLight args={['#B8D4EE', '#1E293B', 1.1]} />
      <directionalLight
        position={[38, 52, 34]}
        intensity={2.1}
        color="#F8FAFC"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={45}
        shadow-camera-bottom={-45}
        shadow-camera-near={5}
        shadow-camera-far={160}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-42, 28, 26]} intensity={0.85} color="#93C5FD" />
      <pointLight position={[36, 16, 4]} intensity={18} distance={36} color="#F5B731" />

      <SimulationTicker />
      <CameraRig reducedMotion={reducedMotion} />

      <MillEnvironment />
      <Zone1Upstream />
      <Zone2Process reducedMotion={reducedMotion} />
      <Zone3Clarification />
      <Zone4TankFarm reducedMotion={reducedMotion} />
      <FlowPipes reducedMotion={reducedMotion} />
    </Canvas>
  );
}
