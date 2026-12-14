import type {
  AssetTelemetry,
  ChaosScenario,
  OperationalStatus,
  TankOverride,
  TelemetryTick,
} from '../types/mill';

export interface SterilizerSample {
  pressureBar: number;
  tempC: number;
  phase: string;
}

export interface SimulatorState {
  elapsedSec: number;
  tankTons: {
    cpo_tank_01: number;
    cpo_tank_02: number;
    cpo_tank_03: number;
  };
}

const TANK_CAPACITY_TONS = 2000;
const OIL_LOSSES_RATIO = 0.018;
const STERILIZER_CYCLE_SEC = 90;

export function createInitialSimulatorState(): SimulatorState {
  return {
    elapsedSec: 0,
    tankTons: {
      cpo_tank_01: 1240.0,
      cpo_tank_02: 1480.0,
      cpo_tank_03: 700.5,
    },
  };
}

/**
 * Piecewise triple-peak sterilizer steam pressure cycle:
 * Peak 1 (~1.5 bar) -> blowdown -> Peak 2 (~2.5 bar) -> blowdown -> Peak 3 hold (~2.95 bar) -> exhaust.
 */
export function evaluateTriplePeakSterilizer(
  elapsedSec: number,
  phaseOffsetSec = 0,
): SterilizerSample {
  const t = (((elapsedSec + phaseOffsetSec) % STERILIZER_CYCLE_SEC) + STERILIZER_CYCLE_SEC) % STERILIZER_CYCLE_SEC;

  let pressureBar: number;
  let phase: string;

  if (t < 10) {
    pressureBar = 0.3 + (t / 10) * 1.25;
    phase = 'Peak 1 — Pressurizing';
  } else if (t < 16) {
    pressureBar = 1.55 - ((t - 10) / 6) * 0.95;
    phase = 'Peak 1 — Blowdown';
  } else if (t < 30) {
    pressureBar = 0.6 + ((t - 16) / 14) * 1.9;
    phase = 'Peak 2 — Pressurizing';
  } else if (t < 36) {
    pressureBar = 2.5 - ((t - 30) / 6) * 1.1;
    phase = 'Peak 2 — Blowdown';
  } else if (t < 46) {
    pressureBar = 1.4 + ((t - 36) / 10) * 1.55;
    phase = 'Peak 3 — Ramp to 3.0 bar';
  } else if (t < 78) {
    // Holding band between 2.85 and 3.0 bar
    pressureBar = 2.92 + Math.sin((t - 46) * 0.45) * 0.06;
    phase = 'Peak 3 — Sterilization Hold';
  } else {
    pressureBar = Math.max(0.3, 2.92 - ((t - 78) / 12) * 2.62);
    phase = 'Exhaust & Discharge';
  }

  // Saturated steam approximation mapped cleanly to 105–142 °C
  const tempC = 104 + pressureBar * 12.6;

  return {
    pressureBar: roundTo(pressureBar, 2),
    tempC: roundTo(tempC, 1),
    phase,
  };
}

/**
 * Computes downstream CPO mass gain over dtSeconds:
 * deltaM_CPO = (M_TBS_tph * dtHours) * OER * (1 - OilLosses)
 */
export function computeCpoMassDeltaTons(
  tbsIntakeTph: number,
  oerPct: number,
  dtSeconds: number,
  oilLossesRatio = OIL_LOSSES_RATIO,
): number {
  if (dtSeconds <= 0 || tbsIntakeTph <= 0 || oerPct <= 0) {
    return 0;
  }
  const dtHours = dtSeconds / 3600;
  const tbsProcessedTons = tbsIntakeTph * dtHours;
  const oerRatio = oerPct / 100;
  return tbsProcessedTons * oerRatio * (1 - oilLossesRatio);
}

export function evaluateTankStatus(tempC: number, levelPct: number): OperationalStatus {
  if (tempC >= 65 || levelPct >= 0.94) {
    return 'CRITICAL';
  }
  if (tempC >= 58 || tempC < 42 || levelPct >= 0.86) {
    return 'WARNING';
  }
  return 'OPTIMAL';
}

