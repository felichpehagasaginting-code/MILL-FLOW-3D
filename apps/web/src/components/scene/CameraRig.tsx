import { useEffect, useRef, type ComponentRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ASSET_MAP, OVERVIEW_CAMERA, ZONE_MAP } from '../../domain/millAssets';
import { useMillStore } from '../../store/useMillStore';

interface CameraRigProps {
  reducedMotion: boolean;
}

const desiredPosition = new THREE.Vector3();
const desiredTarget = new THREE.Vector3();

export function CameraRig({ reducedMotion }: CameraRigProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const { camera } = useThree();

  const activeView = useMillStore((state) => state.activeView);
  const selectedAssetId = useMillStore((state) => state.selectedAssetId);
  const cameraRequestId = useMillStore((state) => state.cameraRequestId);

  const isTransitioningRef = useRef(false);
  const lastHandledRequestRef = useRef(-1);

  useEffect(() => {
    if (cameraRequestId === lastHandledRequestRef.current) {
      return;
    }
    lastHandledRequestRef.current = cameraRequestId;

    if (selectedAssetId && ASSET_MAP[selectedAssetId]) {
      const asset = ASSET_MAP[selectedAssetId];
      desiredPosition.set(...asset.cameraPosition);
      desiredTarget.set(...asset.cameraTarget);
    } else if (activeView !== 'OVERVIEW' && ZONE_MAP[activeView]) {
      const zone = ZONE_MAP[activeView];
      desiredPosition.set(...zone.cameraPosition);
      desiredTarget.set(...zone.cameraTarget);
    } else {
      desiredPosition.set(...OVERVIEW_CAMERA.position);
      desiredTarget.set(...OVERVIEW_CAMERA.target);
    }

    if (reducedMotion && controlsRef.current) {
      camera.position.copy(desiredPosition);
      controlsRef.current.target.copy(desiredTarget);
      controlsRef.current.update();
      isTransitioningRef.current = false;
      return;
    }

    isTransitioningRef.current = true;
  }, [activeView, selectedAssetId, cameraRequestId, camera, reducedMotion]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls || !isTransitioningRef.current) {
      return;
    }

    const alpha = 1 - Math.exp(-5.2 * Math.min(delta, 0.1));
    camera.position.lerp(desiredPosition, alpha);
    controls.target.lerp(desiredTarget, alpha);
    controls.update();

    if (
      camera.position.distanceTo(desiredPosition) < 0.08 &&
      controls.target.distanceTo(desiredTarget) < 0.08
    ) {
      camera.position.copy(desiredPosition);
      controls.target.copy(desiredTarget);
      controls.update();
      isTransitioningRef.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.075}
      minDistance={9}
      maxDistance={92}
      maxPolarAngle={Math.PI / 2 - 0.06}
      target={OVERVIEW_CAMERA.target}
      onStart={() => {
        // Immediately yield control back to the user whenever they drag or zoom
        isTransitioningRef.current = false;
      }}
    />
  );
}
