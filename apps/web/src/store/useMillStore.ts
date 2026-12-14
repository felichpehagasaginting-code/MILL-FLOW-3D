import { create } from 'zustand';
import { ASSET_MAP, CPO_TANK_IDS } from '../domain/millAssets';
import {
  createInitialSimulatorState,
  stepTelemetrySimulator,
  type SimulatorState,
} from '../domain/telemetrySimulator';
import type { CameraViewId, TankOverride, TelemetryTick } from '../types/mill';

const MAX_HISTORY_POINTS = 40;

interface MillStoreState {
  activeView: CameraViewId;
  selectedAssetId: string | null;
  hoveredAssetId: string | null;
  xrayTankIds: Record<string, boolean>;
  tankOverrides: Record<string, TankOverride>;
  cameraRequestId: number;
  isPaused: boolean;
  simState: SimulatorState;
  tick: TelemetryTick;
  sterilizerHistory: number[];

  selectView: (view: CameraViewId) => void;
  selectAsset: (assetId: string | null) => void;
  setHoveredAsset: (assetId: string | null) => void;
  toggleTankXray: (assetId: string) => void;
  setAllTanksXray: (enabled: boolean) => void;
  setTankOverride: (assetId: string, patch: TankOverride) => void;
  clearTankOverride: (assetId: string) => void;
  togglePause: () => void;
  stepSimulation: (dtSeconds: number) => void;
  resetOverview: () => void;
}

function buildInitialTelemetry(): {
  simState: SimulatorState;
  tick: TelemetryTick;
  sterilizerHistory: number[];
} {
  let state = createInitialSimulatorState();
  const history: number[] = [];
  let lastTick = stepTelemetrySimulator(state, 0).tick;

  // Pre-seed 24 points of history so the sterilizer pressure sparkline has immediate context on load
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
  xrayTankIds: {},
  tankOverrides: {},
  cameraRequestId: 0,
  isPaused: false,
  simState: initial.simState,
  tick: initial.tick,
  sterilizerHistory: initial.sterilizerHistory,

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

  stepSimulation: (dtSeconds) =>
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

      return {
        simState: nextState,
        tick,
        sterilizerHistory,
      };
    }),

  resetOverview: () =>
    set((state) => ({
      activeView: 'OVERVIEW',
      selectedAssetId: null,
      cameraRequestId: state.cameraRequestId + 1,
    })),
}));
