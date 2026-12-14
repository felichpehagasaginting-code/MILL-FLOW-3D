import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createCpoLiquidMaterial,
  createXrayShellMaterial,
} from '../../shaders/xrayTankShader';
import { useMillStore } from '../../store/useMillStore';
import { getMillTextures } from '../../utils/proceduralTextures';
import { InteractiveAsset } from './InteractiveAsset';

interface CpoTankProps {
  assetId: 'cpo_tank_01' | 'cpo_tank_02' | 'cpo_tank_03';
  position: [number, number, number];
  radius: number;
  height: number;
  reducedMotion: boolean;
}

const COLOR_EDGE_NORMAL = new THREE.Color('#7CC4FA');
const COLOR_EDGE_SELECTED = new THREE.Color('#E5A00D');
const COLOR_EDGE_CRITICAL = new THREE.Color('#E5484D');

function CpoStorageTank({
  assetId,
  position,
  radius,
  height,
  reducedMotion,
}: CpoTankProps) {
  const isXray = useMillStore((state) => Boolean(state.xrayTankIds[assetId]));
  const telemetry = useMillStore((state) => state.tick.assets[assetId]);
  const textures = getMillTextures();

  const usableHeight = height - 0.55;
  const plinthHeight = 0.5;
  const shellCenterY = plinthHeight + height * 0.5;

  const xrayMaterial = useMemo(() => createXrayShellMaterial(height), [height]);
  const liquidMaterial = useMemo(
    () => createCpoLiquidMaterial(usableHeight * 0.7),
    [usableHeight],
  );
  const liquidGeometry = useMemo(
    // Extra height & radial segments so vertex meniscus ripples stay smooth
    () => new THREE.CylinderGeometry(radius - 0.14, radius - 0.14, 1, 40, 12),
    [radius],
  );

  const xrayMaterialRef = useRef<THREE.ShaderMaterial | null>(null);
  const liquidMaterialRef = useRef<THREE.ShaderMaterial | null>(null);
  const liquidMeshRef = useRef<THREE.Mesh | null>(null);
  const coilMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const smoothedLevelRef = useRef(telemetry?.level_pct ?? 0.68);
  const smoothedTempRef = useRef(telemetry?.temp_c ?? 51.0);

  useEffect(() => {
    xrayMaterialRef.current = xrayMaterial;
    liquidMaterialRef.current = liquidMaterial;
    return () => {
      xrayMaterialRef.current = null;
      liquidMaterialRef.current = null;
      xrayMaterial.dispose();
      liquidMaterial.dispose();
      liquidGeometry.dispose();
    };
  }, [xrayMaterial, liquidMaterial, liquidGeometry]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const state = useMillStore.getState();
    const assetData = state.tick.assets[assetId];
    const targetLevel = Math.min(0.98, Math.max(0.03, assetData?.level_pct ?? 0.68));
    const targetTemp = assetData?.temp_c ?? 51.0;

    const lerpRate = reducedMotion ? 1 : 1 - Math.exp(-6.0 * dt);
    smoothedLevelRef.current += (targetLevel - smoothedLevelRef.current) * lerpRate;
    smoothedTempRef.current += (targetTemp - smoothedTempRef.current) * lerpRate;

    const currentHeight = Math.max(0.18, smoothedLevelRef.current * usableHeight);

    if (liquidMeshRef.current) {
      liquidMeshRef.current.scale.set(1, currentHeight, 1);
      liquidMeshRef.current.position.y = plinthHeight + 0.14 + currentHeight * 0.5;
    }

    const xrayMat = xrayMaterialRef.current;
    if (xrayMat) {
      const uXrayTime = xrayMat.uniforms.uTime;
      const uXraySelected = xrayMat.uniforms.uSelected;
      const uXrayEdge = xrayMat.uniforms.uEdgeColor;
      if (uXrayTime && uXraySelected && uXrayEdge) {
        if (!state.isPaused) {
          uXrayTime.value += dt;
        }
        uXraySelected.value = state.selectedAssetId === assetId ? 1.0 : 0.0;
        const targetColor =
          assetData?.status === 'CRITICAL'
            ? COLOR_EDGE_CRITICAL
            : state.selectedAssetId === assetId
              ? COLOR_EDGE_SELECTED
              : COLOR_EDGE_NORMAL;
        (uXrayEdge.value as THREE.Color).lerp(targetColor, lerpRate);
      }
    }

    const liqMat = liquidMaterialRef.current;
    if (liqMat) {
      const uLiqTime = liqMat.uniforms.uTime;
      const uLiqHeight = liqMat.uniforms.uLiquidHeight;
      const uLiqTemp = liqMat.uniforms.uTempC;
      const uLiqReduced = liqMat.uniforms.uReducedMotion;
      if (uLiqTime && uLiqHeight && uLiqTemp && uLiqReduced) {
        if (!state.isPaused) {
          uLiqTime.value += dt;
        }
        uLiqHeight.value = 1.0;
        uLiqTemp.value = smoothedTempRef.current;
        uLiqReduced.value = reducedMotion ? 1.0 : 0.0;
      }
    }

    if (coilMatRef.current) {
      const heatNorm = Math.min(1, Math.max(0, (smoothedTempRef.current - 44) / 24));
      coilMatRef.current.emissiveIntensity = 0.35 + heatNorm * 1.45;
      coilMatRef.current.emissive.setRGB(
        0.92,
        0.58 - heatNorm * 0.38,
        0.08 + heatNorm * 0.04,
      );
    }
  });

  const levelPct = telemetry?.level_pct ?? 0.68;
  const status = telemetry?.status ?? 'OPTIMAL';

  return (
    <InteractiveAsset
      assetId={assetId}
      position={position}
      ringRadius={radius + 1.1}
      labelHeight={height + 2.4}
    >
      {/* Concrete ring plinth */}
      <mesh position={[0, plinthHeight * 0.5, 0]} receiveShadow>
        <cylinderGeometry args={[radius + 0.32, radius + 0.45, plinthHeight, 36]} />
        <meshStandardMaterial
          map={textures.concreteMap}
          bumpMap={textures.concreteBump}
          bumpScale={0.04}
          roughness={0.9}
        />
      </mesh>

      {/* Outer tank wall: swaps cleanly between welded industrial steel and Fresnel X-Ray Shader */}
      {isXray ? (
        <mesh
          position={[0, shellCenterY, 0]}
          material={xrayMaterial}
          renderOrder={3}
        >
          <cylinderGeometry args={[radius, radius, height, 44, 1, true]} />
        </mesh>
      ) : (
        <mesh position={[0, shellCenterY, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[radius, radius, height, 40]} />
          <meshStandardMaterial
            map={textures.steelPlateMap}
            normalMap={textures.steelPlateNormal}
            normalScale={new THREE.Vector2(0.85, 0.85)}
            roughnessMap={textures.steelRoughness}
            metalnessMap={textures.steelMetalness}
            color={status === 'CRITICAL' ? '#8C4E52' : '#94A6B8'}
            roughness={0.55}
            metalness={0.78}
          />
        </mesh>
      )}

      {/* Structural steel horizontal weld stiffener rings */}
      {[0.25, 0.5, 0.75, 0.98].map((frac) => (
        <mesh
          key={frac}
          position={[0, plinthHeight + height * frac, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <torusGeometry args={[radius + 0.03, 0.045, 8, 40]} />
          <meshStandardMaterial
            color={isXray ? '#7CC4FA' : '#334155'}
            transparent={isXray}
            opacity={isXray ? 0.55 : 1}
            roughness={0.45}
            metalness={0.7}
          />
        </mesh>
      ))}

      {/* Conical tank roof (semi-translucent during X-Ray for top-down visibility) */}
      <mesh position={[0, plinthHeight + height + 0.58, 0]} castShadow={!isXray}>
        <coneGeometry args={[radius + 0.14, 1.18, 40]} />
        <meshStandardMaterial
          color={isXray ? '#24384E' : '#3B4A5D'}
          transparent={isXray}
          opacity={isXray ? 0.28 : 1}
          depthWrite={!isXray}
          roughness={0.48}
          metalness={0.68}
        />
      </mesh>

      {/* Roof breather vent & perimeter safety handrail */}
      <mesh position={[0, plinthHeight + height + 1.32, 0]}>
        <cylinderGeometry args={[0.24, 0.28, 0.45, 16]} />
        <meshStandardMaterial color="#94A3B8" roughness={0.35} metalness={0.8} />
      </mesh>
      <mesh
        position={[0, plinthHeight + height + 0.42, 0]}
        rotation={[Math.PI / 2, 0, 0]}
      >
        <torusGeometry args={[radius - 0.12, 0.05, 8, 36]} />
        <meshStandardMaterial color="#D9910A" roughness={0.45} metalness={0.4} />
      </mesh>

      {/* Vertical access ladder on east flank */}
      <group position={[radius + 0.16, shellCenterY, 0]}>
        <mesh position={[0, 0, -0.22]}>
          <boxGeometry args={[0.06, height, 0.06]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.7} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.22]}>
          <boxGeometry args={[0.06, height, 0.06]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.7} roughness={0.4} />
        </mesh>
      </group>

      {/* Exterior quick-read level gauge strip when solid */}
      {!isXray && (
        <group position={[0, plinthHeight, radius + 0.07]}>
          <mesh position={[0, height * 0.5, 0]}>
            <boxGeometry args={[0.26, height * 0.86, 0.06]} />
            <meshStandardMaterial color="#121820" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.65 + (levelPct * (height * 0.82)) * 0.5, 0.04]}>
            <boxGeometry args={[0.14, Math.max(0.2, levelPct * (height * 0.82)), 0.04]} />
            <meshStandardMaterial
              color={status === 'CRITICAL' ? '#E5484D' : '#E5A00D'}
              emissive={status === 'CRITICAL' ? '#E5484D' : '#E5A00D'}
              emissiveIntensity={0.65}
            />
          </mesh>
        </group>
      )}

      {/* Volumetric internal CPO liquid + glowing heating coils (rendered in X-Ray mode) */}
      {isXray && (
        <group name={`${assetId}_xray_internals`}>
          {/* Internal concentric heating coil rings near tank base */}
          {[radius * 0.35, radius * 0.58, radius * 0.78].map((coilRadius) => (
            <mesh
              key={coilRadius}
              position={[0, plinthHeight + 0.52, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              renderOrder={1}
            >
              <torusGeometry args={[coilRadius, 0.11, 12, 36]} />
              <meshStandardMaterial
                ref={coilRadius === radius * 0.58 ? coilMatRef : undefined}
                color="#E5A00D"
                emissive="#E58A0D"
                emissiveIntensity={0.8}
                roughness={0.3}
                metalness={0.6}
              />
            </mesh>
          ))}

          {/* Volumetric CPO fluid column with surface ripple + temperature shader */}
          <mesh
            ref={liquidMeshRef}
            geometry={liquidGeometry}
            material={liquidMaterial}
            position={[0, plinthHeight + 0.14 + usableHeight * levelPct * 0.5, 0]}
            scale={[1, Math.max(0.18, usableHeight * levelPct), 1]}
            renderOrder={2}
          />
        </group>
      )}
    </InteractiveAsset>
  );
}

