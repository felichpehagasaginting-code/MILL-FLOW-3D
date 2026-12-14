import { useCallback, useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import type * as THREE from 'three';
import { useMillStore } from '../../store/useMillStore';
import type { SpatialAnomaly } from '../../types/mill';

interface BeaconPinProps {
  anomaly: SpatialAnomaly;
  reducedMotion: boolean;
}

function SpatialPin({ anomaly, reducedMotion }: BeaconPinProps) {
  const selectAsset = useMillStore((state) => state.selectAsset);
  const selectedAssetId = useMillStore((state) => state.selectedAssetId);

  const diamondRef = useRef<THREE.Mesh | null>(null);
  const pulseRingRef = useRef<THREE.Mesh | null>(null);

  const [px, py, pz] = anomaly.position_3d;
  // Elevate slightly if anomaly position was stored at ground Y=0 (legacy seed)
  const surfaceY = py > 0.4 ? py : 4.2;
  const isCritical = anomaly.severity >= 0.7;
  const isSelected = selectedAssetId === anomaly.asset_id;
  const color = isCritical ? '#E5484D' : '#E5A00D';

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (diamondRef.current) {
      const bob = reducedMotion ? 0 : Math.sin(t * 3.6 + anomaly.id) * 0.22;
      diamondRef.current.position.y = 2.0 + bob;
      if (!reducedMotion) {
        diamondRef.current.rotation.y = t * 2.1;
      }
    }
    if (pulseRingRef.current) {
      const p = reducedMotion ? 0.4 : (t * 0.9 + anomaly.id * 0.17) % 1;
      const s = 0.65 + p * 1.45;
      pulseRingRef.current.scale.set(s, s, 1);
      const mat = pulseRingRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - p) * 0.85;
    }
  });

  const handleClick = useCallback(
    (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation();
      selectAsset(anomaly.asset_id);
    },
    [anomaly.asset_id, selectAsset],
  );

  return (
    <group
      name={`spatial_beacon_${anomaly.id}`}
      position={[px, surfaceY, pz]}
      onClick={handleClick}
    >
      {/* Exact 2D-to-3D impact contact sphere on the asset surface */}
      <mesh>
        <sphereGeometry args={[0.24, 14, 14]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={2.4}
          roughness={0.2}
        />
      </mesh>

      {/* Expanding pulse halo ring at impact point */}
      <mesh ref={pulseRingRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
        <ringGeometry args={[0.42, 0.62, 28]} />
        <meshBasicMaterial color={color} transparent opacity={0.75} side={2} depthWrite={false} />
      </mesh>

      {/* Vertical tether rising to floating beacon diamond */}
      <mesh position={[0, 0.95, 0]}>
        <cylinderGeometry args={[0.045, 0.045, 1.9, 8]} />
        <meshBasicMaterial color={color} transparent opacity={0.72} />
      </mesh>

      {/* Rotating 3D beacon octahedron */}
      <mesh ref={diamondRef} position={[0, 2.0, 0]}>
        <octahedronGeometry args={[0.48, 0]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={2.5}
          roughness={0.2}
        />
      </mesh>

      {/* Compact coordinate chip when asset is selected or severity >= 0.85 */}
      {(isSelected || anomaly.severity >= 0.85) && (
        <Html
          position={[0, 3.1, 0]}
          center
          zIndexRange={[6, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div className="whitespace-nowrap rounded border border-[#E5484D]/70 bg-[#0B0F14]/92 px-2 py-0.5 font-mono-num text-[10px] font-semibold text-[#EDF2F7] shadow-lg">
            <span className="text-[#E5484D]">{anomaly.anomaly_type}</span>{' '}
            <span className="text-[#94A3B8]">
              ({px.toFixed(1)}, {surfaceY.toFixed(1)}, {pz.toFixed(1)})
            </span>
          </div>
        </Html>
      )}
    </group>
  );
}

/**
 * Renders 3D spatial pins at the exact `position_3d` coordinates produced by
 * the Python 2D-to-3D Backprojection Engine and broadcast over Go WebSocket.
 */
export function SpatialAnomalyBeacons({ reducedMotion }: { reducedMotion: boolean }) {
  const anomalies = useMillStore((state) => state.anomalies);

  // Deduplicate by asset_id keeping the highest-severity / most recent alert per asset
  const latestPerAsset = new Map<string, SpatialAnomaly>();
  for (const item of anomalies) {
    if (item.severity < 0.65) {
      continue;
    }
    const existing = latestPerAsset.get(item.asset_id);
    if (!existing || item.severity > existing.severity || item.id > existing.id) {
      latestPerAsset.set(item.asset_id, item);
    }
  }

  return (
    <group name="spatial_anomaly_beacons">
      {Array.from(latestPerAsset.values()).map((anomaly) => (
        <SpatialPin key={anomaly.id} anomaly={anomaly} reducedMotion={reducedMotion} />
      ))}
    </group>
  );
}
