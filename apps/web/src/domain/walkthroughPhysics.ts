import { MILL_ASSETS } from './millAssets';
import {
  getZoneLabelForPosition,
  resolveHorizontalCollision,
  sampleGroundElevation,
  type SurfaceKind,
} from './millColliders';

export const HUMAN_PHYSICS = {
  EYE_HEIGHT_STAND: 1.72,
  EYE_HEIGHT_CROUCH: 1.12,
  WALK_SPEED: 4.6,
  SPRINT_SPEED: 8.2,
  CROUCH_SPEED: 2.4,
  GRAVITY: 18.0,
  JUMP_VELOCITY: 6.2,
  PLAYER_RADIUS: 0.42,
  GROUND_ACCEL: 14.0,
  GROUND_FRICTION: 11.5,
  AIR_ACCEL: 4.5,
} as const;

export interface HumanLocomotionInput {
  forward: number; // -1..1
  strafe: number; // -1..1
  sprint: boolean;
  crouch: boolean;
  jump: boolean;
  yaw: number;
}

export interface HumanLocomotionState {
  x: number;
  y: number; // feet elevation
  z: number;
  vx: number;
  vy: number;
  vz: number;
  eyeHeight: number;
  isGrounded: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  horizontalSpeed: number;
  bobPhase: number;
  bobOffsetY: number;
  bobOffsetX: number;
  landingDip: number;
  surface: SurfaceKind;
  zoneLabel: string;
}

export interface HumanStepEvents {
  stepTriggered: boolean;
  landed: boolean;
  surface: SurfaceKind;
}

export function createInitialHumanState(): HumanLocomotionState {
  // Spawn on the main factory asphalt access road facing Zone 2 & Tank Farm
  return {
    x: -30.5,
    y: 0.06,
    z: 13.0,
    vx: 0,
    vy: 0,
    vz: 0,
    eyeHeight: HUMAN_PHYSICS.EYE_HEIGHT_STAND,
    isGrounded: true,
    isCrouching: false,
    isSprinting: false,
    horizontalSpeed: 0,
    bobPhase: 0,
    bobOffsetY: 0,
    bobOffsetX: 0,
    landingDip: 0,
    surface: 'concrete',
    zoneLabel: 'Zona 1 · Hulu',
  };
}

/**
 * Integrates one fixed/clamped timestep of realistic human locomotion:
 * inertia, sprint/crouch speeds, gravity + jump, solid collision wall-sliding,
 * climbable spiral stairs, and organic head-bobbing + footstep trigger events.
 */
