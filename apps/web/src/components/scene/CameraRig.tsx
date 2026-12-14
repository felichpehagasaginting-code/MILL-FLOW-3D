import { useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ASSET_MAP, OVERVIEW_CAMERA, ZONE_MAP } from '../../domain/millAssets';
import { resolveHorizontalCollision } from '../../domain/millColliders';
import {
  createInitialHumanState,
  findNearestInspectableAsset,
  stepHumanLocomotion,
} from '../../domain/walkthroughPhysics';
import { useMillStore } from '../../store/useMillStore';
import { playFootstepSound } from '../../utils/industrialAudio';
import { walkthroughRuntime } from './walkthroughStateRef';

interface CameraRigProps {
  reducedMotion: boolean;
}

const desiredPosition = new THREE.Vector3();
const desiredTarget = new THREE.Vector3();
const lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const lookDir = new THREE.Vector3();
const thirdCamTarget = new THREE.Vector3();

function setCameraFovIfPerspective(camera: THREE.Camera, targetFov: number, alpha: number) {
  if (camera instanceof THREE.PerspectiveCamera) {
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * alpha;
      camera.updateProjectionMatrix();
    }
  }
}

export function CameraRig({ reducedMotion }: CameraRigProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const headlampRef = useRef<THREE.SpotLight | null>(null);
  const headlampTarget = useMemo(() => new THREE.Object3D(), []);
  const { gl } = useThree();

  const activeView = useMillStore((state) => state.activeView);
  const selectedAssetId = useMillStore((state) => state.selectedAssetId);
  const cameraRequestId = useMillStore((state) => state.cameraRequestId);
  const cameraMode = useMillStore((state) => state.cameraMode);
  const headlampEnabled = useMillStore((state) => state.headlampEnabled);

  const isTransitioningRef = useRef(false);
  const lastHandledRequestRef = useRef(-1);
  const snapInstantRef = useRef(false);
  const needsWalkthroughSpawnRef = useRef(false);
  const keysRef = useRef<Set<string>>(new Set());
  const jumpQueuedRef = useRef(false);
  const draggingRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const hudSyncAccRef = useRef(0);

  // Enter / exit Human Walkthrough Mode
  useEffect(() => {
    if (cameraMode === 'walkthrough') {
      isTransitioningRef.current = false;
      walkthroughRuntime.human = createInitialHumanState();
      walkthroughRuntime.yaw = -1.32;
      walkthroughRuntime.pitch = 0.02;
      needsWalkthroughSpawnRef.current = true;
    } else {
      keysRef.current.clear();
      jumpQueuedRef.current = false;
      draggingRef.current = false;
      walkthroughRuntime.virtualInput.forward = 0;
      walkthroughRuntime.virtualInput.strafe = 0;
      walkthroughRuntime.virtualInput.jumpQueued = false;
      if (document.pointerLockElement === gl.domElement) {
        document.exitPointerLock?.();
      }
      useMillStore.getState().setPointerLocked(false);
    }
  }, [cameraMode, gl]);

  // Keyboard, Hybrid Pointer Lock (Click-to-Lock FPS Look), and Click-Drag fallback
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
      const key = e.key.toLowerCase();

      if (key === ' ') {
        e.preventDefault();
        jumpQueuedRef.current = true;
        return;
      }
      if (key === 'tab') {
        e.preventDefault();
        useMillStore.getState().toggleWalkthroughPerspective();
        return;
      }
      if (key === 'b') {
        e.preventDefault();
        useMillStore.getState().toggleHeadlamp();
        return;
      }
      if (key === 'e') {
        const nearby = useMillStore.getState().nearbyAssetId;
        if (nearby) {
          e.preventDefault();
          if (document.pointerLockElement === dom) {
            document.exitPointerLock?.();
          }
          useMillStore.getState().selectAsset(nearby);
        }
        return;
      }

      keysRef.current.add(key);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    const onBlur = () => {
      keysRef.current.clear();
      draggingRef.current = false;
    };

    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === dom;
      useMillStore.getState().setPointerLocked(locked);
      if (locked) {
        draggingRef.current = false;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      // On desktop mouse, support both Click-Drag and Pointer Lock
      draggingRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };

      if (
        e.pointerType === 'mouse' &&
        document.pointerLockElement !== dom &&
        typeof dom.requestPointerLock === 'function'
      ) {
        try {
          const maybePromise = dom.requestPointerLock() as unknown as Promise<void> | undefined;
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {
              // Headless or sandboxed browser fallback: click-drag continues seamlessly
            });
          }
        } catch {
          // Fallback to click-drag
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (document.pointerLockElement === dom) {
        walkthroughRuntime.yaw -= e.movementX * 0.0024;
        walkthroughRuntime.pitch = Math.max(
          -1.15,
          Math.min(1.15, walkthroughRuntime.pitch - e.movementY * 0.0022),
        );
        return;
      }
      if (!draggingRef.current) {
        return;
      }
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      walkthroughRuntime.yaw -= dx * 0.0042;
      walkthroughRuntime.pitch = Math.max(
        -1.15,
        Math.min(1.15, walkthroughRuntime.pitch - dy * 0.0036),
      );
    };

    const onPointerUp = () => {
      draggingRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [cameraMode, gl]);

  // Orbit Camera transition targets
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

    snapInstantRef.current = reducedMotion;
    isTransitioningRef.current = true;
  }, [activeView, selectedAssetId, cameraRequestId, reducedMotion, cameraMode]);

  useFrame((state, delta) => {
    const cam = state.camera;
    const dt = Math.min(delta, 0.08);

    if (cameraMode === 'walkthrough') {
      const store = useMillStore.getState();
      const keys = keysRef.current;

      const keyFwd =
        (keys.has('w') || keys.has('arrowup') ? 1 : 0) -
        (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
      const keyStrafe =
        (keys.has('d') || keys.has('arrowright') ? 1 : 0) -
        (keys.has('a') || keys.has('arrowleft') ? 1 : 0);

      const forward = THREE.MathUtils.clamp(
        keyFwd + walkthroughRuntime.virtualInput.forward,
        -1,
        1,
      );
      const strafe = THREE.MathUtils.clamp(
        keyStrafe + walkthroughRuntime.virtualInput.strafe,
        -1,
        1,
      );
      const jump = jumpQueuedRef.current || walkthroughRuntime.virtualInput.jumpQueued;
      jumpQueuedRef.current = false;
      walkthroughRuntime.virtualInput.jumpQueued = false;

      const events = stepHumanLocomotion(
        walkthroughRuntime.human,
        {
          forward,
          strafe,
          sprint: keys.has('shift'),
          crouch: keys.has('c') || keys.has('control'),
          jump,
          yaw: walkthroughRuntime.yaw,
        },
        dt,
        reducedMotion,
      );

      if (store.audioEnabled && (events.stepTriggered || events.landed)) {
        playFootstepSound(
          events.surface,
          walkthroughRuntime.human.isSprinting,
          events.landed,
        );
      }

      const h = walkthroughRuntime.human;
      const eyeY = h.y + h.eyeHeight - h.landingDip + h.bobOffsetY;
      const sinYaw = Math.sin(walkthroughRuntime.yaw);
      const cosYaw = Math.cos(walkthroughRuntime.yaw);

      // Dynamic human FOV (54 deg walk, 58 deg sprint)
      const targetFov = h.isSprinting ? 58 : 54;
      setCameraFovIfPerspective(
        cam,
        targetFov,
        needsWalkthroughSpawnRef.current ? 1 : 1 - Math.exp(-8 * dt),
      );
      needsWalkthroughSpawnRef.current = false;

      if (store.walkthroughPerspective === 'first') {
        const sideBobX = cosYaw * h.bobOffsetX;
        const sideBobZ = -sinYaw * h.bobOffsetX;
        cam.position.set(h.x + sideBobX, eyeY, h.z + sideBobZ);
        lookEuler.set(walkthroughRuntime.pitch, walkthroughRuntime.yaw, 0, 'YXZ');
        cam.quaternion.setFromEuler(lookEuler);
      } else {
        // 3rd-Person Over-the-Shoulder Camera with collision pull-in
        const camBackDist = 3.5;
        const shoulderRight = 0.55;
        const rawCamX = h.x + sinYaw * camBackDist + cosYaw * shoulderRight;
        const rawCamZ = h.z + cosYaw * camBackDist - sinYaw * shoulderRight;
        const safeCam = resolveHorizontalCollision(rawCamX, rawCamZ, 0.35, h.y + 1.2);
        const camY = Math.max(
          h.y + 1.15,
          eyeY + 0.65 - Math.sin(walkthroughRuntime.pitch) * 1.4,
        );
        cam.position.lerp(
          desiredPosition.set(safeCam.x, camY, safeCam.z),
          1 - Math.exp(-14 * dt),
        );

        const lookAheadDist = 9.0;
        thirdCamTarget.set(
          h.x - sinYaw * lookAheadDist,
          eyeY + Math.sin(walkthroughRuntime.pitch) * 5.0,
          h.z - cosYaw * lookAheadDist,
        );
        cam.lookAt(thirdCamTarget);
      }

      // Sync safety-helmet headlamp spotlight
      if (headlampRef.current) {
        cam.getWorldDirection(lookDir);
        headlampRef.current.position.set(h.x, eyeY + 0.14, h.z);
        headlampTarget.position.set(
          h.x + lookDir.x * 14,
          eyeY + lookDir.y * 14 - 0.5,
          h.z + lookDir.z * 14,
        );
        headlampTarget.updateMatrixWorld();
      }

      // Throttle HUD proximity & zone updates (~6 Hz, zero churn if unchanged)
      hudSyncAccRef.current += dt;
      if (hudSyncAccRef.current >= 0.16) {
        hudSyncAccRef.current = 0;
        const nearbyAssetId = findNearestInspectableAsset(
          h.x,
          h.z,
          walkthroughRuntime.yaw,
          8.5,
        );
        store.setWalkthroughHudState({
          nearbyAssetId,
          surface: h.surface,
          zoneLabel: h.zoneLabel,
        });
      }
      return;
    }

    // Restore Orbit FOV smoothly (42 deg)
    setCameraFovIfPerspective(cam, 42, 1 - Math.exp(-8 * dt));

    const controls = controlsRef.current;
    if (!controls || !isTransitioningRef.current) {
      return;
    }

    if (snapInstantRef.current) {
      cam.position.copy(desiredPosition);
      controls.target.copy(desiredTarget);
      controls.update();
      isTransitioningRef.current = false;
      snapInstantRef.current = false;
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
    <>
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
      <primitive object={headlampTarget} />
      {cameraMode === 'walkthrough' && headlampEnabled && (
        <spotLight
          ref={headlampRef}
          target={headlampTarget}
          intensity={14}
          distance={34}
          angle={0.58}
          penumbra={0.48}
          decay={1.4}
          color="#FFF7DC"
        />
      )}
    </>
  );
}
