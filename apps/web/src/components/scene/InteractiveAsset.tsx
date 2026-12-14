import { useCallback, useRef, type ReactNode } from 'react';
import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import type * as THREE from 'three';
import { ASSET_MAP } from '../../domain/millAssets';
import { useMillStore } from '../../store/useMillStore';

interface InteractiveAssetProps {
  assetId: string;
  position: [number, number, number];
  ringRadius?: number;
  labelHeight?: number;
  children: ReactNode;
}

export function InteractiveAsset({
  assetId,
  position,
  ringRadius = 3.2,
  labelHeight = 6.5,
  children,
}: InteractiveAssetProps) {
  const selectedAssetId = useMillStore((state) => state.selectedAssetId);
  const hoveredAssetId = useMillStore((state) => state.hoveredAssetId);
  const selectAsset = useMillStore((state) => state.selectAsset);
  const setHoveredAsset = useMillStore((state) => state.setHoveredAsset);
  const status = useMillStore((state) => state.tick.assets[assetId]?.status ?? 'OPTIMAL');
  const hasHighAnomaly = useMillStore((state) =>
    state.anomalies.some((a) => a.asset_id === assetId && a.severity >= 0.7),
  );
  const beaconRef = useRef<THREE.Mesh | null>(null);

  useFrame(({ clock }) => {
    if (!beaconRef.current || !hasHighAnomaly) {
      return;
    }
    const t = clock.getElapsedTime();
    beaconRef.current.position.y = labelHeight + 0.55 + Math.sin(t * 3.2) * 0.25;
    beaconRef.current.rotation.y = t * 1.8;
  });

  const isSelected = selectedAssetId === assetId;
  const isHovered = hoveredAssetId === assetId;
  const asset = ASSET_MAP[assetId];

  const handleClick = useCallback(
    (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation();
      selectAsset(assetId);
    },
    [assetId, selectAsset],
  );

  const handlePointerOver = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation();
      setHoveredAsset(assetId);
      document.body.style.cursor = 'pointer';
    },
    [assetId, setHoveredAsset],
  );

  const handlePointerOut = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation();
      if (useMillStore.getState().hoveredAssetId === assetId) {
        setHoveredAsset(null);
      }
      document.body.style.cursor = 'auto';
    },
    [assetId, setHoveredAsset],
  );

  const ringColor =
    status === 'CRITICAL' || hasHighAnomaly
      ? '#E5484D'
      : isSelected
        ? '#E5A00D'
        : isHovered
          ? '#7CC4FA'
          : '#243040';

  const showRing = isSelected || isHovered || status !== 'OPTIMAL' || hasHighAnomaly;

  return (
    <group
      name={assetId}
      position={position}
      onClick={handleClick}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
    >
      {children}

      {showRing && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
          <ringGeometry args={[ringRadius * 0.9, ringRadius, 48]} />
          <meshBasicMaterial
            color={ringColor}
            transparent
            opacity={isSelected ? 0.9 : 0.65}
          />
        </mesh>
      )}

      {hasHighAnomaly && (
        <group name={`${assetId}_anomaly_beacon`}>
          <mesh ref={beaconRef} position={[0, labelHeight + 0.55, 0]}>
            <octahedronGeometry args={[0.52, 0]} />
            <meshStandardMaterial
              color="#E5484D"
              emissive="#E5484D"
              emissiveIntensity={2.2}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, (labelHeight + 0.2) * 0.5, 0]}>
            <cylinderGeometry args={[0.04, 0.04, labelHeight + 0.2, 8]} />
            <meshBasicMaterial color="#E5484D" transparent opacity={0.45} />
          </mesh>
        </group>
      )}

      {isHovered && !isSelected && asset && (
        <Html
          position={[0, labelHeight, 0]}
          center
          zIndexRange={[5, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div className="whitespace-nowrap rounded border border-[#243040] bg-[#121820]/95 px-2.5 py-1 text-xs font-medium text-[#EDF2F7] shadow-lg">
            <span
              className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle"
              style={{
                backgroundColor:
                  status === 'CRITICAL'
                    ? '#E5484D'
                    : status === 'WARNING'
                      ? '#E5A00D'
                      : '#2BB673',
              }}
            />
            {asset.name}
          </div>
        </Html>
      )}
    </group>
  );
}
