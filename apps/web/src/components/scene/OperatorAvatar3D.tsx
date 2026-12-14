import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';
import { walkthroughRuntime } from './walkthroughStateRef';

/**
 * Procedural 3D Palm Oil Mill Operator Avatar (yellow K3 safety helmet with headlamp,
 * hi-vis reflective orange vest, articulated swinging limbs, crouch/sprint posture,
 * and soft ground contact shadow). Visible in 3rd-Person; ground shadow only in 1st-Person.
 */
export function OperatorAvatar3D() {
  const cameraMode = useMillStore((state) => state.cameraMode);
  const perspective = useMillStore((state) => state.walkthroughPerspective);
  const headlampEnabled = useMillStore((state) => state.headlampEnabled);
  const shadows = useMillStore((state) => state.graphics.shadows);

  const rootRef = useRef<THREE.Group | null>(null);
  const bodyRef = useRef<THREE.Group | null>(null);
  const headRef = useRef<THREE.Group | null>(null);
  const leftArmRef = useRef<THREE.Group | null>(null);
  const rightArmRef = useRef<THREE.Group | null>(null);
  const leftLegRef = useRef<THREE.Group | null>(null);
  const rightLegRef = useRef<THREE.Group | null>(null);

  const shadowMat = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      grad.addColorStop(0, 'rgba(5, 8, 12, 0.55)');
      grad.addColorStop(1, 'rgba(5, 8, 12, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    }
    const tex = new THREE.CanvasTexture(canvas);
    return new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
    });
  }, []);

  useEffect(() => {
    return () => {
      shadowMat.map?.dispose();
      shadowMat.dispose();
    };
  }, [shadowMat]);

  useFrame(() => {
    const root = rootRef.current;
    if (!root) return;

    const h = walkthroughRuntime.human;
    root.position.set(h.x, h.y, h.z);
    // Align avatar facing direction with camera yaw (-Z forward when yaw = 0)
    root.rotation.y = walkthroughRuntime.yaw;

    if (bodyRef.current) {
      const crouchDrop = h.isCrouching ? -0.34 : 0;
      const walkBounce = h.isGrounded ? Math.abs(Math.sin(h.bobPhase)) * 0.055 : 0.04;
      bodyRef.current.position.y = crouchDrop + walkBounce - h.landingDip;
      bodyRef.current.rotation.x = h.isSprinting ? -0.14 : h.isCrouching ? -0.2 : -0.02;
    }

    if (headRef.current) {
      headRef.current.rotation.x = THREE.MathUtils.clamp(walkthroughRuntime.pitch * 0.55, -0.45, 0.45);
    }

    const speedFactor = Math.min(1, h.horizontalSpeed / 4.6);
    const swingAmp = h.isGrounded ? (h.isSprinting ? 0.78 : 0.52) * speedFactor : 0.25;
    const swing = Math.sin(h.bobPhase) * swingAmp;

    if (leftLegRef.current && rightLegRef.current) {
      leftLegRef.current.rotation.x = swing;
      rightLegRef.current.rotation.x = -swing;
    }
    if (leftArmRef.current && rightArmRef.current) {
      leftArmRef.current.rotation.x = -swing * 0.82;
      rightArmRef.current.rotation.x = swing * 0.82;
    }
  });

  if (cameraMode !== 'walkthrough') {
    return null;
  }

  const showBody = perspective === 'third';

  return (
    <group ref={rootRef}>
      {/* Ground Contact Shadow beneath feet (always visible in 1st & 3rd person) */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} material={shadowMat}>
        <planeGeometry args={[1.15, 1.15]} />
      </mesh>

      {/* Full Articulated K3 Operator Body (visible in 3rd-Person) */}
      <group ref={bodyRef} visible={showBody}>
        {/* Left Leg */}
        <group ref={leftLegRef} position={[-0.14, 0.78, 0]}>
          <mesh position={[0, -0.34, 0]} castShadow={shadows}>
            <boxGeometry args={[0.19, 0.68, 0.2]} />
            <meshStandardMaterial color="#1E293B" roughness={0.82} />
          </mesh>
          {/* Safety Boot */}
          <mesh position={[0, -0.71, -0.04]} castShadow={shadows}>
            <boxGeometry args={[0.2, 0.14, 0.3]} />
            <meshStandardMaterial color="#0F172A" roughness={0.65} />
          </mesh>
        </group>

        {/* Right Leg */}
        <group ref={rightLegRef} position={[0.14, 0.78, 0]}>
          <mesh position={[0, -0.34, 0]} castShadow={shadows}>
            <boxGeometry args={[0.19, 0.68, 0.2]} />
            <meshStandardMaterial color="#1E293B" roughness={0.82} />
          </mesh>
          {/* Safety Boot */}
          <mesh position={[0, -0.71, -0.04]} castShadow={shadows}>
            <boxGeometry args={[0.2, 0.14, 0.3]} />
            <meshStandardMaterial color="#0F172A" roughness={0.65} />
          </mesh>
        </group>

        {/* Torso + Hi-Vis K3 Safety Vest */}
        <mesh position={[0, 1.14, 0]} castShadow={shadows}>
          <boxGeometry args={[0.48, 0.62, 0.27]} />
          <meshStandardMaterial color="#EA580C" roughness={0.62} />
        </mesh>
        {/* Reflective Silver-Yellow K3 Stripes (Front & Back) */}
        <mesh position={[0, 1.04, 0]}>
          <boxGeometry args={[0.5, 0.075, 0.29]} />
          <meshStandardMaterial
            color="#FDE047"
            emissive="#FACC15"
            emissiveIntensity={0.35}
            roughness={0.35}
          />
        </mesh>
        <mesh position={[0, 1.24, 0]}>
          <boxGeometry args={[0.5, 0.06, 0.29]} />
          <meshStandardMaterial
            color="#FDE047"
            emissive="#FACC15"
            emissiveIntensity={0.35}
            roughness={0.35}
          />
        </mesh>

        {/* Left Arm */}
        <group ref={leftArmRef} position={[-0.32, 1.38, 0]}>
          <mesh position={[0, -0.26, 0]} castShadow={shadows}>
            <boxGeometry args={[0.14, 0.52, 0.15]} />
            <meshStandardMaterial color="#334155" roughness={0.75} />
          </mesh>
          <mesh position={[0, -0.54, 0]}>
            <boxGeometry args={[0.12, 0.12, 0.12]} />
            <meshStandardMaterial color="#E2B48D" roughness={0.75} />
          </mesh>
        </group>

        {/* Right Arm */}
        <group ref={rightArmRef} position={[0.32, 1.38, 0]}>
          <mesh position={[0, -0.26, 0]} castShadow={shadows}>
            <boxGeometry args={[0.14, 0.52, 0.15]} />
            <meshStandardMaterial color="#334155" roughness={0.75} />
          </mesh>
          <mesh position={[0, -0.54, 0]}>
            <boxGeometry args={[0.12, 0.12, 0.12]} />
            <meshStandardMaterial color="#E2B48D" roughness={0.75} />
          </mesh>
        </group>

        {/* Head + Yellow K3 Safety Helmet + Headlamp */}
        <group ref={headRef} position={[0, 1.56, 0]}>
          <mesh castShadow={shadows}>
            <sphereGeometry args={[0.14, 12, 10]} />
            <meshStandardMaterial color="#E2B48D" roughness={0.7} />
          </mesh>
          {/* Yellow Safety Helmet Dome */}
          <mesh position={[0, 0.06, 0]} castShadow={shadows}>
            <sphereGeometry args={[0.165, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial color="#E5A00D" roughness={0.32} metalness={0.12} />
          </mesh>
          {/* Helmet Brim */}
          <mesh position={[0, 0.04, -0.05]}>
            <cylinderGeometry args={[0.185, 0.185, 0.025, 14]} />
            <meshStandardMaterial color="#D99409" roughness={0.35} />
          </mesh>
          {/* Helmet Front Headlamp LED */}
          <mesh position={[0, 0.09, -0.165]}>
            <boxGeometry args={[0.08, 0.05, 0.04]} />
            <meshStandardMaterial
              color={headlampEnabled ? '#FFFBEB' : '#475569'}
              emissive={headlampEnabled ? '#FEF08A' : '#000000'}
              emissiveIntensity={headlampEnabled ? 2.4 : 0}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
}
