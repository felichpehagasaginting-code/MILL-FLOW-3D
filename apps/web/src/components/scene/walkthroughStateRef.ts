import { createInitialHumanState, type HumanLocomotionState } from '../../domain/walkthroughPhysics';

export interface VirtualMoveInput {
  forward: number;
  strafe: number;
  jumpQueued: boolean;
}

/**
 * High-frequency 60fps mutable bridge shared between CameraRig, OperatorAvatar3D,
 * and mobile D-Pad controls without triggering React re-renders.
 */
export const walkthroughRuntime = {
  human: createInitialHumanState() as HumanLocomotionState,
  yaw: -1.32,
  pitch: 0.02,
  virtualInput: {
    forward: 0,
    strafe: 0,
    jumpQueued: false,
  } as VirtualMoveInput,
};
