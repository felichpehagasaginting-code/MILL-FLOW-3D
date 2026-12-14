export type SurfaceKind = 'concrete' | 'grass' | 'steel';

export interface BoxCollider {
  id: string;
  cx: number;
  cz: number;
  halfX: number;
  halfZ: number;
  maxY: number;
}

export interface CylinderCollider {
  id: string;
  cx: number;
  cz: number;
  radius: number;
  maxY: number;
}

export interface SpiralStairZone {
  id: string;
  cx: number;
  cz: number;
  tankRadius: number;
  stairRadius: number;
  height: number;
  startAngle: number;
  arcSpan: number;
}

export const COMPOUND_BOUNDS = {
  minX: -54.5,
  maxX: 53.5,
  minZ: -23.5,
  maxZ: 23.5,
} as const;

export const TANK_SPIRAL_STAIRS: readonly SpiralStairZone[] = [
  {
    id: 'cpo_tank_01',
    cx: 31.5,
    cz: -7.5,
    tankRadius: 3.45,
    stairRadius: 4.1,
    height: 9.2,
    startAngle: 0.4,
    arcSpan: Math.PI * 1.15,
  },
  {
    id: 'cpo_tank_02',
    cx: 39.5,
    cz: -0.5,
    tankRadius: 3.75,
    stairRadius: 4.4,
    height: 10.0,
    startAngle: 2.2,
    arcSpan: Math.PI * 1.15,
  },
  {
    id: 'cpo_tank_03',
    cx: 31.5,
    cz: 7.5,
    tankRadius: 3.45,
    stairRadius: 4.1,
    height: 9.2,
    startAngle: -0.8,
    arcSpan: Math.PI * 1.15,
  },
] as const;

export const CYLINDER_COLLIDERS: readonly CylinderCollider[] = [
  { id: 'cpo_tank_01', cx: 31.5, cz: -7.5, radius: 3.42, maxY: 9.0 },
  { id: 'cpo_tank_02', cx: 39.5, cz: -0.5, radius: 3.72, maxY: 9.8 },
  { id: 'cpo_tank_03', cx: 31.5, cz: 7.5, radius: 3.42, maxY: 9.0 },
  { id: 'cst_01', cx: 15.5, cz: 2.0, radius: 2.35, maxY: 7.2 },
  { id: 'vacuum_dryer_01', cx: 21.0, cz: -4.5, radius: 1.35, maxY: 6.2 },
] as const;

export const BOX_COLLIDERS: readonly BoxCollider[] = [
  // Zone 1: Weighbridge control booth & Loading Ramp hopper
  { id: 'weighbridge_booth', cx: -39.0, cz: 11.4, halfX: 1.7, halfZ: 1.15, maxY: 3.2 },
  { id: 'loading_ramp_01', cx: -27.5, cz: -2.0, halfX: 4.1, halfZ: 3.6, maxY: 5.5 },
  // Zone 2: Boiler house, Sterilizers, Thresher, Digester/Press
  { id: 'boiler_house', cx: -19.5, cz: -10.5, halfX: 3.4, halfZ: 2.7, maxY: 9.0 },
  { id: 'sterilizer_01', cx: -14.0, cz: -5.5, halfX: 4.3, halfZ: 1.65, maxY: 4.2 },
  { id: 'sterilizer_02', cx: -14.0, cz: 5.5, halfX: 4.3, halfZ: 1.65, maxY: 4.2 },
  { id: 'thresher_01', cx: -3.5, cz: -4.5, halfX: 2.7, halfZ: 1.75, maxY: 5.2 },
  { id: 'digester_01', cx: -2.5, cz: 5.0, halfX: 2.1, halfZ: 2.1, maxY: 6.5 },
  // Zone 3: Sand Trap Tank
  { id: 'sand_trap_01', cx: 9.5, cz: -5.0, halfX: 2.1, halfZ: 1.55, maxY: 4.0 },
  // IPAL Effluent Ponds (prevent walking into wastewater ponds)
  { id: 'ipal_pond_1', cx: 14.0, cz: 19.5, halfX: 6.2, halfZ: 4.2, maxY: 2.0 },
  { id: 'ipal_pond_2', cx: 28.5, cz: 19.5, halfX: 6.2, halfZ: 4.2, maxY: 2.0 },
  // Security Gatehouse
  { id: 'security_gatehouse', cx: -51.5, cz: 16.5, halfX: 2.1, halfZ: 1.8, maxY: 3.5 },
] as const;

function normalizePositiveAngle(angle: number): number {
  const twoPi = Math.PI * 2;
  return ((angle % twoPi) + twoPi) % twoPi;
}

/**
 * Samples walkable floor elevation & surface material beneath the operator's feet.
 * Supports smooth climbing on the 3 CPO Tank spiral staircases and standing on tank roofs.
 */