export function Zone4TankFarm({ reducedMotion }: { reducedMotion: boolean }) {
  const textures = getMillTextures();
  return (
    <group name="zone_4_tank_farm">
      {/* Concrete containment bundwall surrounding the CPO tank farm */}
      <group position={[35.5, 0.65, 0]}>
        <mesh position={[0, 0, -13.2]} castShadow receiveShadow>
          <boxGeometry args={[18.8, 1.3, 0.55]} />
          <meshStandardMaterial
            map={textures.concreteMap}
            bumpMap={textures.concreteBump}
            bumpScale={0.05}
            roughness={0.9}
          />
        </mesh>
        <mesh position={[0, 0, 13.2]} castShadow receiveShadow>
          <boxGeometry args={[18.8, 1.3, 0.55]} />
          <meshStandardMaterial
            map={textures.concreteMap}
            bumpMap={textures.concreteBump}
            bumpScale={0.05}
            roughness={0.9}
          />
        </mesh>
        <mesh position={[-9.2, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.55, 1.3, 26.9]} />
          <meshStandardMaterial
            map={textures.concreteMap}
            bumpMap={textures.concreteBump}
            bumpScale={0.05}
            roughness={0.9}
          />
        </mesh>
        <mesh position={[9.2, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.55, 1.3, 26.9]} />
          <meshStandardMaterial
            map={textures.concreteMap}
            bumpMap={textures.concreteBump}
            bumpScale={0.05}
            roughness={0.9}
          />
        </mesh>
      </group>

      {/* Three 2,000-ton CPO Storage Tanks */}
      <CpoStorageTank
        assetId="cpo_tank_01"
        position={[31.5, 0, -7.5]}
        radius={3.5}
        height={9.2}
        reducedMotion={reducedMotion}
      />
      <CpoStorageTank
        assetId="cpo_tank_02"
        position={[39.5, 0, -0.5]}
        radius={3.8}
        height={10.0}
        reducedMotion={reducedMotion}
      />
      <CpoStorageTank
        assetId="cpo_tank_03"
        position={[31.5, 0, 7.5]}
        radius={3.5}
        height={9.2}
        reducedMotion={reducedMotion}
      />

      {/* CPO Export Tanker Truck & Overhead Loading Arm at East Dispatch Bay */}
      <CpoExportTanker reducedMotion={reducedMotion} />
    </group>
  );
}

