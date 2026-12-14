/**
 * Continuous 60 FPS simulation clock shared between R3F `useFrame` loops (truck motion,
 * wheels, weighbridge barrier, hydraulic dump bed) without triggering React re-renders.
 */
export const liveClock = {
  truckElapsedSec: 6.2,
};

export function resetLiveClock(seconds = 6.2): void {
  liveClock.truckElapsedSec = seconds;
}
