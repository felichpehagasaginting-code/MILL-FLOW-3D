import { describe, expect, it } from 'vitest';
import {
  computeCpoMassDeltaTons,
  createInitialSimulatorState,
  evaluateTankStatus,
  evaluateTriplePeakSterilizer,
  stepTelemetrySimulator,
} from './telemetrySimulator';
import { MILL_ASSETS } from './millAssets';

describe('telemetrySimulator', () => {
  it('simulates triple-peak sterilizer pressure cycle within industrial bounds', () => {
    const peak1 = evaluateTriplePeakSterilizer(9.9);
    const blowdown1 = evaluateTriplePeakSterilizer(15.9);
    const peak2 = evaluateTriplePeakSterilizer(29.9);
    const peak3Hold = evaluateTriplePeakSterilizer(60);

    expect(peak1.pressureBar).toBeGreaterThan(1.4);
    expect(peak1.pressureBar).toBeLessThanOrEqual(1.6);
    expect(blowdown1.pressureBar).toBeLessThan(0.8);
    expect(peak2.pressureBar).toBeGreaterThan(2.3);
    expect(peak3Hold.pressureBar).toBeGreaterThanOrEqual(2.8);
    expect(peak3Hold.pressureBar).toBeLessThanOrEqual(3.05);
    expect(peak3Hold.phase).toContain('Peak 3');
  });

  it('computes downstream CPO mass gain proportionally to TBS intake and OER', () => {
    const delta = computeCpoMassDeltaTons(50, 22, 3600, 0.02);
    // 50 * 0.22 * 0.98 = 10.78 tons per hour
    expect(delta).toBeCloseTo(10.78, 4);
    expect(computeCpoMassDeltaTons(50, 22, 0)).toBe(0);
    expect(computeCpoMassDeltaTons(0, 22, 10)).toBe(0);
  });

  it('produces telemetry entries for every registered mill asset and increases CPO stock over time', () => {
    const init = createInitialSimulatorState();
    const first = stepTelemetrySimulator(init, 0, {}, 1000);
    const second = stepTelemetrySimulator(first.nextState, 2.5, {}, 3500);

    expect(first.tick.type).toBe('TELEMETRY_TICK');
    for (const asset of MILL_ASSETS) {
      expect(first.tick.assets[asset.asset_id]).toBeDefined();
    }
    expect(second.tick.global_metrics.total_cpo_stock_tons).toBeGreaterThan(
      first.tick.global_metrics.total_cpo_stock_tons,
    );
  });

  it('applies manual CPO tank overrides and triggers CRITICAL status on overheat', () => {
    const init = createInitialSimulatorState();
    const { tick } = stepTelemetrySimulator(
      init,
      0.5,
      { cpo_tank_02: { level_pct: 0.91, temp_c: 68.5 } },
      2000,
    );

    const tank2 = tick.assets.cpo_tank_02;
    expect(tank2).toBeDefined();
    expect(tank2?.level_pct).toBe(0.91);
    expect(tank2?.temp_c).toBe(68.5);
    expect(tank2?.tons).toBeCloseTo(1820, 0);
    expect(tank2?.status).toBe('CRITICAL');
  });

  it('evaluates tank status thresholds correctly', () => {
    expect(evaluateTankStatus(52, 0.7)).toBe('OPTIMAL');
    expect(evaluateTankStatus(59, 0.7)).toBe('WARNING');
    expect(evaluateTankStatus(66, 0.7)).toBe('CRITICAL');
    expect(evaluateTankStatus(50, 0.95)).toBe('CRITICAL');
  });
});
