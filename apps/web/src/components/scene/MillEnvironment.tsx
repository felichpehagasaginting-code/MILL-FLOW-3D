import { useEffect, useMemo } from 'react';
import { Grid } from '@react-three/drei';
import * as THREE from 'three';
import { MILL_ZONES } from '../../domain/millAssets';
import { useMillStore } from '../../store/useMillStore';

export function MillEnvironment() {
  const activeView = useMillStore((state) => state.activeView);

  const zoneEdgeGeometries = useMemo(() => {
    return MILL_ZONES.map((zone) => {
      const box = new THREE.BoxGeometry(zone.boundsSize[0], 0.02, zone.boundsSize[1]);
      const edges = new THREE.EdgesGeometry(box);
      box.dispose();
      return edges;
    });
  }, []);

  useEffect(() => {
    return () => {
      for (const geo of zoneEdgeGeometries) {
        geo.dispose();
      }
    };
  }, [zoneEdgeGeometries]);

  return (
    <group name="mill_environment">
      {/* Main terrain plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]} receiveShadow>
        <planeGeometry args={[240, 200]} />
        <meshStandardMaterial color="#0D1219" roughness={0.95} metalness={0.05} />
      </mesh>

      {/* Subtle architectural engineering grid */}
      <Grid
        position={[0, -0.04, 0]}
        args={[150, 100]}
        cellSize={2}
        cellThickness={0.5}
        cellColor="#182230"
        sectionSize={10}
        sectionThickness={0.9}
        sectionColor="#223044"
        fadeDistance={110}
        fadeStrength={1.5}
      />

      {/* Concrete factory complex apron */}
      <mesh position={[2, 0, 0]} receiveShadow>
        <boxGeometry args={[98, 0.14, 34]} />
        <meshStandardMaterial color="#161E28" roughness={0.9} metalness={0.08} />
      </mesh>

      {/* Internal mill access road along south frontage */}
      <mesh position={[-4, 0.03, 13.8]} receiveShadow>
        <boxGeometry args={[92, 0.06, 4.6]} />
        <meshStandardMaterial color="#1F2834" roughness={0.85} metalness={0.05} />
      </mesh>
      <mesh position={[-4, 0.07, 13.8]}>
        <boxGeometry args={[86, 0.02, 0.14]} />
        <meshBasicMaterial color="#9C6E10" />
      </mesh>

      {/* 4 Zone concrete foundation pads with active-zone border highlight */}
      {MILL_ZONES.map((zone, idx) => {
        const isActive = activeView === zone.id;
        return (
          <group key={zone.id} position={[zone.boundsCenter[0], 0.04, zone.boundsCenter[2]]}>
            <mesh receiveShadow>
              <boxGeometry args={[zone.boundsSize[0], 0.08, zone.boundsSize[1]]} />
              <meshStandardMaterial
                color={isActive ? '#1B2635' : '#18212C'}
                roughness={0.88}
                metalness={0.12}
              />
            </mesh>
            <lineSegments position={[0, 0.05, 0]} geometry={zoneEdgeGeometries[idx]}>
              <lineBasicMaterial color={isActive ? '#E5A00D' : '#263447'} />
            </lineSegments>
          </group>
        );
      })}

      {/* Effluent / IPAL stabilization ponds on south perimeter */}
      <group position={[18, 0.02, 23]}>
        <mesh receiveShadow>
          <boxGeometry args={[26, 0.25, 9]} />
          <meshStandardMaterial color="#1B232E" roughness={0.92} />
        </mesh>
        <mesh position={[-6.2, 0.14, 0]}>
          <boxGeometry args={[11, 0.06, 7.2]} />
          <meshStandardMaterial color="#193338" roughness={0.28} metalness={0.25} />
        </mesh>
        <mesh position={[6.2, 0.14, 0]}>
          <boxGeometry args={[11, 0.06, 7.2]} />
          <meshStandardMaterial color="#183A3E" roughness={0.25} metalness={0.3} />
        </mesh>
      </group>

      {/* Boiler steam header backdrop tower (north-west of Zone 2) */}
      <group position={[-20, 0, -12.5]}>
        <mesh position={[0, 3.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[5.5, 7, 4.5]} />
          <meshStandardMaterial color="#25303F" roughness={0.7} metalness={0.45} />
        </mesh>
        <mesh position={[-1.4, 9.5, -0.8]} castShadow>
          <cylinderGeometry args={[0.48, 0.62, 11, 16]} />
          <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.65} />
        </mesh>
        <mesh position={[1.4, 8.8, -0.8]} castShadow>
          <cylinderGeometry args={[0.42, 0.56, 9.5, 16]} />
          <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.65} />
        </mesh>
        <mesh position={[-1.4, 13.8, -0.8]}>
          <cylinderGeometry args={[0.5, 0.5, 0.8, 16]} />
          <meshStandardMaterial color="#D9910A" roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}
