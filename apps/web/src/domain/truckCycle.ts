import type { TruckCyclePhase } from '../types/mill';

export interface TruckFrameState {
  phase: TruckCyclePhase;
  phaseLabel: string;
  /** World X coordinate (meters) */
  x: number;
  /** World Z coordinate (meters) */
  z: number;
  /** Yaw rotation around Y axis (radians); 0 means truck nose points +X */
  yaw: number;
  /** Hydraulic dump bed tilt angle in radians (0 .. ~0.72 rad) */
  bedTiltRad: number;
  /** Tailgate swing open angle in radians */
  tailgateRad: number;
  /** Fraction of TBS cargo remaining inside truck bed (1 = full, 0 = empty) */
  cargoFill: number;
  /** Live scale weight shown on Weighbridge LED display (metric tons) */
  weighbridgeTons: number;
  /** 0 = barrier arm closed/horizontal, 1 = barrier arm raised open */
  barrierOpen: number;
  /** 0..1 progress within dumping phase for falling TBS fruit cascade */
  dumpProgress: number;
  /** Instantaneous forward/reverse wheel spin speed (rad/sec) */
  wheelSpeed: number;
  /** Brake lights active while stopped on weighbridge or ramp */
  brakeLightsOn: boolean;
  /** Reversing beacon active while backing toward loading ramp */
  reverseWarningOn: boolean;
  /** Target gross weight for current truckload (metric tons) */
  grossWeightTons: number;
  /** Completed delivery cycles */
  completedLoads: number;
}

export const TRUCK_CYCLE_DURATION_SEC = 34;

// Key timeline checkpoints (seconds within a 34s continuous industrial delivery cycle):
// 0.0  - 5.5  : Approach from west gate onto Weighbridge deck (-56, 8) -> (-39, 8)
// 5.5  - 10.5 : Stop on Weighbridge #1, measure gross weight (~24.6 t), raise exit barrier
// 10.5 - 17.5 : Drive off weighbridge, curve north and back up cleanly to Loading Ramp edge (-32.4, -2)
// 17.5 - 23.5 : Tilt hydraulic dump bed up (41 deg), open tailgate, pour TBS bunches onto Loading Ramp
// 23.5 - 26.5 : Lower empty dump bed back to 0 deg
// 26.5 - 34.0 : Drive out onto south access road and exit eastbound -> loop back with next load
const T_ARRIVE_SCALE = 5.5;
const T_LEAVE_SCALE = 10.5;
const T_ARRIVE_RAMP = 17.5;
const T_FINISH_DUMP = 23.5;
const T_FINISH_LOWER = 26.5;

const WEIGHT_SAMPLES = [24.6, 26.2, 23.8, 25.4, 27.1] as const;

