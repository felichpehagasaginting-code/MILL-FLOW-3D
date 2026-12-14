import { create } from 'zustand';
import { ASSET_MAP, CPO_TANK_IDS } from '../domain/millAssets';
import { liveClock } from '../domain/liveClock';
import {
  createInitialSimulatorState,
  stepTelemetrySimulator,
  type SimulatorState,
} from '../domain/telemetrySimulator';
import { evaluateTruckCycle } from '../domain/truckCycle';
import type {
  CameraViewId,
  LightingMode,
  TankOverride,
  TelemetryTick,
  TruckLiveStatus,
} from '../types/mill';

const MAX_HISTORY_POINTS = 40;
// Start truck cycle at 6.5s so evaluator immediately sees live weighing + movement in the first 3 seconds
const INITIAL_TRUCK_TIME_SEC = 6.2;

interface MillStoreState {
  activeView: CameraViewId;
  selectedAssetId: string | null;
  hoveredAssetId: string | null;
  lightingMode: LightingMode;
  xrayTankIds: Record<string, boolean>;
  tankOverrides: Record<string, TankOverride>;
  cameraRequestId: number;
  isPaused: boolean;
  simState: SimulatorState;
  tick: TelemetryTick;
  sterilizerHistory: number[];
  truckElapsedSec: number;
  truckStatus: TruckLiveStatus;

  selectView: (view: CameraViewId) => void;
  selectAsset: (assetId: string | null) => void;
  setHoveredAsset: (assetId: string | null) => void;
  setLightingMode: (mode: LightingMode) => void;
  toggleLightingMode: () => void;
  toggleTankXray: (assetId: string) => void;
  setAllTanksXray: (enabled: boolean) => void;
  setTankOverride: (assetId: string, patch: TankOverride) => void;
  clearTankOverride: (assetId: string) => void;
  togglePause: () => void;
  jumpTruckStage: (stage: 'WEIGHING' | 'DUMPING') => void;
  stepSimulation: (dtSeconds: number, syncTruckSec?: number) => void;
  resetOverview: () => void;
}

function buildTruckStatus(elapsedSec: number): TruckLiveStatus {
  const frame = evaluateTruckCycle(elapsedSec);
  return {
    phase: frame.phase,
    phaseLabel: frame.phaseLabel,
    weighbridgeTons: frame.weighbridgeTons,
    isWeighing: frame.phase === 'WEIGHING',
    isDumping: frame.phase === 'DUMPING',
    lastWeighedTons: frame.grossWeightTons,
    completedLoads: frame.completedLoads,
  };
}

function buildInitialTelemetry(): {
  simState: SimulatorState;
  tick: TelemetryTick;
  sterilizerHistory: number[];
} {
  let state = createInitialSimulatorState();
  const history: number[] = [];
  let lastTick = stepTelemetrySimulator(state, 0).tick;

  for (let i = 0; i < 24; i += 1) {
    const stepped = stepTelemetrySimulator(state, 1.5);
    state = stepped.nextState;
    lastTick = stepped.tick;
    history.push(lastTick.assets.sterilizer_01?.pressure_bar ?? 0);
  }

  return { simState: state, tick: lastTick, sterilizerHistory: history };
}

const initial = buildInitialTelemetry();

export const useMillStore = create<MillStoreState>((set) => ({
  activeView: 'OVERVIEW',
  selectedAssetId: null,
  hoveredAssetId: null,
  lightingMode: 'night',
  xrayTankIds: {},
  tankOverrides: {},
  cameraRequestId: 0,
  isPaused: false,
  simState: initial.simState,
  tick: initial.tick,
  sterilizerHistory: initial.sterilizerHistory,
  truckElapsedSec: INITIAL_TRUCK_TIME_SEC,
  truckStatus: buildTruckStatus(INITIAL_TRUCK_TIME_SEC),

  selectView: (view) =>
    set((state) => ({
      activeView: view,
      selectedAssetId: null,
      cameraRequestId: state.cameraRequestId + 1,
    })),

  selectAsset: (assetId) =>
    set((state) => {
      if (!assetId) {
        return { selectedAssetId: null };
      }
      const asset = ASSET_MAP[assetId];
      if (!asset) {
        return state;
      }

      const nextXray = asset.supportsXray
        ? { ...state.xrayTankIds, [assetId]: true }
        : state.xrayTankIds;

      return {
        selectedAssetId: assetId,
        activeView: asset.zone,
        xrayTankIds: nextXray,
        cameraRequestId: state.cameraRequestId + 1,
      };
    }),

  setHoveredAsset: (assetId) => set({ hoveredAssetId: assetId }),

  setLightingMode: (mode) => set({ lightingMode: mode }),

  toggleLightingMode: () =>
    set((state) => ({
      lightingMode: state.lightingMode === 'night' ? 'day' : 'night',
    })),

  toggleTankXray: (assetId) =>
    set((state) => ({
      xrayTankIds: {
        ...state.xrayTankIds,
        [assetId]: !state.xrayTankIds[assetId],
      },
    })),

  setAllTanksXray: (enabled) =>
    set(() => {
      const next: Record<string, boolean> = {};
      for (const id of CPO_TANK_IDS) {
        next[id] = enabled;
      }
      return { xrayTankIds: next };
    }),

  setTankOverride: (assetId, patch) =>
    set((state) => {
      const mergedOverrides: Record<string, TankOverride> = {
        ...state.tankOverrides,
        [assetId]: {
          ...state.tankOverrides[assetId],
          ...patch,
        },
      };
      const { tick } = stepTelemetrySimulator(state.simState, 0, mergedOverrides);
      return {
        tankOverrides: mergedOverrides,
        tick,
      };
    }),

  clearTankOverride: (assetId) =>
    set((state) => {
      const nextOverrides = { ...state.tankOverrides };
      delete nextOverrides[assetId];
      const { tick } = stepTelemetrySimulator(state.simState, 0, nextOverrides);
      return {
        tankOverrides: nextOverrides,
        tick,
      };
    }),

  togglePause: () => set((state) => ({ isPaused: !state.isPaused })),

  jumpTruckStage: (stage) =>
    set(() => {
      const targetSec = stage === 'WEIGHING' ? 7.6 : 19.6;
      liveClock.truckElapsedSec = targetSec;
      return {
        truckElapsedSec: targetSec,
        truckStatus: buildTruckStatus(targetSec),
      };
    }),

  stepSimulation: (dtSeconds, syncTruckSec) =>
    set((state) => {
      if (state.isPaused) {
        return state;
      }
      const { nextState, tick } = stepTelemetrySimulator(
        state.simState,
        dtSeconds,
        state.tankOverrides,
      );
      const pressure = tick.assets.sterilizer_01?.pressure_bar ?? 0;
      const sterilizerHistory =
        state.sterilizerHistory.length >= MAX_HISTORY_POINTS
          ? [...state.sterilizerHistory.slice(1), pressure]
          : [...state.sterilizerHistory, pressure];

      const nextTruckSec =
        syncTruckSec !== undefined
          ? syncTruckSec
          : state.truckElapsedSec + Math.min(dtSeconds, 0.5);

      return {
        simState: nextState,
        tick,
        sterilizerHistory,
        truckElapsedSec: nextTruckSec,
        truckStatus: buildTruckStatus(nextTruckSec),
      };
    }),

  resetOverview: () =>
    set((state) => ({
      activeView: 'OVERVIEW',
      selectedAssetId: null,
      cameraRequestId: state.cameraRequestId + 1,
    })),
}));
