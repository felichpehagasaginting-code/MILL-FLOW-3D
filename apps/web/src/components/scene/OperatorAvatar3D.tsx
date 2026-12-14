import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';
import { walkthroughRuntime } from './walkthroughStateRef';

/**
 * Upgraded ergonomic 3D Palm Oil Mill Operator Avatar:
 * rounded capsule limbs, reflective K3 hi-vis safety vest, yellow safety helmet + headlamp,
 * waist HT walkie-talkie with antenna, safety boots, and glowing inspection tablet in right hand.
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
      grad.addColorStop(0, 'rgba(5, 8, 12, 0.58)');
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
    root.rotation.y = walkthroughRuntime.yaw;

    if (bodyRef.current) {
      const crouchDrop = h.isCrouching ? -0.34 : 0;
      const walkBounce = h.isGrounded ? Math.abs(Math.sin(h.bobPhase)) * 0.055 : 0.04;
      bodyRef.current.position.y = crouchDrop + walkBounce - h.landingDip;
      bodyRef.current.rotation.x = h.isSprinting ? -0.14 : h.isCrouching ? -0.2 : -0.02;
    }

    if (headRef.current) {
      headRef.current.rotation.x = THREE.MathUtils.clamp(
        walkthroughRuntime.pitch * 0.55,
        -0.45,
        0.45,
      );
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
      // Right arm holds inspection tablet slightly forward while walking
      rightArmRef.current.rotation.x = swing * 0.55 + 0.22;
    }
  });

  if (cameraMode !== 'walkthrough') {
    return null;
  }

  const showBody = perspective === 'third';

  return (
    <group ref={rootRef}>
      {/* Ground Contact Shadow beneath feet */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} material={shadowMat}>
        <planeGeometry args={[1.18, 1.18]} />
      </mesh>

      {/* Ergonomic Articulated K3 Operator Body (visible in 3rd-Person) */}
      <group ref={bodyRef} visible={showBody}>
        {/* Pelvis / Safety Belt */}
        <mesh position={[0, 0.82, 0]} castShadow={shadows}>
          <cylinderGeometry args={[0.21, 0.22, 0.14, 14]} />
          <meshStandardMaterial color="#1E293B" roughness={0.78} />
        </mesh>

        {/* Waist HT Walkie-Talkie + Antenna (left hip) */}
        <group position={[-0.25, 0.86, 0.02]}>
          <mesh castShadow={shadows}>
            <boxGeometry args={[0.07, 0.14, 0.05]} />
            <meshStandardMaterial color="#0F172A" roughness={0.45} metalness={0.4} />
          </mesh>
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.14, 6]} />
            <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.7} />
          </mesh>
        </group>

        {/* Left Leg (Rounded Capsule + Reflective Cuff + Safety Boot) */}
        <group ref={leftLegRef} position={[-0.13, 0.78, 0]}>
          <mesh position={[0, -0.34, 0]} castShadow={shadows}>
            <capsuleGeometry args={[0.095, 0.48, 6, 12]} />
            <meshStandardMaterial color="#1E293B" roughness={0.82} />
          </mesh>
          <mesh position={[0, -0.54, 0]}>
            <cylinderGeometry args={[0.102, 0.102, 0.05, 12]} />
            <meshStandardMaterial
              color="#FDE047"
              emissive="#FACC15"
              emissiveIntensity={0.28}
            />
          </mesh>
          <mesh position={[0, -0.7, -0.04]} castShadow={shadows}>
            <boxGeometry args={[0.18, 0.14, 0.29]} />
            <meshStandardMaterial color="#0F172A" roughness={0.62} />
          </mesh>
        </group>

        {/* Right Leg */}
        <group ref={rightLegRef} position={[0.13, 0.78, 0]}>
          <mesh position={[0, -0.34, 0]} castShadow={shadows}>
            <capsuleGeometry args={[0.095, 0.48, 6, 12]} />
            <meshStandardMaterial color="#1E293B" roughness={0.82} />
          </mesh>
          <mesh position={[0, -0.54, 0]}>
            <cylinderGeometry args={[0.102, 0.102, 0.05, 12]} />
            <meshStandardMaterial
              color="#FDE047"
              emissive="#FACC15"
              emissiveIntensity={0.28}
            />
          </mesh>
          <mesh position={[0, -0.7, -0.04]} castShadow={shadows}>
            <boxGeometry args={[0.18, 0.14, 0.29]} />
            <meshStandardMaterial color="#0F172A" roughness={0.62} />
          </mesh>
        </group>

        {/* Torso + Rounded Hi-Vis K3 Safety Vest */}
        <mesh position={[0, 1.15, 0]} castShadow={shadows}>
          <cylinderGeometry args={[0.24, 0.21, 0.6, 16]} />
          <meshStandardMaterial color="#EA580C" roughness={0.6} />
        </mesh>
        {/* Reflective K3 Vest Rings */}
        <mesh position={[0, 1.04, 0]}>
          <cylinderGeometry args={[0.232, 0.228, 0.065, 16]} />
          <meshStandardMaterial
            color="#FDE047"
            emissive="#FACC15"
            emissiveIntensity={0.42}
            roughness={0.32}
          />
        </mesh>
        <mesh position={[0, 1.24, 0]}>
          <cylinderGeometry args={[0.246, 0.242, 0.055, 16]} />
          <meshStandardMaterial
            color="#FDE047"
            emissive="#FACC15"
            emissiveIntensity={0.42}
            roughness={0.32}
          />
        </mesh>
        {/* Neck Collar */}
        <mesh position={[0, 1.46, 0]}>
          <cylinderGeometry args={[0.075, 0.09, 0.1, 12]} />
          <meshStandardMaterial color="#E2B48D" roughness={0.72} />
        </mesh>

        {/* Left Arm (Rounded Capsule) */}
        <group ref={leftArmRef} position={[-0.31, 1.38, 0]}>
          <mesh position={[0, -0.24, 0]} castShadow={shadows}>
            <capsuleGeometry args={[0.07, 0.36, 6, 10]} />
            <meshStandardMaterial color="#334155" roughness={0.75} />
          </mesh>
          <mesh position={[0, -0.49, 0]}>
            <sphereGeometry args={[0.068, 10, 8]} />
            <meshStandardMaterial color="#E2B48D" roughness={0.75} />
          </mesh>
        </group>

        {/* Right Arm + Glowing Inspection Tablet */}
        <group ref={rightArmRef} position={[0.31, 1.38, 0]}>
          <mesh position={[0, -0.24, 0]} castShadow={shadows}>
            <capsuleGeometry args={[0.07, 0.36, 6, 10]} />
            <meshStandardMaterial color="#334155" roughness={0.75} />
          </mesh>
          <mesh position={[0, -0.49, 0]}>
            <sphereGeometry args={[0.068, 10, 8]} />
            <meshStandardMaterial color="#E2B48D" roughness={0.75} />
          </mesh>
          {/* Rugged Industrial Inspection Tablet */}
          <group position={[-0.04, -0.5, -0.14]} rotation={[0.45, -0.2, 0]}>
            <mesh>
              <boxGeometry args={[0.18, 0.025, 0.24]} />
              <meshStandardMaterial color="#0F172A" roughness={0.45} metalness={0.5} />
            </mesh>
            <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.14, 0.19]} />
              <meshStandardMaterial
                color="#0EA5E9"
                emissive="#38BDF8"
                emissiveIntensity={1.1}
              />
            </mesh>
          </group>
        </group>

        {/* Head + Yellow K3 Safety Helmet + Headlamp */}
        <group ref={headRef} position={[0, 1.58, 0]}>
          <mesh castShadow={shadows}>
            <sphereGeometry args={[0.138, 14, 12]} />
            <meshStandardMaterial color="#E2B48D" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.055, 0]} castShadow={shadows}>
            <sphereGeometry args={[0.165, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial color="#E5A00D" roughness={0.3} metalness={0.14} />
          </mesh>
          <mesh position={[0, 0.035, -0.05]}>
            <cylinderGeometry args={[0.185, 0.185, 0.025, 16]} />
            <meshStandardMaterial color="#D99409" roughness={0.34} />
          </mesh>
          <mesh position={[0, 0.085, -0.165]}>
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
