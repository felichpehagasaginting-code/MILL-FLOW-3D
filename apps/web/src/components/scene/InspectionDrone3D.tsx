import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';

const ROTOR_OFFSETS: readonly [number, number][] = [
  [-0.55, -0.55],
  [0.55, -0.55],
  [-0.55, 0.55],
  [0.55, 0.55],
] as const;

const targetPos = new THREE.Vector3();

/**
 * Autonomous 3D Quadcopter Inspection Drone patrolling above Zone 4 CPO Tank Farm.
 * Automatically flies to and locks its volumetric scanning laser onto active VISION_DRONE
 * or TANK_OVERHEAT anomalies (or hovers closely over Tank #2 when Vision PiP is open).
 */
export function InspectionDrone3D({ reducedMotion }: { reducedMotion: boolean }) {
  const rootRef = useRef<THREE.Group | null>(null);
  const rotorRefs = useRef<(THREE.Mesh | null)[]>([]);
  const scanMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  useFrame(({ clock }, delta) => {
    const root = rootRef.current;
    if (!root) {
      return;
    }
    const dt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime();
    const state = useMillStore.getState();

    // Spin 4 quadcopter rotors at high RPM
    if (!state.isPaused && !reducedMotion) {
      rotorRefs.current.forEach((r, idx) => {
        if (r) {
          r.rotation.y += dt * (idx % 2 === 0 ? 32 : -32);
        }
      });
    }

    // Check if there is an active Tank Farm drone/overheat alert to lock onto
    const lockAnomaly = state.anomalies.find(
      (a) => a.source === 'VISION_DRONE' || a.anomaly_type === 'TANK_OVERHEAT',
    );
    const isLocked = Boolean(lockAnomaly || state.visionPipOpen);

    if (lockAnomaly) {
      targetPos.set(
        lockAnomaly.position_3d[0],
        Math.max(13.2, lockAnomaly.position_3d[1] + 3.4),
        lockAnomaly.position_3d[2],
      );
    } else if (state.visionPipOpen) {
      targetPos.set(39.5 + Math.cos(t * 0.6) * 1.4, 14.2, -0.5 + Math.sin(t * 0.6) * 1.4);
    } else {
      // Smooth figure-8 patrol loop over Tank #1, #2, #3
      const speed = state.isPaused || reducedMotion ? 0 : 0.32;
      const angle = t * speed;
      targetPos.set(
        34.8 + Math.cos(angle) * 8.2,
        14.6 + Math.sin(t * 1.6) * 0.35,
        Math.sin(angle * 2) * 5.8,
      );
    }

    const lerpRate = reducedMotion ? 1 : 1 - Math.exp(-3.0 * dt);
    root.position.lerp(targetPos, lerpRate);

    // Subtle pitch/roll tilt while banking
    if (!reducedMotion) {
      root.rotation.z = Math.sin(t * 0.9) * 0.06;
      root.rotation.x = Math.cos(t * 0.7) * 0.05;
      root.rotation.y = Math.atan2(targetPos.x - root.position.x, targetPos.z - root.position.z);
    }

    if (scanMatRef.current) {
      const pulse = reducedMotion ? 0.8 : 0.65 + 0.35 * Math.sin(t * 6.5);
      scanMatRef.current.color.set(lockAnomaly ? '#FF4048' : '#2BB673');
      scanMatRef.current.opacity = (isLocked ? 0.28 : 0.14) * pulse;
    }
  });

  return (
    <group ref={rootRef} name="inspection_drone_3d" position={[34.8, 14.6, 0]}>
      {/* Central carbon-fiber drone chassis */}
      <mesh>
        <boxGeometry args={[0.76, 0.24, 0.76]} />
        <meshStandardMaterial color="#1E293B" roughness={0.35} metalness={0.7} />
      </mesh>
      {/* Top GPS dome */}
      <mesh position={[0, 0.18, 0]}>
        <cylinderGeometry args={[0.18, 0.22, 0.12, 12]} />
        <meshStandardMaterial color="#E5A00D" roughness={0.35} metalness={0.4} />
      </mesh>
      {/* Diagonal carbon arms */}
      <mesh rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[1.55, 0.07, 0.1]} />
        <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.75} />
      </mesh>
      <mesh rotation={[0, -Math.PI / 4, 0]}>
        <boxGeometry args={[1.55, 0.07, 0.1]} />
        <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.75} />
      </mesh>

      {/* 4 Spinning Rotors + Navigation LEDs */}
      {ROTOR_OFFSETS.map(([rx, rz], idx) => (
        <group key={`${rx}_${rz}`} position={[rx, 0.08, rz]}>
          <mesh
            ref={(el) => {
              rotorRefs.current[idx] = el;
            }}
          >
            <boxGeometry args={[0.62, 0.02, 0.08]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.3} metalness={0.6} />
          </mesh>
          <mesh position={[0, -0.06, 0]}>
            <sphereGeometry args={[0.055, 8, 8]} />
            <meshBasicMaterial color={idx < 2 ? '#2BB673' : '#E5484D'} />
          </mesh>
        </group>
      ))}

      {/* Downward gimbal camera + volumetric laser scan frustum */}
      <mesh position={[0, -0.2, 0]}>
        <sphereGeometry args={[0.14, 10, 10]} />
        <meshStandardMaterial color="#0F172A" roughness={0.2} metalness={0.85} />
      </mesh>
      <mesh position={[0, -2.6, 0]}>
        <coneGeometry args={[1.85, 4.8, 16, 1, true]} />
        <meshBasicMaterial
          ref={scanMatRef}
          color="#2BB673"
          transparent
          opacity={0.16}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}
