import { useEffect, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { liveClock } from '../../domain/liveClock';
import { OVERVIEW_CAMERA } from '../../domain/millAssets';
import { useMillStore } from '../../store/useMillStore';
import { CameraRig } from './CameraRig';
import { FactoryLighting } from './FactoryLighting';
import { FlowPipes } from './FlowPipes';
import { MillEnvironment } from './MillEnvironment';
import { SpatialAnomalyBeacons } from './SpatialAnomalyBeacons';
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
 * Advances the smooth 60 FPS animation clock every frame while updating React/Zustand
 * telemetry state at ~6 Hz (matching the 5-10 Hz TELEMETRY_TICK budget without extra re-renders).
 */
function SimulationTicker() {
  const accumulatorRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const store = useMillStore.getState();
    if (!store.isPaused) {
      liveClock.truckElapsedSec += dt;
    }

    accumulatorRef.current += dt;
    if (accumulatorRef.current >= 0.16) {
      if (store.connectionMode === 'live') {
        store.syncTruckOnly(liveClock.truckElapsedSec);
      } else {
        store.stepSimulation(accumulatorRef.current, liveClock.truckElapsedSec);
      }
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
        far: 340,
      }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.05,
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
          el.removeEventListener('webglcontextlost', handleLost);
        };
        onSceneReady();
      }}
      onPointerMissed={() => {
        useMillStore.getState().selectAsset(null);
      }}
      className="h-full w-full"
    >
      <FactoryLighting />
      <SimulationTicker />
      <CameraRig reducedMotion={reducedMotion} />

      <MillEnvironment reducedMotion={reducedMotion} />
      <Zone1Upstream reducedMotion={reducedMotion} />
      <Zone2Process reducedMotion={reducedMotion} />
      <Zone3Clarification />
      <Zone4TankFarm reducedMotion={reducedMotion} />
      <FlowPipes reducedMotion={reducedMotion} />
      <SpatialAnomalyBeacons reducedMotion={reducedMotion} />
    </Canvas>
  );
}
