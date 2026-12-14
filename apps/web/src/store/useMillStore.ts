import { create } from 'zustand';
import { ASSET_MAP, CPO_TANK_IDS } from '../domain/millAssets';
import { liveClock } from '../domain/liveClock';
import {
  createInitialSimulatorState,
  stepTelemetrySimulator,
  type SimulatorState,
} from '../domain/telemetrySimulator';
import { evaluateTruckCycle } from '../domain/truckCycle';
import {
  clearRemoteTankOverride,
  syncRemoteTankOverride,
} from '../services/telemetryClient';
import type {
  AnomalyAlertMessage,
  CameraViewId,
  ConnectionMode,
  H3SummaryBucket,
  LightingMode,
  SpatialAnomaly,
  TankOverride,
  TelemetryTick,
  TruckLiveStatus,
} from '../types/mill';

const MAX_HISTORY_POINTS = 40;
const INITIAL_TRUCK_TIME_SEC = 6.2;

interface MillStoreState {
  activeView: CameraViewId;
  selectedAssetId: string | null;
  hoveredAssetId: string | null;
  lightingMode: LightingMode;
  connectionMode: ConnectionMode;
  xrayTankIds: Record<string, boolean>;
  tankOverrides: Record<string, TankOverride>;
  cameraRequestId: number;
  isPaused: boolean;
  simState: SimulatorState;
  tick: TelemetryTick;
  sterilizerHistory: number[];
  truckElapsedSec: number;
  truckStatus: TruckLiveStatus;
  anomalies: SpatialAnomaly[];
  anomaliesTotal: number;
  h3Summary: H3SummaryBucket[];
  anomaliesPanelOpen: boolean;
  visionPipOpen: boolean;

