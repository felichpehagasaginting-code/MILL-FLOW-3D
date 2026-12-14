import { InteractiveAsset } from './InteractiveAsset';

export function Zone3Clarification() {
  return (
    <group name="zone_3_clarification">
      {/* Sand Trap Tank */}
      <InteractiveAsset
        assetId="sand_trap_01"
        position={[9.5, 0, -5]}
        ringRadius={3.4}
        labelHeight={5.2}
      >
        {/* Steel support legs */}
        {([
          [-1.6, -1.2],
          [1.6, -1.2],
          [-1.6, 1.2],
          [1.6, 1.2],
        ] as const).map(([lx, lz]) => (
          <mesh key={`${lx}_${lz}`} position={[lx, 0.9, lz]} castShadow>
            <boxGeometry args={[0.24, 1.8, 0.24]} />
            <meshStandardMaterial color="#334155" roughness={0.65} metalness={0.6} />
          </mesh>
        ))}
        {/* Baffled rectangular settling tank */}
        <mesh position={[0, 2.75, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.8, 2.2, 2.9]} />
          <meshStandardMaterial color="#475569" roughness={0.48} metalness={0.68} />
        </mesh>
        {/* Open top crude oil surface */}
        <mesh position={[0, 3.88, 0]}>
          <boxGeometry args={[3.4, 0.08, 2.5]} />
          <meshStandardMaterial
            color="#B86B14"
            emissive="#7C3F08"
            emissiveIntensity={0.22}
            roughness={0.28}
            metalness={0.2}
          />
        </mesh>
        {/* Conical sand bottom hoppers */}
        {[-0.95, 0.95].map((hx) => (
          <mesh key={hx} position={[hx, 1.25, 0]} rotation={[Math.PI, 0, 0]} castShadow>
            <coneGeometry args={[0.72, 1.1, 4]} />
            <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.65} />
          </mesh>
        ))}
      </InteractiveAsset>

      {/* Continuous Settling Tank (CST) */}
      <InteractiveAsset
        assetId="cst_01"
        position={[15.5, 0, 2]}
        ringRadius={4.2}
        labelHeight={8.5}
      >
        {/* Concrete plinth */}
        <mesh position={[0, 0.35, 0]} receiveShadow>
          <cylinderGeometry args={[3.1, 3.25, 0.7, 32]} />
          <meshStandardMaterial color="#273240" roughness={0.88} />
        </mesh>
        {/* Main insulated cylindrical settling tank */}
        <mesh position={[0, 3.8, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.55, 2.55, 6.2, 32]} />
          <meshStandardMaterial color="#526275" roughness={0.4} metalness={0.75} />
        </mesh>
        {/* Conical top roof */}
        <mesh position={[0, 7.25, 0]} castShadow>
          <coneGeometry args={[2.65, 0.8, 32]} />
          <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.65} />
        </mesh>
        {/* Top perimeter catwalk ring */}
        <mesh position={[0, 6.85, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[2.82, 0.09, 10, 32]} />
          <meshStandardMaterial color="#D9910A" roughness={0.45} metalness={0.45} />
        </mesh>
        {/* Illuminated amber oil level sight-glass strip */}
        <mesh position={[0, 4.1, 2.58]}>
          <boxGeometry args={[0.24, 3.8, 0.08]} />
          <meshStandardMaterial
            color="#E5A00D"
            emissive="#E5A00D"
            emissiveIntensity={0.45}
            roughness={0.2}
          />
        </mesh>
        {/* Agitator drive unit on roof */}
        <mesh position={[0, 7.9, 0]} castShadow>
          <cylinderGeometry args={[0.42, 0.48, 0.7, 16]} />
          <meshStandardMaterial color="#1E293B" roughness={0.5} metalness={0.7} />
        </mesh>
      </InteractiveAsset>

      {/* Vacuum Oil Dryer */}
      <InteractiveAsset
        assetId="vacuum_dryer_01"
        position={[21, 0, -4.5]}
        ringRadius={3.2}
        labelHeight={7.4}
      >
        {/* Oil room steel equipment skid */}
        <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
          <boxGeometry args={[4.4, 0.8, 3.8]} />
          <meshStandardMaterial color="#273240" roughness={0.8} />
        </mesh>
        {/* Brushed stainless vertical vacuum chamber */}
        <mesh position={[0, 3.65, 0]} castShadow>
          <cylinderGeometry args={[1.15, 1.15, 5.1, 28]} />
          <meshStandardMaterial color="#94A3B8" roughness={0.26} metalness={0.88} />
        </mesh>
        {/* Upper hemispherical dome */}
        <mesh position={[0, 6.2, 0]} castShadow>
          <sphereGeometry args={[1.15, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#94A3B8" roughness={0.26} metalness={0.88} />
        </mesh>
        {/* Vacuum pump motor & condenser unit */}
        <mesh position={[1.45, 1.35, 0.9]} castShadow>
          <boxGeometry args={[1.1, 1.1, 1.2]} />
          <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.65} />
        </mesh>
        <mesh position={[1.45, 2.0, 0.9]}>
          <boxGeometry args={[0.9, 0.16, 1.0]} />
          <meshStandardMaterial color="#2BB673" emissive="#2BB673" emissiveIntensity={0.35} />
        </mesh>
      </InteractiveAsset>
    </group>
  );
}