export function stepTelemetrySimulator(
  prevState: SimulatorState,
  dtSeconds: number,
  tankOverrides: Record<string, TankOverride> = {},
  nowMs = Date.now(),
  activeChaos: readonly ChaosScenario[] = [],
): { nextState: SimulatorState; tick: TelemetryTick } {
  const safeDt = Math.max(0, Math.min(dtSeconds, 5));
  const elapsedSec = prevState.elapsedSec + safeDt;

  const hasLowGradeTbs = activeChaos.includes('LOW_GRADE_TBS');
  const hasSterilizerDrop = activeChaos.includes('STERILIZER_DROP');
  const hasTankOverheat = activeChaos.includes('TANK_OVERHEAT');

  // Smooth industrial intake fluctuation around 45.2 TPH and OER around 21.8%
  const tbsIntakeTph = roundTo(45.2 + Math.sin(elapsedSec * 0.12) * 2.4, 1);
  const rawOerPct = 21.8 + Math.cos(elapsedSec * 0.09) * 0.45;
  const estimatedOerPct = roundTo(
    hasLowGradeTbs ? Math.max(14.5, rawOerPct - 3.4) : rawOerPct,
    2,
  );

  // Distribute mass-balance CPO inflow across the 3 storage tanks (accelerated 20x for live demo visibility)
  const demoRateMultiplier = 20;
  const cpoDelta = computeCpoMassDeltaTons(
    tbsIntakeTph,
    estimatedOerPct,
    safeDt * demoRateMultiplier,
  );

  const tank1Tons = clamp(prevState.tankTons.cpo_tank_01 + cpoDelta * 0.3, 200, TANK_CAPACITY_TONS * 0.95);
  const tank2Tons = clamp(prevState.tankTons.cpo_tank_02 + cpoDelta * 0.45, 200, TANK_CAPACITY_TONS * 0.95);
  const tank3Tons = clamp(prevState.tankTons.cpo_tank_03 + cpoDelta * 0.25, 200, TANK_CAPACITY_TONS * 0.95);

  const nextState: SimulatorState = {
    elapsedSec,
    tankTons: {
      cpo_tank_01: tank1Tons,
      cpo_tank_02: tank2Tons,
      cpo_tank_03: tank3Tons,
    },
  };

  const ster1Raw = evaluateTriplePeakSterilizer(elapsedSec, 52);
  const ster1 = hasSterilizerDrop
    ? {
        pressureBar: 1.05,
        tempC: 117.2,
        phase: 'ALERT — Sudden Pressure Drop',
      }
    : ster1Raw;
  const ster2 = evaluateTriplePeakSterilizer(elapsedSec, 12);

  const buildTankTelemetry = (
    tankId: 'cpo_tank_01' | 'cpo_tank_02' | 'cpo_tank_03',
    baseTempC: number,
    baseFfaPct: number,
    phaseShift: number,
  ): AssetTelemetry => {
    const override = tankOverrides[tankId];
    const simLevel = clamp(nextState.tankTons[tankId] / TANK_CAPACITY_TONS, 0.05, 0.98);
    const levelPct =
      override?.level_pct !== undefined
        ? clamp(override.level_pct, 0.02, 0.99)
        : roundTo(simLevel, 4);
    const simTemp = roundTo(baseTempC + Math.sin(elapsedSec * 0.15 + phaseShift) * 0.9, 1);
    const tempC =
      override?.temp_c !== undefined
        ? roundTo(clamp(override.temp_c, 30, 80), 1)
        : simTemp;
    const tons =
      override?.level_pct !== undefined
        ? roundTo(levelPct * TANK_CAPACITY_TONS, 1)
        : roundTo(nextState.tankTons[tankId], 1);

    return {
      level_pct: levelPct,
      temp_c: tempC,
      ffa_pct: roundTo(baseFfaPct + Math.max(0, tempC - 58) * 0.08, 2),
      moisture_pct: 0.12,
      tons,
      flow_rate: roundTo((tbsIntakeTph * (estimatedOerPct / 100)) / 3, 2),
      status: evaluateTankStatus(tempC, levelPct),
    };
  };

  const tank1 = buildTankTelemetry('cpo_tank_01', 50.8, 2.9, 0.2);
  const tank2 = buildTankTelemetry(
    'cpo_tank_02',
    hasTankOverheat ? 69.2 : 52.3,
    hasTankOverheat ? 3.25 : 3.1,
    1.4,
  );
  const tank3 = buildTankTelemetry('cpo_tank_03', 49.4, 2.8, 2.7);

  const exactTankTons = (id: 'cpo_tank_01' | 'cpo_tank_02' | 'cpo_tank_03') => {
    const overrideLevel = tankOverrides[id]?.level_pct;
    return overrideLevel !== undefined
      ? clamp(overrideLevel, 0.02, 0.99) * TANK_CAPACITY_TONS
      : nextState.tankTons[id];
  };

  const totalCpoStockTons = roundTo(
    exactTankTons('cpo_tank_01') + exactTankTons('cpo_tank_02') + exactTankTons('cpo_tank_03'),
    1,
  );

  const digesterTemp = roundTo(93.1 + Math.sin(elapsedSec * 0.21) * 1.4, 1);
  const cstTemp = roundTo(90.4 + Math.cos(elapsedSec * 0.18) * 1.1, 1);
  const crudeFlowRate = roundTo(tbsIntakeTph * 0.27, 2);
  const pureCpoFlowRate = roundTo(tbsIntakeTph * (estimatedOerPct / 100), 2);

  const assets: Record<string, AssetTelemetry> = {
    weighbridge_01: {
      throughput_tph: tbsIntakeTph,
      queue_trucks: Math.max(1, Math.round(3 + Math.sin(elapsedSec * 0.08) * 1.5)),
      status: 'OPTIMAL',
    },
    loading_ramp_01: {
      throughput_tph: tbsIntakeTph,
      unripe_pct: hasLowGradeTbs
        ? 18.5
        : roundTo(2.4 + Math.sin(elapsedSec * 0.14) * 0.6, 1),
      level_pct: roundTo(0.66 + Math.sin(elapsedSec * 0.07) * 0.08, 2),
      status: hasLowGradeTbs ? 'CRITICAL' : 'OPTIMAL',
    },
    sterilizer_01: {
      pressure_bar: ster1.pressureBar,
      temp_c: ster1.tempC,
      flow_rate: roundTo(1.2 + ster1.pressureBar * 0.45, 2),
      cycle_phase: ster1.phase,
      status: hasSterilizerDrop
        ? 'CRITICAL'
        : ster1.pressureBar > 3.15
          ? 'WARNING'
          : 'OPTIMAL',
    },
    sterilizer_02: {
      pressure_bar: ster2.pressureBar,
      temp_c: ster2.tempC,
      flow_rate: roundTo(1.2 + ster2.pressureBar * 0.45, 2),
      cycle_phase: ster2.phase,
      status: ster2.pressureBar > 3.15 ? 'WARNING' : 'OPTIMAL',
    },
    thresher_01: {
      rpm: roundTo(23.5 + Math.sin(elapsedSec * 0.3) * 0.4, 1),
      throughput_tph: roundTo(tbsIntakeTph * 0.94, 1),
      status: 'OPTIMAL',
    },
    digester_01: {
      temp_c: digesterTemp,
      rpm: roundTo(26.0 + Math.cos(elapsedSec * 0.25) * 0.3, 1),
      flow_rate: crudeFlowRate,
      status: digesterTemp > 96 || digesterTemp < 88 ? 'WARNING' : 'OPTIMAL',
    },
    sand_trap_01: {
      temp_c: roundTo(digesterTemp - 1.6, 1),
      flow_rate: crudeFlowRate,
      status: 'OPTIMAL',
    },
    cst_01: {
      temp_c: cstTemp,
      level_pct: roundTo(0.81 + Math.sin(elapsedSec * 0.11) * 0.02, 2),
      flow_rate: pureCpoFlowRate,
      oer_loss_pct: roundTo(1.32 + Math.sin(elapsedSec * 0.16) * 0.08, 2),
      status: 'OPTIMAL',
    },
    vacuum_dryer_01: {
      temp_c: roundTo(86.5 + Math.sin(elapsedSec * 0.17) * 0.9, 1),
      pressure_bar: roundTo(-0.88 + Math.cos(elapsedSec * 0.2) * 0.02, 2),
      moisture_pct: 0.11,
      flow_rate: pureCpoFlowRate,
      status: 'OPTIMAL',
    },
    cpo_tank_01: tank1,
    cpo_tank_02: tank2,
    cpo_tank_03: tank3,
  };

  return {
    nextState,
    tick: {
      type: 'TELEMETRY_TICK',
      timestamp: nowMs,
      global_metrics: {
        tbs_intake_tph: tbsIntakeTph,
        estimated_oer_pct: estimatedOerPct,
        total_cpo_stock_tons: totalCpoStockTons,
      },
      assets,
    },
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
