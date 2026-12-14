import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PROCESS_PIPES } from '../../domain/millAssets';
import { createFlowPipeMaterial } from '../../shaders/flowPipeShader';
import { useMillStore } from '../../store/useMillStore';
import type { PipeRouteDefinition } from '../../types/mill';

interface FlowPipeMeshProps {
  route: PipeRouteDefinition;
  reducedMotion: boolean;
}

const PIPE_PALETTE: Record<
  PipeRouteDefinition['kind'],
  { baseColor: string; flowColor: string; hotColor: string }
> = {
  STEAM: {
    baseColor: '#2B3A4C',
    flowColor: '#A8D8F0',
    hotColor: '#F5B731',
  },
  CRUDE_OIL: {
    baseColor: '#2B2520',
    flowColor: '#D97718',
    hotColor: '#E5484D',
  },
  PURE_CPO: {
    baseColor: '#2A261B',
    flowColor: '#E5A00D',
    hotColor: '#E5484D',
  },
};

function computePipeHeatRatio(kind: PipeRouteDefinition['kind'], tempC: number): number {
  if (kind === 'STEAM') {
    return Math.max(0, Math.min(1, (tempC - 115) / 30));
  }
  if (kind === 'PURE_CPO') {
    return Math.max(0, Math.min(1, (tempC - 56) / 14));
  }
  return Math.max(0, Math.min(1, (tempC - 91) / 10));
}

function FlowPipeMesh({ route, reducedMotion }: FlowPipeMeshProps) {
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);

  const geometry = useMemo(() => {
    const vectors = route.points.map((pt) => new THREE.Vector3(...pt));
    const curve = new THREE.CatmullRomCurve3(vectors, false, 'catmullrom', 0.12);
    return new THREE.TubeGeometry(curve, 64, route.radius, 12, false);
  }, [route.points, route.radius]);

  const material = useMemo(
    () => createFlowPipeMaterial(PIPE_PALETTE[route.kind]),
    [route.kind],
  );

  useEffect(() => {
    materialRef.current = material;
    return () => {
      materialRef.current = null;
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_, delta) => {
    const mat = materialRef.current;
    if (!mat) {
      return;
    }

    const state = useMillStore.getState();
    const sourceTelemetry = state.tick.assets[route.sourceAssetId];
    const targetTelemetry = state.tick.assets[route.targetAssetId];

    const flowRate = sourceTelemetry?.flow_rate ?? 4.5;
    const tempC = targetTelemetry?.temp_c ?? sourceTelemetry?.temp_c ?? 55;

    const speed = state.isPaused
      ? 0
      : Math.min(3.5, Math.max(0.45, flowRate * 0.22)) * (reducedMotion ? 0.25 : 1);
    const heatRatio = computePipeHeatRatio(route.kind, tempC);

    const uTime = mat.uniforms.uTime;
    const uSpeed = mat.uniforms.uSpeed;
    const uHeatRatio = mat.uniforms.uHeatRatio;
    if (uTime && uSpeed && uHeatRatio) {
      uTime.value += Math.min(delta, 0.05);
      uSpeed.value = speed;
      uHeatRatio.value = heatRatio;
    }
  });

  return <mesh name={route.id} geometry={geometry} material={material} castShadow />;
}

export function FlowPipes({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <group name="process_flow_pipes">
      {PROCESS_PIPES.map((route) => (
        <FlowPipeMesh key={route.id} route={route} reducedMotion={reducedMotion} />
      ))}
    </group>
  );
}