  selectView: (view: CameraViewId) => void;
  selectAsset: (assetId: string | null) => void;
  setHoveredAsset: (assetId: string | null) => void;
  setLightingMode: (mode: LightingMode) => void;
  toggleLightingMode: () => void;
  setConnectionMode: (mode: ConnectionMode) => void;
  applyRemoteTick: (tick: TelemetryTick) => void;
  setSpatialAnomalies: (
    items: SpatialAnomaly[],
    total: number,
    h3Summary?: H3SummaryBucket[],
  ) => void;
  pushAnomalyAlert: (alert: AnomalyAlertMessage) => void;
  toggleAnomaliesPanel: () => void;
  setAnomaliesPanelOpen: (open: boolean) => void;
  toggleVisionPip: () => void;
  setVisionPipOpen: (open: boolean) => void;
  toggleTankXray: (assetId: string) => void;
  setAllTanksXray: (enabled: boolean) => void;
  setTankOverride: (assetId: string, patch: TankOverride) => void;
  clearTankOverride: (assetId: string) => void;
  togglePause: () => void;
  jumpTruckStage: (stage: 'WEIGHING' | 'DUMPING') => void;
  stepSimulation: (dtSeconds: number, syncTruckSec?: number) => void;
  syncTruckOnly: (truckSec: number) => void;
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

export const useMillStore = create<MillStoreState>((set, get) => ({
  activeView: 'OVERVIEW',
  selectedAssetId: null,
  hoveredAssetId: null,
  lightingMode: 'night',
  connectionMode: 'local',
  xrayTankIds: {},
  tankOverrides: {},
  cameraRequestId: 0,
  isPaused: false,
  simState: initial.simState,
  tick: initial.tick,
  sterilizerHistory: initial.sterilizerHistory,
  truckElapsedSec: INITIAL_TRUCK_TIME_SEC,
  truckStatus: buildTruckStatus(INITIAL_TRUCK_TIME_SEC),
  anomalies: [],
  anomaliesTotal: 0,
  h3Summary: [],
  anomaliesPanelOpen: false,
  visionPipOpen: false,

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

      // On narrow mobile screens, close the anomalies bottom sheet so panels never stack
      const isNarrowViewport =
        typeof window !== 'undefined' && window.innerWidth < 640;

      return {
        selectedAssetId: assetId,
        activeView: asset.zone,
        xrayTankIds: nextXray,
        anomaliesPanelOpen: isNarrowViewport ? false : state.anomaliesPanelOpen,
        visionPipOpen: isNarrowViewport ? false : state.visionPipOpen,
        cameraRequestId: state.cameraRequestId + 1,
      };
    }),

  setHoveredAsset: (assetId) => set({ hoveredAssetId: assetId }),

  setLightingMode: (mode) => set({ lightingMode: mode }),

  toggleLightingMode: () =>
    set((state) => ({
      lightingMode: state.lightingMode === 'night' ? 'day' : 'night',
    })),

  setConnectionMode: (mode) => set({ connectionMode: mode }),

  applyRemoteTick: (tick) =>
    set((state) => {
      if (state.isPaused) {
        return state;
      }
      const pressure = tick.assets.sterilizer_01?.pressure_bar ?? 0;
      const sterilizerHistory =
        state.sterilizerHistory.length >= MAX_HISTORY_POINTS
          ? [...state.sterilizerHistory.slice(1), pressure]
          : [...state.sterilizerHistory, pressure];

      return {
        tick,
        sterilizerHistory,
      };
    }),

  setSpatialAnomalies: (items, total, h3Summary) =>
    set((state) => ({
      anomalies: items,
      anomaliesTotal: total,
      h3Summary: h3Summary ?? state.h3Summary,
    })),

  pushAnomalyAlert: (alert) =>
    set((state) => {
      const exists = state.anomalies.some((item) => item.id === alert.numeric_id);
      if (exists) {
        return state;
      }
      const converted: SpatialAnomaly = {
        id: alert.numeric_id,
        asset_id: alert.asset_id,
        asset_name: alert.asset_name,
        zone: alert.zone,
        source: alert.source,
        anomaly_type: alert.anomaly_type,
        severity: alert.severity,
        message: alert.message,
        position_3d: alert.position_3d,
        lat: 0,
        lon: 0,
        alt: 0,
        h3_index: alert.h3_index,
        detected_at: alert.detected_at,
      };
      return {
        anomalies: [converted, ...state.anomalies].slice(0, 50),
        anomaliesTotal: state.anomaliesTotal + 1,
      };
    }),

  toggleAnomaliesPanel: () =>
    set((state) => {
      const nextOpen = !state.anomaliesPanelOpen;
      const isNarrowViewport =
        typeof window !== 'undefined' && window.innerWidth < 640;
      return {
        anomaliesPanelOpen: nextOpen,
        visionPipOpen: nextOpen ? false : state.visionPipOpen,
        selectedAssetId: nextOpen && isNarrowViewport ? null : state.selectedAssetId,
      };
    }),

  setAnomaliesPanelOpen: (open) => set({ anomaliesPanelOpen: open }),

  toggleVisionPip: () =>
    set((state) => {
      const nextOpen = !state.visionPipOpen;
      const isNarrowViewport =
        typeof window !== 'undefined' && window.innerWidth < 640;
      return {
        visionPipOpen: nextOpen,
        anomaliesPanelOpen: nextOpen ? false : state.anomaliesPanelOpen,
        selectedAssetId: nextOpen && isNarrowViewport ? null : state.selectedAssetId,
      };
    }),

  setVisionPipOpen: (open) => set({ visionPipOpen: open }),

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

  setTankOverride: (assetId, patch) => {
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
        tick: state.connectionMode === 'live' ? state.tick : tick,
      };
    });

    if (get().connectionMode === 'live') {
      void syncRemoteTankOverride(assetId, patch).catch(() => {
        // Fallback silently if backend temporarily drops during drag
      });
    }
  },

  clearTankOverride: (assetId) => {
    set((state) => {
      const nextOverrides = { ...state.tankOverrides };
      delete nextOverrides[assetId];
      const { tick } = stepTelemetrySimulator(state.simState, 0, nextOverrides);
      return {
        tankOverrides: nextOverrides,
        tick: state.connectionMode === 'live' ? state.tick : tick,
      };
    });

    if (get().connectionMode === 'live') {
      void clearRemoteTankOverride(assetId).catch(() => {});
    }
  },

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

  syncTruckOnly: (truckSec) =>
    set((state) => {
      if (state.isPaused) {
        return state;
      }
      return {
        truckElapsedSec: truckSec,
        truckStatus: buildTruckStatus(truckSec),
      };
    }),

  resetOverview: () =>
    set((state) => ({
      activeView: 'OVERVIEW',
      selectedAssetId: null,
      cameraRequestId: state.cameraRequestId + 1,
    })),
}));