function CpoExportTanker({ reducedMotion }: { reducedMotion: boolean }) {
  const shadows = useMillStore((state) => state.graphics.shadows);
  const lightingMode = useMillStore((state) => state.lightingMode);
  const isNight = lightingMode === 'night';
  const beaconMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const tireInstRef = useRef<THREE.InstancedMesh | null>(null);

  const tireGeo = useMemo(() => new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12), []);
  const tireMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#151A21', roughness: 0.92 }), []);

  useEffect(() => {
    return () => {
      tireGeo.dispose();
      tireMat.dispose();
    };
  }, [tireGeo, tireMat]);

  useEffect(() => {
    const inst = tireInstRef.current;
    if (!inst) {
      return;
    }
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const wx of [-2.4, -1.2, 2.2]) {
      for (const wz of [-1.02, 1.02]) {
        dummy.position.set(wx, 0.42, wz);
        dummy.rotation.set(Math.PI / 2, 0, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        idx += 1;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame(({ clock }) => {
    if (!beaconMatRef.current) {
      return;
    }
    const pulse = reducedMotion ? 0.7 : 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 5.2);
    beaconMatRef.current.emissiveIntensity = 0.5 + pulse * 2.1;
  });

  return (
    <group name="cpo_export_tanker" position={[45.2, 0.1, 11.4]}>
      <mesh position={[0, 0.62, 0]} castShadow={shadows}>
        <boxGeometry args={[6.8, 0.28, 2.0]} />
        <meshStandardMaterial color="#1E293B" roughness={0.65} metalness={0.6} />
      </mesh>
      <mesh position={[-2.5, 1.6, 0]} castShadow={shadows}>
        <boxGeometry args={[1.7, 1.6, 2.05]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.4} metalness={0.35} />
      </mesh>
      <mesh position={[-3.36, 1.75, 0]}>
        <boxGeometry args={[0.04, 0.62, 1.72]} />
        <meshStandardMaterial color="#0F172A" roughness={0.2} metalness={0.85} />
      </mesh>
      <mesh position={[0.95, 1.85, 0]} rotation={[0, 0, Math.PI / 2]} castShadow={shadows}>
        <cylinderGeometry args={[1.05, 1.05, 4.7, 24]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.22} metalness={0.86} />
      </mesh>
      <mesh position={[0.95, 1.85, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[1.07, 1.07, 0.34, 24]} />
        <meshStandardMaterial color="#E5A00D" roughness={0.4} metalness={0.4} />
      </mesh>
      <group position={[0.95, 0, -1.75]}>
        <mesh position={[0, 2.35, 0]}>
          <cylinderGeometry args={[0.14, 0.16, 4.7, 10]} />
          <meshStandardMaterial color="#475569" roughness={0.48} metalness={0.7} />
        </mesh>
        <mesh position={[0, 4.55, 0.88]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.1, 0.1, 1.85, 10]} />
          <meshStandardMaterial color="#E5A00D" roughness={0.42} metalness={0.62} />
        </mesh>
        <mesh position={[0, 3.72, 1.75]}>
          <cylinderGeometry args={[0.09, 0.09, 1.65, 10]} />
          <meshStandardMaterial color="#94A3B8" roughness={0.35} metalness={0.78} />
        </mesh>
        <mesh position={[0, 4.82, 0]}>
          <sphereGeometry args={[0.18, 10, 10]} />
          <meshStandardMaterial
            ref={beaconMatRef}
            color="#E5A00D"
            emissive="#E5A00D"
            emissiveIntensity={1.6}
          />
        </mesh>
      </group>
      {[-0.72, 0.72].map((hz) => (
        <mesh key={hz} position={[-3.38, 1.12, hz]}>
          <boxGeometry args={[0.08, 0.16, 0.24]} />
          <meshStandardMaterial
            color={isNight ? '#FFF8DB' : '#CBD5E1'}
            emissive={isNight ? '#FFE6A0' : '#000000'}
            emissiveIntensity={isNight ? 2.4 : 0}
          />
        </mesh>
      ))}
      <instancedMesh ref={tireInstRef} args={[tireGeo, tireMat, 6]} />
    </group>
  );
}