export function stepHumanLocomotion(
  state: HumanLocomotionState,
  input: HumanLocomotionInput,
  dt: number,
  reducedMotion = false,
): HumanStepEvents {
  const safeDt = Math.min(Math.max(dt, 0.001), 0.08);
  const wasGrounded = state.isGrounded;

  state.isCrouching = input.crouch;
  const moveMag = Math.hypot(input.forward, input.strafe);
  const normForward = moveMag > 1e-4 ? input.forward / Math.max(1, moveMag) : 0;
  const normStrafe = moveMag > 1e-4 ? input.strafe / Math.max(1, moveMag) : 0;

  state.isSprinting = input.sprint && !input.crouch && normForward > 0.25 && state.isGrounded;
  const targetMaxSpeed = input.crouch
    ? HUMAN_PHYSICS.CROUCH_SPEED
    : state.isSprinting
      ? HUMAN_PHYSICS.SPRINT_SPEED
      : HUMAN_PHYSICS.WALK_SPEED;

  // Forward direction in Three.js camera space (yaw=0 looks along -Z)
  const sinYaw = Math.sin(input.yaw);
  const cosYaw = Math.cos(input.yaw);
  const fwdX = -sinYaw;
  const fwdZ = -cosYaw;
  const rightX = cosYaw;
  const rightZ = -sinYaw;

  const wishVx = (fwdX * normForward + rightX * normStrafe) * targetMaxSpeed;
  const wishVz = (fwdZ * normForward + rightZ * normStrafe) * targetMaxSpeed;

  const rate =
    moveMag > 1e-4
      ? state.isGrounded
        ? HUMAN_PHYSICS.GROUND_ACCEL
        : HUMAN_PHYSICS.AIR_ACCEL
      : state.isGrounded
        ? HUMAN_PHYSICS.GROUND_FRICTION
        : 1.2;

  const blend = 1 - Math.exp(-rate * safeDt);
  state.vx += (wishVx - state.vx) * blend;
  state.vz += (wishVz - state.vz) * blend;

  if (Math.hypot(state.vx, state.vz) < 0.03 && moveMag < 1e-4) {
    state.vx = 0;
    state.vz = 0;
  }

  // Jump impulse when grounded
  if (input.jump && state.isGrounded && !input.crouch) {
    state.vy = HUMAN_PHYSICS.JUMP_VELOCITY;
    state.isGrounded = false;
  }

  // Gravity integration
  state.vy -= HUMAN_PHYSICS.GRAVITY * safeDt;

  // Horizontal move + solid collider wall-sliding
  const nextX = state.x + state.vx * safeDt;
  const nextZ = state.z + state.vz * safeDt;
  const resolved = resolveHorizontalCollision(
    nextX,
    nextZ,
    HUMAN_PHYSICS.PLAYER_RADIUS,
    state.y,
  );
  state.x = resolved.x;
  state.z = resolved.z;

  // Vertical integration + walkable ground / spiral stairs snapping
  const ground = sampleGroundElevation(state.x, state.z, state.y);
  state.surface = ground.surface;
  state.y += state.vy * safeDt;

  let landed = false;
  if (state.y <= ground.y) {
    if (!wasGrounded && state.vy < -2.4) {
      landed = true;
      state.landingDip = reducedMotion ? 0 : Math.min(0.16, Math.abs(state.vy) * 0.018);
    }
    state.y = ground.y;
    state.vy = 0;
    state.isGrounded = true;
  } else if (wasGrounded && state.vy <= 0 && state.y - ground.y <= 0.45) {
    // Smoothly follow descending stairs/ramps without floating
    state.y = ground.y;
    state.vy = 0;
    state.isGrounded = true;
  } else {
    state.isGrounded = false;
  }

  // Smooth crouch eye height transition + landing dip recovery
  const targetEye = state.isCrouching
    ? HUMAN_PHYSICS.EYE_HEIGHT_CROUCH
    : HUMAN_PHYSICS.EYE_HEIGHT_STAND;
  state.eyeHeight += (targetEye - state.eyeHeight) * (1 - Math.exp(-12 * safeDt));
  state.landingDip *= Math.exp(-10 * safeDt);

  // Organic head-bobbing & footstep event timing
  state.horizontalSpeed = Math.hypot(state.vx, state.vz);
  let stepTriggered = false;

  if (state.isGrounded && state.horizontalSpeed > 0.35) {
    const prevCycle = Math.floor(state.bobPhase / Math.PI);
    const freq = state.isSprinting ? 11.4 : state.isCrouching ? 5.8 : 8.2;
    state.bobPhase += freq * safeDt;
    const nextCycle = Math.floor(state.bobPhase / Math.PI);
    if (nextCycle > prevCycle) {
      stepTriggered = true;
    }

    if (!reducedMotion) {
      const ampY = state.isSprinting ? 0.072 : state.isCrouching ? 0.025 : 0.045;
      const ampX = state.isSprinting ? 0.042 : 0.022;
      state.bobOffsetY = Math.sin(state.bobPhase * 2) * ampY;
      state.bobOffsetX = Math.cos(state.bobPhase) * ampX;
    } else {
      state.bobOffsetY = 0;
      state.bobOffsetX = 0;
    }
  } else {
    // Subtle idle breathing sway when standing still
    state.bobPhase += 1.4 * safeDt;
    state.bobOffsetY = reducedMotion ? 0 : Math.sin(state.bobPhase) * 0.008;
    state.bobOffsetX *= Math.exp(-8 * safeDt);
  }

  state.zoneLabel = getZoneLabelForPosition(state.x);
  return { stepTriggered, landed, surface: state.surface };
}

/**
 * Finds the closest inspectable mill asset within `maxDist` meters roughly in front of the operator.
 */
export function findNearestInspectableAsset(
  x: number,
  z: number,
  yaw: number,
  maxDist = 8.5,
): string | null {
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);

  let bestId: string | null = null;
  let bestScore = Infinity;

  for (const asset of MILL_ASSETS) {
    const dx = asset.position[0] - x;
    const dz = asset.position[2] - z;
    const dist = Math.hypot(dx, dz);
    if (dist > maxDist || dist < 0.01) {
      continue;
    }
    const dot = (dx / dist) * fwdX + (dz / dist) * fwdZ;
    // Must be within generous forward cone (~105 deg)
    if (dot < 0.25) {
      continue;
    }
    const score = dist * (1.35 - dot * 0.45);
    if (score < bestScore) {
      bestScore = score;
      bestId = asset.asset_id;
    }
  }

  return bestId;
}
