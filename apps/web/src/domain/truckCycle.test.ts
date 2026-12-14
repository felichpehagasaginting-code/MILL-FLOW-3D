import { describe, expect, it } from 'vitest';
import { evaluateTruckCycle, TRUCK_CYCLE_DURATION_SEC } from './truckCycle';

describe('truckCycle real-life FFB delivery state machine', () => {
  it('moves truck from west gate onto Weighbridge #1 during APPROACHING phase', () => {
    const start = evaluateTruckCycle(0.5);
    const approaching = evaluateTruckCycle(4.0);

    expect(start.phase).toBe('APPROACHING');
    expect(approaching.x).toBeGreaterThan(start.x);
    expect(approaching.cargoFill).toBe(1);
    expect(approaching.wheelSpeed).toBeGreaterThan(0);
  });

  it('stops on Weighbridge #1, settles TBS weight, and opens exit barrier during WEIGHING', () => {
    const weighing = evaluateTruckCycle(7.5);
    const barrierRaising = evaluateTruckCycle(10.2);

    expect(weighing.phase).toBe('WEIGHING');
    expect(weighing.x).toBe(-39);
    expect(weighing.wheelSpeed).toBe(0);
    expect(weighing.weighbridgeTons).toBeGreaterThan(20);
    expect(barrierRaising.barrierOpen).toBeGreaterThan(0.7);
  });

  it('tilts hydraulic dump bed and empties TBS cargo onto Loading Ramp during DUMPING', () => {
    const startDump = evaluateTruckCycle(18.0);
    const midDump = evaluateTruckCycle(20.5);
    const endDump = evaluateTruckCycle(23.2);

    expect(midDump.phase).toBe('DUMPING');
    expect(midDump.bedTiltRad).toBeGreaterThan(0.5);
    expect(midDump.tailgateRad).toBeGreaterThan(0.5);
    expect(endDump.cargoFill).toBeLessThan(startDump.cargoFill);
    expect(endDump.cargoFill).toBeCloseTo(0, 1);
  });

  it('lowers empty bed, departs mill, and increments completed loads on next cycle', () => {
    const lowering = evaluateTruckCycle(25.0);
    const departing = evaluateTruckCycle(29.0);
    const nextCycle = evaluateTruckCycle(TRUCK_CYCLE_DURATION_SEC + 1);

    expect(lowering.phase).toBe('LOWERING');
    expect(lowering.cargoFill).toBe(0);
    expect(departing.phase).toBe('DEPARTING');
    expect(nextCycle.completedLoads).toBe(1);
    expect(nextCycle.cargoFill).toBe(1);
  });
});