export function sampleGroundElevation(
  x: number,
  z: number,
  currentFootY: number,
): { y: number; surface: SurfaceKind } {
  let groundY = 0.06;
  let surface: SurfaceKind =
    x >= -46 && x <= 47 && z >= -15 && z <= 15.5 ? 'concrete' : 'grass';

  // Weighbridge deck slight ramp
  if (Math.abs(x - -39) <= 4.4 && Math.abs(z - 8) <= 2.1) {
    groundY = Math.max(groundY, 0.24);
    surface = 'steel';
  }

  // CPO Tank Farm spiral staircases & rooftop catwalks
  for (const stair of TANK_SPIRAL_STAIRS) {
    const dx = x - stair.cx;
    const dz = z - stair.cz;
    const dist = Math.hypot(dx, dz);

    // Standing on top of tank roof once climbed
    if (dist <= stair.tankRadius + 0.35 && currentFootY >= stair.height - 1.15) {
      if (stair.height > groundY) {
        groundY = stair.height;
        surface = 'steel';
      }
      continue;
    }

    // Walking along spiral staircase band
    if (dist >= stair.tankRadius - 0.15 && dist <= stair.stairRadius + 0.85) {
      const rawAngle = Math.atan2(dz, dx);
      const delta = normalizePositiveAngle(rawAngle - stair.startAngle);
      if (delta <= stair.arcSpan + 0.22) {
        const clampedFrac = Math.min(1, Math.max(0, delta / stair.arcSpan));
        const stepY = 0.35 + clampedFrac * (stair.height - 0.35);
        // Only snap up/down if within natural human step reach
        if (stepY <= currentFootY + 1.15 && stepY >= currentFootY - 1.65) {
          if (stepY > groundY) {
            groundY = stepY;
            surface = 'steel';
          }
        }
      }
    }
  }

  return { y: groundY, surface };
}

/**
 * Resolves horizontal player circle against all solid machinery AABBs, tank cylinders,
 * and compound perimeter fences using 2-pass smooth wall-sliding.
 */
export function resolveHorizontalCollision(
  x: number,
  z: number,
  playerRadius: number,
  footY: number,
): { x: number; z: number; collided: boolean } {
  let px = x;
  let pz = z;
  let collided = false;

  for (let pass = 0; pass < 2; pass += 1) {
    // 1. Cylinder colliders (CPO Tanks, CST, Vacuum Dryer)
    for (const cyl of CYLINDER_COLLIDERS) {
      if (footY >= cyl.maxY - 0.25) {
        continue;
      }
      const dx = px - cyl.cx;
      const dz = pz - cyl.cz;
      const minDist = cyl.radius + playerRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          const push = minDist - dist;
          px += (dx / dist) * push;
          pz += (dz / dist) * push;
        } else {
          px += minDist;
        }
        collided = true;
      }
    }

    // 2. AABB box colliders (Sterilizers, Ramp, Boiler, IPAL Ponds, etc.)
    for (const box of BOX_COLLIDERS) {
      if (footY >= box.maxY - 0.25) {
        continue;
      }
      const closestX = Math.max(box.cx - box.halfX, Math.min(px, box.cx + box.halfX));
      const closestZ = Math.max(box.cz - box.halfZ, Math.min(pz, box.cz + box.halfZ));
      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < playerRadius * playerRadius) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const push = playerRadius - dist;
          px += (dx / dist) * push;
          pz += (dz / dist) * push;
        } else {
          // Inside box center fallback: push out along shortest axis
          const overlapX = box.halfX + playerRadius - Math.abs(px - box.cx);
          const overlapZ = box.halfZ + playerRadius - Math.abs(pz - box.cz);
          if (overlapX < overlapZ) {
            px += px >= box.cx ? overlapX : -overlapX;
          } else {
            pz += pz >= box.cz ? overlapZ : -overlapZ;
          }
        }
        collided = true;
      }
    }

    // 3. Compound perimeter fence bounds
    if (px < COMPOUND_BOUNDS.minX) {
      px = COMPOUND_BOUNDS.minX;
      collided = true;
    } else if (px > COMPOUND_BOUNDS.maxX) {
      px = COMPOUND_BOUNDS.maxX;
      collided = true;
    }
    if (pz < COMPOUND_BOUNDS.minZ) {
      pz = COMPOUND_BOUNDS.minZ;
      collided = true;
    } else if (pz > COMPOUND_BOUNDS.maxZ) {
      pz = COMPOUND_BOUNDS.maxZ;
      collided = true;
    }
  }

  return { x: px, z: pz, collided };
}

export function getZoneLabelForPosition(x: number): string {
  if (x < -21) return 'Zona 1 · Hulu';
  if (x < 4) return 'Zona 2 · Proses';
  if (x < 25) return 'Zona 3 · Pemurnian';
  return 'Zona 4 · Hilir';
}
