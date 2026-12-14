import { describe, expect, it } from 'vitest';
import { createInitialSimulatorState, stepTelemetrySimulator } from '../domain/telemetrySimulator';
import type { TelemetryHistoryPoint } from '../types/mill';
import { buildShiftCsv } from './reportExport';

describe('reportExport CSV generation', () => {
  it('generates UTF-8 BOM CSV with all shift KPI columns', () => {
    const state = createInitialSimulatorState();
    const { tick } = stepTelemetrySimulator(state, 1.0, {}, Date.UTC(2026, 11, 14, 10, 0, 0));
    const sample: TelemetryHistoryPoint = {
      timestamp: tick.timestamp,
      global_metrics: tick.global_metrics,
      sterilizer_1_bar: tick.assets.sterilizer_01?.pressure_bar ?? 2.8,
      tank_2_temp_c: tick.assets.cpo_tank_02?.temp_c ?? 52.3,
      tank_2_level_pct: tick.assets.cpo_tank_02?.level_pct ?? 0.74,
      tank_2_ffa_pct: tick.assets.cpo_tank_02?.ffa_pct ?? 3.1,
      cst_oil_loss_pct: tick.assets.cst_01?.oer_loss_pct ?? 1.32,
      ramp_unripe_pct: tick.assets.loading_ramp_01?.unripe_pct ?? 2.4,
      tick,
    };

    const csv = buildShiftCsv([sample]);
    expect(csv.startsWith('\uFEFFtimestamp_iso,tbs_intake_tph,estimated_oer_pct')).toBe(true);
    expect(csv).toContain('2026-12-14T10:00:00.000Z');
    const rows = csv.trim().split('\r\n');
    expect(rows).toHaveLength(2);
    expect(rows[1]?.split(',')).toHaveLength(10);
  });
});
