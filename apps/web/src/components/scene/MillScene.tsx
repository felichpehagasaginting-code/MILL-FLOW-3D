import { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { liveClock } from '../../domain/liveClock';
import { OVERVIEW_CAMERA } from '../../domain/millAssets';
import { useMillStore } from '../../store/useMillStore';
import { AerialSplatLayer } from './AerialSplatLayer';
import { CameraRig } from './CameraRig';
import { CrisisFxLayer } from './CrisisFxLayer';
import { FactoryLighting } from './FactoryLighting';
import { FlowPipes } from './FlowPipes';
import { GroundContactShadows } from './GroundContactShadows';
import { H3HeatmapLayer } from './H3HeatmapLayer';
import { IndustrialDecalsLayer } from './IndustrialDecalsLayer';
import { IndustrialMicroProps } from './IndustrialMicroProps';
import { IndustrialSignage } from './IndustrialSignage';
import { InspectionDrone3D } from './InspectionDrone3D';
import { MillArchitecture } from './MillArchitecture';
import { MillEnvironment } from './MillEnvironment';
import { MillPerimeter } from './MillPerimeter';
import { OperatorAvatar3D } from './OperatorAvatar3D';
import { PostProcessingRig } from './PostProcessingRig';
import { RainPuddlesLayer } from './RainPuddlesLayer';
import { SkyAndWeatherLayer } from './SkyAndWeatherLayer';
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

function SimulationTicker() {
  const { gl } = useThree();
  const accumulatorRef = useRef(0);
  const perfAccRef = useRef(0);
  const perfFramesRef = useRef(0);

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

    // Sample WebGL render performance every 0.5s only when Performance HUD or Chaos Panel is visible
    if (store.perfHudOpen || store.chaosPanelOpen) {
      perfAccRef.current += delta;
      perfFramesRef.current += 1;
      if (perfAccRef.current >= 0.5) {
        const fps = Math.round(perfFramesRef.current / perfAccRef.current);
        const frameMs = (perfAccRef.current / perfFramesRef.current) * 1000;
        store.setPerfStats({
          fps,
          frameMs,
          drawCalls: gl.info.render.calls,
          triangles: gl.info.render.triangles,
        });
        perfAccRef.current = 0;
        perfFramesRef.current = 0;
      }
    }
  });

  return null;
}

function applyGraphicsToRenderer(
  renderer: THREE.WebGLRenderer,
  hdr: boolean,
  bloom: boolean,
  shadows: boolean,
) {
  renderer.toneMapping = hdr ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  renderer.toneMappingExposure = hdr ? (bloom ? 1.12 : 1.04) : 0.96;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.needsUpdate = true;
}

export function MillScene({
  reducedMotion,
  onSceneReady,
  onContextLost,
}: MillSceneProps) {
  const graphics = useMillStore((state) => state.graphics);
  const cleanupRef = useRef<(() => void) | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  useEffect(() => {
    if (rendererRef.current) {
      applyGraphicsToRenderer(
        rendererRef.current,
        graphics.hdr,
        graphics.bloom,
        graphics.shadows,
      );
    }
  }, [graphics.hdr, graphics.bloom, graphics.shadows]);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  return (
    <Canvas
      shadows={graphics.shadows}
      dpr={graphics.highDpi ? [1, 2] : 1}
      camera={{
        position: OVERVIEW_CAMERA.position,
        fov: 42,
        near: 0.5,
        far: 340,
      }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: graphics.hdr ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping,
        toneMappingExposure: graphics.hdr ? (graphics.bloom ? 1.12 : 1.04) : 0.96,
      }}
      onCreated={({ gl }) => {
        cleanupRef.current?.();
        rendererRef.current = gl;
        applyGraphicsToRenderer(gl, graphics.hdr, graphics.bloom, graphics.shadows);
        const el = gl.domElement;
        const handleLost = (event: Event) => {
          event.preventDefault();
          onContextLost();
        };
        el.addEventListener('webglcontextlost', handleLost, false);
        cleanupRef.current = () => {
          rendererRef.current = null;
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
      <SkyAndWeatherLayer reducedMotion={reducedMotion} />
      <SimulationTicker />
      <CameraRig reducedMotion={reducedMotion} />
      <OperatorAvatar3D />

      <MillEnvironment reducedMotion={reducedMotion} />
      <IndustrialDecalsLayer />
      <RainPuddlesLayer reducedMotion={reducedMotion} />
      <GroundContactShadows />
      <MillArchitecture />
      <MillPerimeter />
      <IndustrialMicroProps />
      <IndustrialSignage />
      <AerialSplatLayer />
      <H3HeatmapLayer reducedMotion={reducedMotion} />
      <Zone1Upstream reducedMotion={reducedMotion} />
      <Zone2Process reducedMotion={reducedMotion} />
      <Zone3Clarification reducedMotion={reducedMotion} />
      <Zone4TankFarm reducedMotion={reducedMotion} />
      <FlowPipes reducedMotion={reducedMotion} />
      <InspectionDrone3D reducedMotion={reducedMotion} />
      <CrisisFxLayer reducedMotion={reducedMotion} />
      <SpatialAnomalyBeacons reducedMotion={reducedMotion} />
      <PostProcessingRig />
    </Canvas>
  );
}