export function evaluateTruckCycle(elapsedSec: number): TruckFrameState {
  const safeTime = Math.max(0, elapsedSec);
  const completedLoads = Math.floor(safeTime / TRUCK_CYCLE_DURATION_SEC);
  const t = safeTime % TRUCK_CYCLE_DURATION_SEC;
  const grossWeightTons = WEIGHT_SAMPLES[completedLoads % WEIGHT_SAMPLES.length] ?? 24.6;

  // 1. APPROACHING WEIGHBRIDGE
  if (t < T_ARRIVE_SCALE) {
    const p = smoothstep(0, T_ARRIVE_SCALE, t);
    const x = lerp(-56, -39, p);
    const z = 8;
    const scaleOverlap = smoothstep(-44, -39.2, x);
    return {
      phase: 'APPROACHING',
      phaseLabel: 'Truk masuk menuju Jembatan Timbang',
      x,
      z,
      yaw: 0,
      bedTiltRad: 0,
      tailgateRad: 0,
      cargoFill: 1,
      weighbridgeTons: round1(grossWeightTons * scaleOverlap * 0.85),
      barrierOpen: 0,
      dumpProgress: 0,
      wheelSpeed: 6.5 * (1 - Math.abs(p - 0.5) * 0.5),
      brakeLightsOn: p > 0.82,
      reverseWarningOn: false,
      grossWeightTons,
      completedLoads,
    };
  }

  // 2. WEIGHING TBS ON WEIGHBRIDGE #1
  if (t < T_LEAVE_SCALE) {
    const local = t - T_ARRIVE_SCALE;
    const dur = T_LEAVE_SCALE - T_ARRIVE_SCALE; // 5.0s
    // Scale settles with slight realistic digital oscillation in first 1.6s, then locks
    const settle = smoothstep(0, 1.5, local);
    const wobble = local < 1.6 ? Math.sin(local * 11) * (1 - settle) * 1.4 : 0;
    const measured = Math.max(0, grossWeightTons * (0.85 + 0.15 * settle) + wobble);
    // Raise exit barrier during final 1.2s after weight locks
    const barrierOpen = smoothstep(dur - 1.3, dur - 0.2, local);

    return {
      phase: 'WEIGHING',
      phaseLabel: local < 3.4 ? 'Menimbang bobot TBS masuk…' : 'Penimbangan selesai · Palang dibuka',
      x: -39,
      z: 8,
      yaw: 0,
      bedTiltRad: 0,
      tailgateRad: 0,
      cargoFill: 1,
      weighbridgeTons: round1(measured),
      barrierOpen,
      dumpProgress: 0,
      wheelSpeed: 0,
      brakeLightsOn: true,
      reverseWarningOn: false,
      grossWeightTons,
      completedLoads,
    };
  }

  // 3. DRIVING TO LOADING RAMP & BACKING INTO HOPPER BAY
  if (t < T_ARRIVE_RAMP) {
    const local = t - T_LEAVE_SCALE;
    const dur = T_ARRIVE_RAMP - T_LEAVE_SCALE; // 7.0s
    const barrierOpen = 1 - smoothstep(1.6, 2.8, local);
    const scaleRelease = 1 - smoothstep(0, 1.4, local);

    // Split into 2 realistic maneuvers:
    // a) Pull forward & swing north-west into staging lane (0..4.2s)
    // b) Reverse neatly with rear dump bed facing +X against the west edge of Loading Ramp (-33.0, -2) (4.2..7.0s)
    if (local < 4.2) {
      const p = smoothstep(0, 4.2, local);
      // Curved staging arc from (-39, 8) -> (-35.5, 4) -> (-39.5, -2)
      const x = quadBezier(-39, -32.2, -38.8, p);
      const z = quadBezier(8, 4.2, -2, p);
      // Facing turns smoothly from 0 (+X) through PI/2 (-Z) to PI (-X, nose west so rear bed points +X at ramp!)
      const yaw = lerp(0, Math.PI, p);
      return {
        phase: 'TO_RAMP',
        phaseLabel: 'Menuju area bongkar Loading Ramp',
        x,
        z,
        yaw,
        bedTiltRad: 0,
        tailgateRad: 0,
        cargoFill: 1,
        weighbridgeTons: round1(grossWeightTons * scaleRelease),
        barrierOpen,
        dumpProgress: 0,
        wheelSpeed: 5.5,
        brakeLightsOn: p > 0.88,
        reverseWarningOn: false,
        grossWeightTons,
        completedLoads,
      };
    }

    const revP = smoothstep(4.2, dur, local);
    // Reverse eastward from (-38.8, -2) to (-33.4, -2) with nose facing -X (yaw = PI)
    const x = lerp(-38.8, -33.4, revP);
    return {
      phase: 'TO_RAMP',
      phaseLabel: 'Mundur memposisikan bak ke hopper Loading Ramp',
      x,
      z: -2,
      yaw: Math.PI,
      bedTiltRad: 0,
      tailgateRad: 0,
      cargoFill: 1,
      weighbridgeTons: 0,
      barrierOpen: 0,
      dumpProgress: 0,
      wheelSpeed: -3.2,
      brakeLightsOn: revP > 0.85,
      reverseWarningOn: true,
      grossWeightTons,
      completedLoads,
    };
  }

  // 4. DUMPING TBS INTO LOADING RAMP HOPPER
  if (t < T_FINISH_DUMP) {
    const local = t - T_ARRIVE_RAMP;
    const dur = T_FINISH_DUMP - T_ARRIVE_RAMP; // 6.0s
    const raiseP = smoothstep(0, 2.2, local);
    const pourP = smoothstep(1.1, dur - 0.4, local);
    const bedTiltRad = raiseP * 0.72; // ~41 degrees hydraulic dump tilt
    const tailgateRad = smoothstep(0.6, 1.8, local) * 0.85;

    return {
      phase: 'DUMPING',
      phaseLabel: 'Membongkar muatan TBS ke kompartemen Loading Ramp',
      x: -33.4,
      z: -2,
      yaw: Math.PI,
      bedTiltRad,
      tailgateRad,
      cargoFill: Math.max(0, 1 - pourP),
      weighbridgeTons: 0,
      barrierOpen: 0,
      dumpProgress: pourP,
      wheelSpeed: 0,
      brakeLightsOn: true,
      reverseWarningOn: false,
      grossWeightTons,
      completedLoads,
    };
  }

  // 5. LOWERING EMPTY HYDRAULIC BED
  if (t < T_FINISH_LOWER) {
    const local = t - T_FINISH_DUMP;
    const dur = T_FINISH_LOWER - T_FINISH_DUMP; // 3.0s
    const downP = smoothstep(0, dur, local);

    return {
      phase: 'LOWERING',
      phaseLabel: 'Menurunkan bak hidrolik (muatan kosong)',
      x: -33.4,
      z: -2,
      yaw: Math.PI,
      bedTiltRad: (1 - downP) * 0.72,
      tailgateRad: (1 - downP) * 0.85,
      cargoFill: 0,
      weighbridgeTons: 0,
      barrierOpen: 0,
      dumpProgress: 0,
      wheelSpeed: 0,
      brakeLightsOn: true,
      reverseWarningOn: false,
      grossWeightTons,
      completedLoads,
    };
  }

  // 6. DEPARTING EMPTY TRUCK OUT ALONG MILL ACCESS ROAD
  const local = t - T_FINISH_LOWER;
  const dur = TRUCK_CYCLE_DURATION_SEC - T_FINISH_LOWER; // 7.5s
  if (local < 3.2) {
    const p = smoothstep(0, 3.2, local);
    // Pull out west & curve south to access road (-33.4, -2) -> (-48, 4) -> (-48, 13.8)
    const x = quadBezier(-33.4, -46.5, -49.5, p);
    const z = quadBezier(-2, 1.5, 13.8, p);
    const yaw = lerp(Math.PI, Math.PI * 1.5, p);
    return {
      phase: 'DEPARTING',
      phaseLabel: 'Truk kosong keluar menuju jalur keluar pabrik',
      x,
      z,
      yaw,
      bedTiltRad: 0,
      tailgateRad: 0,
      cargoFill: 0,
      weighbridgeTons: 0,
      barrierOpen: 0,
      dumpProgress: 0,
      wheelSpeed: 6.2,
      brakeLightsOn: false,
      reverseWarningOn: false,
      grossWeightTons,
      completedLoads,
    };
  }

  const exitP = smoothstep(3.2, dur, local);
  const x = lerp(-49.5, -62, exitP);
  return {
    phase: 'DEPARTING',
    phaseLabel: 'Truk kosong meninggalkan area pabrik',
    x,
    z: 13.8,
    yaw: Math.PI,
    bedTiltRad: 0,
    tailgateRad: 0,
    cargoFill: 0,
    weighbridgeTons: 0,
    barrierOpen: 0,
    dumpProgress: 0,
    wheelSpeed: 7.4,
    brakeLightsOn: false,
    reverseWarningOn: false,
    grossWeightTons,
    completedLoads,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function quadBezier(p0: number, p1: number, p2: number, t: number): number {
  const inv = 1 - t;
  return inv * inv * p0 + 2 * inv * t * p1 + t * t * p2;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}
