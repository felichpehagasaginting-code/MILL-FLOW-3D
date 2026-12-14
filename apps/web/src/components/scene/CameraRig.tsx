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
const moveForward = new THREE.Vector3();
const moveRight = new THREE.Vector3();
const lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');

export function CameraRig({ reducedMotion }: CameraRigProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const { camera, gl } = useThree();

  const activeView = useMillStore((state) => state.activeView);
  const selectedAssetId = useMillStore((state) => state.selectedAssetId);
  const cameraRequestId = useMillStore((state) => state.cameraRequestId);
  const cameraMode = useMillStore((state) => state.cameraMode);

  const isTransitioningRef = useRef(false);
  const lastHandledRequestRef = useRef(-1);
  const keysRef = useRef<Set<string>>(new Set());
  const draggingRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const yawPitchRef = useRef({ yaw: -1.18, pitch: 0.04 });

  // Enter / exit First-Person Walkthrough Mode (eye height y = 1.9m along mill access road)
  useEffect(() => {
    if (cameraMode === 'walkthrough') {
      isTransitioningRef.current = false;
      camera.position.set(-30, 1.9, 13.6);
      yawPitchRef.current = { yaw: -1.24, pitch: 0.06 };
      lookEuler.set(yawPitchRef.current.pitch, yawPitchRef.current.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(lookEuler);
    } else {
      keysRef.current.clear();
      draggingRef.current = false;
    }
  }, [cameraMode, camera]);

  // WASD / Arrow movement & Click-Drag Look listeners while in Walkthrough Mode
  useEffect(() => {
    if (cameraMode !== 'walkthrough') {
      return;
    }
    const dom = gl.domElement;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        return;
      }
      keysRef.current.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    const onPointerDown = (e: PointerEvent) => {
      draggingRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) {
        return;
      }
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      yawPitchRef.current.yaw -= dx * 0.0042;
      yawPitchRef.current.pitch = Math.max(
        -0.75,
        Math.min(0.85, yawPitchRef.current.pitch - dy * 0.0036),
      );
    };
    const onPointerUp = () => {
      draggingRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [cameraMode, gl]);

  useEffect(() => {
    if (cameraMode !== 'orbit') {
      return;
    }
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
  }, [activeView, selectedAssetId, cameraRequestId, camera, reducedMotion, cameraMode]);

  useFrame((state, delta) => {
    const cam = state.camera;
    const dt = Math.min(delta, 0.1);

    if (cameraMode === 'walkthrough') {
      lookEuler.set(yawPitchRef.current.pitch, yawPitchRef.current.yaw, 0, 'YXZ');
      cam.quaternion.setFromEuler(lookEuler);

      const keys = keysRef.current;
      const speed = 13.5 * dt;
      cam.getWorldDirection(moveForward);
      moveForward.y = 0;
      if (moveForward.lengthSq() > 1e-5) {
        moveForward.normalize();
      }
      moveRight.crossVectors(moveForward, cam.up).normalize();

      if (keys.has('w') || keys.has('arrowup')) {
        cam.position.addScaledVector(moveForward, speed);
      }
      if (keys.has('s') || keys.has('arrowdown')) {
        cam.position.addScaledVector(moveForward, -speed);
      }
      if (keys.has('d') || keys.has('arrowright')) {
        cam.position.addScaledVector(moveRight, speed);
      }
      if (keys.has('a') || keys.has('arrowleft')) {
        cam.position.addScaledVector(moveRight, -speed);
      }
      if (keys.has('e') || keys.has(' ')) {
        cam.position.y += speed * 0.65;
      }
      if (keys.has('c') || keys.has('shift')) {
        cam.position.y -= speed * 0.65;
      }

      // Clamp smoothly within factory compound & above ground floor
      cam.position.x = Math.max(-58, Math.min(56, cam.position.x));
      cam.position.z = Math.max(-26, Math.min(26, cam.position.z));
      cam.position.y = Math.max(1.75, Math.min(18.0, cam.position.y));
      return;
    }

    const controls = controlsRef.current;
    if (!controls || !isTransitioningRef.current) {
      return;
    }

    const alpha = 1 - Math.exp(-5.2 * dt);
    cam.position.lerp(desiredPosition, alpha);
    controls.target.lerp(desiredTarget, alpha);
    controls.update();

    if (
      cam.position.distanceTo(desiredPosition) < 0.08 &&
      controls.target.distanceTo(desiredTarget) < 0.08
    ) {
      cam.position.copy(desiredPosition);
      controls.target.copy(desiredTarget);
      controls.update();
      isTransitioningRef.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={cameraMode === 'orbit'}
      enableDamping
      dampingFactor={0.075}
      minDistance={9}
      maxDistance={92}
      maxPolarAngle={Math.PI / 2 - 0.06}
      target={OVERVIEW_CAMERA.target}
      onStart={() => {
        isTransitioningRef.current = false;
      }}
    />
  );
}
