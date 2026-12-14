import { InteractiveAsset } from './InteractiveAsset';

export function Zone1Upstream() {
  return (
    <group name="zone_1_upstream">
      {/* Weighbridge #1 + FFB Truck on deck */}
      <InteractiveAsset
        assetId="weighbridge_01"
        position={[-39, 0, 8]}
        ringRadius={4.6}
        labelHeight={4.6}
      >
        {/* Steel weigh platform */}
        <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
          <boxGeometry args={[8.4, 0.32, 3.4]} />
          <meshStandardMaterial color="#334155" roughness={0.65} metalness={0.55} />
        </mesh>
        {/* Approach ramps */}
        <mesh position={[-4.8, 0.14, 0]} rotation={[0, 0, 0.14]} receiveShadow>
          <boxGeometry args={[1.6, 0.18, 3.4]} />
          <meshStandardMaterial color="#273240" roughness={0.85} />
        </mesh>
        <mesh position={[4.8, 0.14, 0]} rotation={[0, 0, -0.14]} receiveShadow>
          <boxGeometry args={[1.6, 0.18, 3.4]} />
          <meshStandardMaterial color="#273240" roughness={0.85} />
        </mesh>
        {/* Amber safety curbs */}
        <mesh position={[0, 0.42, 1.62]}>
          <boxGeometry args={[8.2, 0.14, 0.16]} />
          <meshStandardMaterial color="#D9910A" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.42, -1.62]}>
          <boxGeometry args={[8.2, 0.14, 0.16]} />
          <meshStandardMaterial color="#D9910A" roughness={0.5} />
        </mesh>

        {/* Operator weighbridge cabin */}
        <group position={[0.4, 0.1, -3.5]}>
          <mesh position={[0, 1.35, 0]} castShadow receiveShadow>
            <boxGeometry args={[3.2, 2.5, 2.2]} />
            <meshStandardMaterial color="#25303F" roughness={0.7} metalness={0.35} />
          </mesh>
          <mesh position={[0, 2.68, 0]} castShadow>
            <boxGeometry args={[3.5, 0.18, 2.5]} />
            <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.5} />
          </mesh>
          {/* Illuminated operator window */}
          <mesh position={[0, 1.6, 1.12]}>
            <planeGeometry args={[2.1, 0.85]} />
            <meshStandardMaterial
              color="#7CC4FA"
              emissive="#3B82F6"
              emissiveIntensity={0.45}
              roughness={0.2}
            />
          </mesh>
        </group>

        {/* FFB Haul Truck parked on weighbridge */}
        <group position={[-0.2, 0.38, 0]}>
          {/* Truck chassis */}
          <mesh position={[0, 0.55, 0]} castShadow>
            <boxGeometry args={[6.2, 0.35, 2.1]} />
            <meshStandardMaterial color="#1E293B" roughness={0.7} metalness={0.6} />
          </mesh>
          {/* Cab */}
          <mesh position={[2.25, 1.45, 0]} castShadow>
            <boxGeometry args={[1.65, 1.55, 2.0]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.45} metalness={0.35} />
          </mesh>
          {/* Cab windshield */}
          <mesh position={[3.09, 1.65, 0]}>
            <boxGeometry args={[0.04, 0.65, 1.72]} />
            <meshStandardMaterial color="#0F172A" roughness={0.2} metalness={0.8} />
          </mesh>
          {/* Dump cargo bed */}
          <mesh position={[-1.0, 1.4, 0]} castShadow>
            <boxGeometry args={[4.2, 1.35, 2.15]} />
            <meshStandardMaterial color="#475569" roughness={0.6} metalness={0.5} />
          </mesh>
          {/* Fresh Fruit Bunches (TBS) cargo mound */}
          <mesh position={[-1.0, 2.18, 0]} castShadow>
            <boxGeometry args={[3.9, 0.5, 1.9]} />
            <meshStandardMaterial color="#7C3A16" roughness={0.92} />
          </mesh>
          {/* Wheels */}
          {[-2.2, -1.1, 2.1].map((wx) => (
            <group key={wx}>
              <mesh position={[wx, 0.38, 1.05]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.38, 0.38, 0.28, 16]} />
                <meshStandardMaterial color="#0F141A" roughness={0.9} />
              </mesh>
              <mesh position={[wx, 0.38, -1.05]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.38, 0.38, 0.28, 16]} />
                <meshStandardMaterial color="#0F141A" roughness={0.9} />
              </mesh>
            </group>
          ))}
        </group>
      </InteractiveAsset>

      {/* Loading Ramp Station (12-bay inclined hopper + scraper conveyor to Zone 2) */}
      <InteractiveAsset
        assetId="loading_ramp_01"
        position={[-27.5, 0, -2]}
        ringRadius={6.2}
        labelHeight={6.6}
      >
        {/* Heavy concrete foundation piers */}
        {[-3.4, 0, 3.4].map((pz) => (
          <mesh key={pz} position={[0, 1.35, pz]} castShadow receiveShadow>
            <boxGeometry args={[6.4, 2.7, 0.7]} />
            <meshStandardMaterial color="#273240" roughness={0.88} />
          </mesh>
        ))}

        {/* Inclined loading ramp deck */}
        <mesh position={[-0.3, 3.05, 0]} rotation={[0, 0, -0.34]} castShadow receiveShadow>
          <boxGeometry args={[7.4, 0.42, 8.6]} />
          <meshStandardMaterial color="#3B495C" roughness={0.62} metalness={0.5} />
        </mesh>

        {/* Hopper bay dividers & FFB piles */}
        {[-3.0, -1.0, 1.0, 3.0].map((bz) => (
          <group key={bz}>
            <mesh position={[-0.2, 3.65, bz]} rotation={[0, 0, -0.34]} castShadow>
              <boxGeometry args={[6.6, 0.9, 0.18]} />
              <meshStandardMaterial color="#475569" roughness={0.55} metalness={0.55} />
            </mesh>
            {/* TBS fruit pile inside bay */}
            <mesh position={[-0.5, 3.55, bz - 0.95]} rotation={[0, 0, -0.34]} castShadow>
              <boxGeometry args={[4.4, 0.55, 1.35]} />
              <meshStandardMaterial color="#8A4218" roughness={0.9} />
            </mesh>
          </group>
        ))}

        {/* Discharge canopy roof */}
        <mesh position={[-1.4, 5.65, 0]} rotation={[0, 0, -0.1]} castShadow>
          <boxGeometry args={[5.8, 0.18, 9.2]} />
          <meshStandardMaterial color="#2A3646" roughness={0.5} metalness={0.6} />
        </mesh>
        {/* Support columns for canopy */}
        {[-4.2, 4.2].map((cz) => (
          <group key={cz}>
            <mesh position={[-3.9, 2.9, cz]} castShadow>
              <boxGeometry args={[0.25, 5.8, 0.25]} />
              <meshStandardMaterial color="#64748B" roughness={0.5} metalness={0.7} />
            </mesh>
            <mesh position={[1.1, 2.7, cz]} castShadow>
              <boxGeometry args={[0.25, 5.4, 0.25]} />
              <meshStandardMaterial color="#64748B" roughness={0.5} metalness={0.7} />
            </mesh>
          </group>
        ))}

        {/* Enclosed scraper conveyor bridge toward Zone 2 Sterilizer feed */}
        <group position={[6.5, 2.3, 0]}>
          <mesh rotation={[0, 0, 0.14]} castShadow>
            <boxGeometry args={[7.8, 0.85, 1.4]} />
            <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.6} />
          </mesh>
          {/* Conveyor safety amber trim */}
          <mesh position={[0, 0.45, 0.72]} rotation={[0, 0, 0.14]}>
            <boxGeometry args={[7.6, 0.12, 0.06]} />
            <meshStandardMaterial color="#D9910A" roughness={0.45} />
          </mesh>
        </group>
      </InteractiveAsset>
    </group>
  );
}
