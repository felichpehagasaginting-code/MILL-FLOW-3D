import { describe, expect, it } from 'vitest';
import {
  resolveHorizontalCollision,
  sampleGroundElevation,
  TANK_SPIRAL_STAIRS,
} from './millColliders';
import {
  createInitialHumanState,
  findNearestInspectableAsset,
  HUMAN_PHYSICS,
  stepHumanLocomotion,
} from './walkthroughPhysics';

describe('Human Walkthrough Physics & Colliders', () => {
  it('applies gravity and lands smoothly after jumping with Space', () => {
    const state = createInitialHumanState();
    stepHumanLocomotion(
      state,
      { forward: 0, strafe: 0, sprint: false, crouch: false, jump: true, yaw: 0 },
      0.016,
    );
    expect(state.isGrounded).toBe(false);
    expect(state.y).toBeGreaterThan(0.1);

    let landedSeen = false;
    for (let i = 0; i < 80; i += 1) {
      const ev = stepHumanLocomotion(
        state,
        { forward: 0, strafe: 0, sprint: false, crouch: false, jump: false, yaw: 0 },
        0.02,
      );
      if (ev.landed) {
        landedSeen = true;
      }
    }
    expect(landedSeen).toBe(true);
    expect(state.isGrounded).toBe(true);
    expect(state.y).toBeCloseTo(0.06, 2);
  });

  it('distinguishes Walk, Sprint (Shift) and Crouch (C) speed & eye height', () => {
    const walkState = createInitialHumanState();
    const sprintState = createInitialHumanState();
    const crouchState = createInitialHumanState();

    for (let i = 0; i < 40; i += 1) {
      stepHumanLocomotion(
        walkState,
        { forward: 1, strafe: 0, sprint: false, crouch: false, jump: false, yaw: -1.57 },
        0.02,
      );
      stepHumanLocomotion(
        sprintState,
        { forward: 1, strafe: 0, sprint: true, crouch: false, jump: false, yaw: -1.57 },
        0.02,
      );
      stepHumanLocomotion(
        crouchState,
        { forward: 1, strafe: 0, sprint: false, crouch: true, jump: false, yaw: -1.57 },
        0.02,
      );
    }

    expect(sprintState.horizontalSpeed).toBeGreaterThan(walkState.horizontalSpeed + 2.5);
    expect(crouchState.horizontalSpeed).toBeLessThan(walkState.horizontalSpeed - 1.5);
    expect(crouchState.eyeHeight).toBeLessThan(HUMAN_PHYSICS.EYE_HEIGHT_STAND - 0.5);
  });

  it('prevents walking through CPO Tank #2 and IPAL effluent ponds', () => {
    // Attempt to stand inside CPO Tank #2 center (39.5, -0.5)
    const tankRes = resolveHorizontalCollision(39.6, -0.5, HUMAN_PHYSICS.PLAYER_RADIUS, 0.06);
    expect(tankRes.collided).toBe(true);
    const distFromTank = Math.hypot(tankRes.x - 39.5, tankRes.z - -0.5);
    expect(distFromTank).toBeGreaterThanOrEqual(3.72 + HUMAN_PHYSICS.PLAYER_RADIUS - 0.02);

    // Attempt to walk into IPAL Pond #1 (14.0, 19.5)
    const pondRes = resolveHorizontalCollision(14.0, 19.0, HUMAN_PHYSICS.PLAYER_RADIUS, 0.06);
    expect(pondRes.collided).toBe(true);
    expect(Math.abs(pondRes.z - 19.5)).toBeGreaterThanOrEqual(4.2);
  });

  it('allows climbing CPO Tank #1 spiral staircase smoothly with steel surface detection', () => {
    const stair = TANK_SPIRAL_STAIRS[0];
    if (!stair) {
      throw new Error('Expected at least one tank spiral stair');
    }
    const midAngle = stair.startAngle + stair.arcSpan * 0.1;
    const sx = stair.cx + Math.cos(midAngle) * stair.stairRadius;
    const sz = stair.cz + Math.sin(midAngle) * stair.stairRadius;

    const sample = sampleGroundElevation(sx, sz, 0.4);
    expect(sample.surface).toBe('steel');
    expect(sample.y).toBeGreaterThan(0.5);
  });

  it('detects the nearest mill asset in front of the operator for [E] inspection', () => {
    // Stand in front of Sterilizer #2 (-14, 5.5) at (-14, 10.5) looking North (yaw = 0 -> -Z)
    const found = findNearestInspectableAsset(-14, 10.5, 0, 8.5);
    expect(found).toBe('sterilizer_02');

    // Looking South (yaw = PI -> +Z) should not detect Sterilizer #2 behind operator
    const behind = findNearestInspectableAsset(-14, 10.5, Math.PI, 8.5);
    expect(behind).toBeNull();
  });
});
