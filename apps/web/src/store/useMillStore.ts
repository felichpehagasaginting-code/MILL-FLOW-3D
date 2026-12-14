import { create } from 'zustand';
import {
  DEFAULT_GRAPHICS_SETTINGS,
  GRAPHICS_PRESETS,
  loadSavedGraphicsSettings,
  saveGraphicsSettings,
} from '../domain/graphicsPresets';
import { DEMO_TOUR_STEPS } from '../domain/demoTour';
import { ASSET_MAP, CPO_TANK_IDS } from '../domain/millAssets';
import { liveClock } from '../domain/liveClock';
import {
  playCriticalAlarmChime,
  setIndustrialHumEnabled,
} from '../utils/industrialAudio';
import {
  createInitialSimulatorState,
  stepTelemetrySimulator,
  type SimulatorState,
} from '../domain/telemetrySimulator';
import { evaluateTruckCycle } from '../domain/truckCycle';
import {
  clearRemoteTankOverride,
  resetRemoteChaos,
  resolveSpatialAnomaly,
  syncRemoteTankOverride,
  triggerRemoteChaos,
} from '../services/telemetryClient';
import type {
  AnomalyAlertMessage,
  CameraControlMode,
  CameraViewId,
  ChaosScenario,
  ChaosTriggerType,
  ConnectionMode,
  GraphicsPreset,
  GraphicsSettings,
  H3SummaryBucket,
  LightingMode,
  RenderPerfStats,
  SkyTimePreset,
  SpatialAnomaly,
  TankOverride,
  TelemetryHistoryPoint,
  TelemetryTick,
  TruckLiveStatus,
  WeatherMode,
} from '../types/mill';
import type { SplatCloudData } from '../utils/splatParser';

const MAX_HISTORY_POINTS = 40;
const INITIAL_TRUCK_TIME_SEC = 6.2;

interface MillStoreState {
  activeView: CameraViewId;
  cameraMode: CameraControlMode;
  selectedAssetId: string | null;
  hoveredAssetId: string | null;
  lightingMode: LightingMode;
  skyTime: SkyTimePreset;
  weatherMode: WeatherMode;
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

  // Phase 4: Chaos Mode, H3 3D Heatmap, Hybrid 3DGS & Perf Monitor
  chaosPanelOpen: boolean;
  activeChaos: ChaosScenario[];
  h3HeatmapEnabled: boolean;
  splatLayerEnabled: boolean;
  customSplatCloud: SplatCloudData | null;
  perfHudOpen: boolean;
  perfStats: RenderPerfStats;

  // Phase 5 Wave 3: Granular Graphics Settings, Audio/Toast & Guided Demo Tour
  graphics: GraphicsSettings;
  graphicsPanelOpen: boolean;
  audioEnabled: boolean;
  activeToast: SpatialAnomaly | null;
  demoTourActive: boolean;
  demoTourStepIndex: number;
  demoTourPaused: boolean;

  // Phase 5 Wave 4: Shift Historian, Multi-Metric Trends & Time-Travel 3D Replay
  telemetryHistory: TelemetryHistoryPoint[];
  analyticsPanelOpen: boolean;
  replayIndex: number | null;

  // Phase 6+ Human-Like Walkthrough State
  walkthroughPerspective: 'first' | 'third';
  headlampEnabled: boolean;
  nearbyAssetId: string | null;
  walkthroughSurface: 'concrete' | 'grass' | 'steel';
  walkthroughZoneLabel: string;
  pointerLocked: boolean;

  selectView: (view: CameraViewId) => void;
  setCameraMode: (mode: CameraControlMode) => void;
  toggleCameraMode: () => void;
  toggleWalkthroughPerspective: () => void;
  toggleHeadlamp: () => void;
  setPointerLocked: (locked: boolean) => void;
  setWalkthroughHudState: (patch: {
    nearbyAssetId: string | null;
    surface: 'concrete' | 'grass' | 'steel';
    zoneLabel: string;
  }) => void;
  selectAsset: (assetId: string | null) => void;
  setHoveredAsset: (assetId: string | null) => void;
  setLightingMode: (mode: LightingMode) => void;
  toggleLightingMode: () => void;
  setSkyTime: (skyTime: SkyTimePreset) => void;
  setWeatherMode: (weather: WeatherMode) => void;
  toggleWeatherMode: () => void;
  setConnectionMode: (mode: ConnectionMode) => void;
  applyRemoteTick: (tick: TelemetryTick) => void;
  setSpatialAnomalies: (
    items: SpatialAnomaly[],
    total: number,
    h3Summary?: H3SummaryBucket[],
  ) => void;
  pushAnomalyAlert: (alert: AnomalyAlertMessage) => void;
  removeResolvedAnomalies: (ids: number[]) => void;
  resolveAnomaly: (id: number) => Promise<void>;
  applyRemoteChaosState: (scenarios: ChaosScenario[]) => void;
  applyRemoteTankOverrides: (overrides: Record<string, TankOverride>) => void;
  toggleAnomaliesPanel: () => void;
  setAnomaliesPanelOpen: (open: boolean) => void;
  toggleVisionPip: () => void;
  setVisionPipOpen: (open: boolean) => void;
  toggleChaosPanel: () => void;
  setChaosPanelOpen: (open: boolean) => void;
  toggleH3Heatmap: () => void;
  toggleSplatLayer: () => void;
  setCustomSplatCloud: (cloud: SplatCloudData | null) => void;
  togglePerfHud: () => void;
  setPerfStats: (stats: RenderPerfStats) => void;
  toggleGraphicsPanel: () => void;
  setGraphicsPanelOpen: (open: boolean) => void;
  applyGraphicsPreset: (preset: Exclude<GraphicsPreset, 'custom'>) => void;
  updateGraphicsSetting: <K extends keyof Omit<GraphicsSettings, 'preset'>>(
    key: K,
    value: GraphicsSettings[K],
  ) => void;
  resetGraphicsSettings: () => void;
  toggleAudioEnabled: () => void;
  dismissToast: () => void;
  startDemoTour: () => void;
  stopDemoTour: () => void;
  toggleDemoTourPause: () => void;
  setDemoTourStep: (index: number) => void;
  nextDemoTourStep: () => void;
  setTelemetryHistory: (items: TelemetryHistoryPoint[]) => void;
  toggleAnalyticsPanel: () => void;
  setAnalyticsPanelOpen: (open: boolean) => void;
  setReplayIndex: (index: number) => void;
  exitReplayMode: () => void;
  triggerChaos: (scenario: ChaosTriggerType) => Promise<void>;
  resetChaos: () => Promise<void>;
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

function tickToHistoryPoint(tick: TelemetryTick): TelemetryHistoryPoint {
  return {
    timestamp: tick.timestamp,
    global_metrics: tick.global_metrics,
    sterilizer_1_bar: tick.assets.sterilizer_01?.pressure_bar ?? 0,
    tank_2_temp_c: tick.assets.cpo_tank_02?.temp_c ?? 0,
    tank_2_level_pct: tick.assets.cpo_tank_02?.level_pct ?? 0,
    tank_2_ffa_pct: tick.assets.cpo_tank_02?.ffa_pct ?? 0,
    cst_oil_loss_pct: tick.assets.cst_01?.oer_loss_pct ?? 0,
    ramp_unripe_pct: tick.assets.loading_ramp_01?.unripe_pct ?? 0,
    tick,
  };
}

function appendHistoryPoint(
  history: TelemetryHistoryPoint[],
  tick: TelemetryTick,
): TelemetryHistoryPoint[] {
  const last = history[history.length - 1];
  if (last && tick.timestamp - last.timestamp < 1000) {
    return history;
  }
  const next = [...history, tickToHistoryPoint(tick)];
  return next.length > 180 ? next.slice(next.length - 180) : next;
}

function buildInitialTelemetry(): {
  simState: SimulatorState;
  tick: TelemetryTick;
  sterilizerHistory: number[];
  telemetryHistory: TelemetryHistoryPoint[];
} {
  let state = createInitialSimulatorState();
  const history: number[] = [];
  const points: TelemetryHistoryPoint[] = [];
  const baseNow = Date.now() - 24 * 1500;
  let lastTick = stepTelemetrySimulator(state, 0, {}, baseNow).tick;

  for (let i = 0; i < 24; i += 1) {
    const stepped = stepTelemetrySimulator(state, 1.5, {}, baseNow + (i + 1) * 1500);
    state = stepped.nextState;
    lastTick = stepped.tick;
    history.push(lastTick.assets.sterilizer_01?.pressure_bar ?? 0);
    points.push(tickToHistoryPoint(lastTick));
  }

  return { simState: state, tick: lastTick, sterilizerHistory: history, telemetryHistory: points };
}

function buildLocalChaosAlert(scenario: ChaosScenario, seq: number): AnomalyAlertMessage {
  const nowIso = new Date().toISOString();
  if (scenario === 'LOW_GRADE_TBS') {
    return {
      type: 'ANOMALY_ALERT',
      id: `chaos-${seq}`,
      numeric_id: seq,
      asset_id: 'loading_ramp_01',
      asset_name: 'Loading Ramp Station',
      zone: 'ZONA_1_HULU',
      source: 'VISION_CCTV',
      anomaly_type: 'LOW_GRADE_TBS',
      severity: 0.86,
      position_3d: [-27.5, 4.0, -2.0],
      h3_index: '8b652a48a013fff',
      message: 'CHAOS: Batch TBS mentah 18.5% terdeteksi di Loading Ramp (OER -3.4%)',
      detected_at: nowIso,
    };
  }
  if (scenario === 'STERILIZER_DROP') {
    return {
      type: 'ANOMALY_ALERT',
      id: `chaos-${seq}`,
      numeric_id: seq,
      asset_id: 'sterilizer_01',
      asset_name: 'Horizontal Sterilizer #1',
      zone: 'ZONA_2_PROSES',
      source: 'TELEMETRY_SENSOR',
      anomaly_type: 'PRESSURE_DROP',
      severity: 0.9,
      position_3d: [-14.0, 3.8, -5.5],
      h3_index: '8b652a48a015fff',
      message: 'CHAOS: Tekanan Sterilizer #1 anjlok mendadak ke 1.05 bar saat fase hold',
      detected_at: nowIso,
    };
  }
  return {
    type: 'ANOMALY_ALERT',
    id: `chaos-${seq}`,
    numeric_id: seq,
    asset_id: 'cpo_tank_02',
    asset_name: 'CPO Storage Tank #2',
    zone: 'ZONA_4_HILIR',
    source: 'TELEMETRY_SENSOR',
    anomaly_type: 'TANK_OVERHEAT',
    severity: 0.94,
    position_3d: [39.5, 10.8, -0.5],
    h3_index: '8b652a48a01dfff',
    message: 'CHAOS: Suhu heating coil Tangki CPO #2 mencapai 69.2 C (Ambang batas: 60 C)',
    detected_at: nowIso,
  };
}

const initial = buildInitialTelemetry();

export const useMillStore = create<MillStoreState>((set, get) => ({
  activeView: 'OVERVIEW',
  cameraMode: 'orbit',
  selectedAssetId: null,
  hoveredAssetId: null,
  lightingMode: 'night',
  skyTime: 'night',
  weatherMode: 'clear',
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

  chaosPanelOpen: false,
  activeChaos: [],
  h3HeatmapEnabled: false,
  splatLayerEnabled: false,
  customSplatCloud: null,
  perfHudOpen: false,
  perfStats: { fps: 60, frameMs: 16.7, drawCalls: 0, triangles: 0 },

  graphics: loadSavedGraphicsSettings(),
  graphicsPanelOpen: false,
  audioEnabled: false,
  activeToast: null,
  demoTourActive: false,
  demoTourStepIndex: 0,
  demoTourPaused: false,

  telemetryHistory: initial.telemetryHistory,
  analyticsPanelOpen: false,
  replayIndex: null,

  walkthroughPerspective: 'first',
  headlampEnabled: false,
  nearbyAssetId: null,
  walkthroughSurface: 'concrete',
  walkthroughZoneLabel: 'Zona 1 · Hulu',
  pointerLocked: false,

  selectView: (view) =>
    set((state) => ({
      activeView: view,
      cameraMode: 'orbit',
      pointerLocked: false,
      nearbyAssetId: null,
      selectedAssetId: null,
      cameraRequestId: state.cameraRequestId + 1,
    })),

  setCameraMode: (cameraMode) =>
    set((state) => ({
      cameraMode,
      headlampEnabled:
        cameraMode === 'walkthrough' ? state.lightingMode === 'night' : false,
      pointerLocked: cameraMode === 'walkthrough' ? state.pointerLocked : false,
      nearbyAssetId: cameraMode === 'walkthrough' ? state.nearbyAssetId : null,
      selectedAssetId: cameraMode === 'walkthrough' ? null : state.selectedAssetId,
      cameraRequestId: cameraMode === 'orbit' ? state.cameraRequestId + 1 : state.cameraRequestId,
    })),

  toggleCameraMode: () =>
    set((state) => {
      const next: CameraControlMode = state.cameraMode === 'orbit' ? 'walkthrough' : 'orbit';
      return {
        cameraMode: next,
        headlampEnabled: next === 'walkthrough' ? state.lightingMode === 'night' : false,
        pointerLocked: false,
        nearbyAssetId: null,
        selectedAssetId: next === 'walkthrough' ? null : state.selectedAssetId,
        cameraRequestId: next === 'orbit' ? state.cameraRequestId + 1 : state.cameraRequestId,
      };
    }),

  toggleWalkthroughPerspective: () =>
    set((state) => ({
      walkthroughPerspective: state.walkthroughPerspective === 'first' ? 'third' : 'first',
    })),

  toggleHeadlamp: () =>
    set((state) => ({
      headlampEnabled: !state.headlampEnabled,
    })),

  setPointerLocked: (pointerLocked) => set({ pointerLocked }),

  setWalkthroughHudState: ({ nearbyAssetId, surface, zoneLabel }) =>
    set((state) => {
      if (
        state.nearbyAssetId === nearbyAssetId &&
        state.walkthroughSurface === surface &&
        state.walkthroughZoneLabel === zoneLabel
      ) {
        return state;
      }
      return {
        nearbyAssetId,
        walkthroughSurface: surface,
        walkthroughZoneLabel: zoneLabel,
      };
    }),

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

      const isNarrowViewport =
        typeof window !== 'undefined' && window.innerWidth < 640;
      const stayInWalkthrough = state.cameraMode === 'walkthrough';

      return {
        selectedAssetId: assetId,
        activeView: stayInWalkthrough ? state.activeView : asset.zone,
        cameraMode: stayInWalkthrough ? 'walkthrough' : 'orbit',
        xrayTankIds: nextXray,
        anomaliesPanelOpen: isNarrowViewport ? false : state.anomaliesPanelOpen,
        visionPipOpen: isNarrowViewport ? false : state.visionPipOpen,
        chaosPanelOpen: isNarrowViewport ? false : state.chaosPanelOpen,
        cameraRequestId: stayInWalkthrough ? state.cameraRequestId : state.cameraRequestId + 1,
      };
    }),

  setHoveredAsset: (assetId) => set({ hoveredAssetId: assetId }),

  setLightingMode: (mode) =>
    set((state) => ({
      lightingMode: mode,
      skyTime: mode === 'night' ? 'night' : state.skyTime === 'night' ? 'day' : state.skyTime,
    })),

  toggleLightingMode: () =>
    set((state) => {
      const nextMode: LightingMode = state.lightingMode === 'night' ? 'day' : 'night';
      return {
        lightingMode: nextMode,
        skyTime: nextMode === 'night' ? 'night' : 'day',
      };
    }),

  setSkyTime: (skyTime) =>
    set({
      skyTime,
      lightingMode: skyTime === 'night' ? 'night' : 'day',
    }),

  setWeatherMode: (weatherMode) => set({ weatherMode }),

  toggleWeatherMode: () =>
    set((state) => ({
      weatherMode: state.weatherMode === 'clear' ? 'rain' : 'clear',
    })),

  setConnectionMode: (mode) => set({ connectionMode: mode }),

  applyRemoteTick: (tick) =>
    set((state) => {
      if (state.isPaused) {
        return state;
      }
      const nextHistory = appendHistoryPoint(state.telemetryHistory, tick);
      if (state.replayIndex !== null) {
        return { telemetryHistory: nextHistory };
      }
      const pressure = tick.assets.sterilizer_01?.pressure_bar ?? 0;
      const sterilizerHistory =
        state.sterilizerHistory.length >= MAX_HISTORY_POINTS
          ? [...state.sterilizerHistory.slice(1), pressure]
          : [...state.sterilizerHistory, pressure];

      return {
        tick,
        sterilizerHistory,
        telemetryHistory: nextHistory,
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
      const nextAudio = state.audioEnabled;
      const shouldToast = converted.severity >= 0.8;
      if (shouldToast && nextAudio) {
        playCriticalAlarmChime();
      }
      return {
        anomalies: [converted, ...state.anomalies].slice(0, 50),
        anomaliesTotal: state.anomaliesTotal + 1,
        activeToast: shouldToast ? converted : state.activeToast,
      };
    }),

  removeResolvedAnomalies: (ids) =>
    set((state) => {
      if (ids.length === 0) {
        return state;
      }
      const idSet = new Set(ids);
      const remaining = state.anomalies.filter((item) => !idSet.has(item.id));
      const removedCount = state.anomalies.length - remaining.length;
      return {
        anomalies: remaining,
        anomaliesTotal: Math.max(0, state.anomaliesTotal - removedCount),
      };
    }),

  resolveAnomaly: async (id) => {
    get().removeResolvedAnomalies([id]);
    if (get().connectionMode === 'live') {
      try {
        await resolveSpatialAnomaly(id);
      } catch {
        // Optimistically resolved locally; next drawer refresh reconciles with backend
      }
    }
  },

  applyRemoteChaosState: (scenarios) =>
    set((state) => {
      const nextXray = scenarios.includes('TANK_OVERHEAT')
        ? { ...state.xrayTankIds, cpo_tank_02: true }
        : state.xrayTankIds;
      return {
        activeChaos: scenarios,
        xrayTankIds: nextXray,
      };
    }),

  applyRemoteTankOverrides: (overrides) => set({ tankOverrides: overrides }),

  toggleAnomaliesPanel: () =>
    set((state) => {
      const nextOpen = !state.anomaliesPanelOpen;
      const isNarrowViewport =
        typeof window !== 'undefined' && window.innerWidth < 640;
      return {
        anomaliesPanelOpen: nextOpen,
        visionPipOpen: nextOpen ? false : state.visionPipOpen,
        chaosPanelOpen: nextOpen ? false : state.chaosPanelOpen,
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
        chaosPanelOpen: nextOpen ? false : state.chaosPanelOpen,
        selectedAssetId: nextOpen && isNarrowViewport ? null : state.selectedAssetId,
      };
    }),

  setVisionPipOpen: (open) => set({ visionPipOpen: open }),

  toggleChaosPanel: () =>
    set((state) => {
      const nextOpen = !state.chaosPanelOpen;
      const isNarrowViewport =
        typeof window !== 'undefined' && window.innerWidth < 640;
      return {
        chaosPanelOpen: nextOpen,
        anomaliesPanelOpen: nextOpen ? false : state.anomaliesPanelOpen,
        visionPipOpen: nextOpen ? false : state.visionPipOpen,
        selectedAssetId: nextOpen && isNarrowViewport ? null : state.selectedAssetId,
      };
    }),

  setChaosPanelOpen: (open) => set({ chaosPanelOpen: open }),

  toggleH3Heatmap: () => set((state) => ({ h3HeatmapEnabled: !state.h3HeatmapEnabled })),

  toggleSplatLayer: () => set((state) => ({ splatLayerEnabled: !state.splatLayerEnabled })),

  setCustomSplatCloud: (cloud) =>
    set(() => ({
      customSplatCloud: cloud,
      splatLayerEnabled: true,
    })),

  togglePerfHud: () => set((state) => ({ perfHudOpen: !state.perfHudOpen })),

  setPerfStats: (stats) => set({ perfStats: stats }),

  toggleGraphicsPanel: () =>
    set((state) => ({
      graphicsPanelOpen: !state.graphicsPanelOpen,
      anomaliesPanelOpen: !state.graphicsPanelOpen ? false : state.anomaliesPanelOpen,
      visionPipOpen: !state.graphicsPanelOpen ? false : state.visionPipOpen,
      chaosPanelOpen: !state.graphicsPanelOpen ? false : state.chaosPanelOpen,
    })),

  setGraphicsPanelOpen: (open) => set({ graphicsPanelOpen: open }),

  applyGraphicsPreset: (preset) =>
    set(() => {
      const next: GraphicsSettings = { ...GRAPHICS_PRESETS[preset] };
      saveGraphicsSettings(next);
      return { graphics: next };
    }),

  updateGraphicsSetting: (key, value) =>
    set((state) => {
      const next: GraphicsSettings = {
        ...state.graphics,
        preset: 'custom',
        [key]: value,
      };
      saveGraphicsSettings(next);
      return { graphics: next };
    }),

  resetGraphicsSettings: () =>
    set(() => {
      const next = { ...DEFAULT_GRAPHICS_SETTINGS };
      saveGraphicsSettings(next);
      return { graphics: next };
    }),

  toggleAudioEnabled: () =>
    set((state) => {
      const next = !state.audioEnabled;
      setIndustrialHumEnabled(next);
      return { audioEnabled: next };
    }),

  dismissToast: () => set({ activeToast: null }),

  startDemoTour: () =>
    set({
      demoTourActive: true,
      demoTourStepIndex: 0,
      demoTourPaused: false,
      graphicsPanelOpen: false,
    }),

  stopDemoTour: () =>
    set({
      demoTourActive: false,
      demoTourPaused: false,
    }),

  toggleDemoTourPause: () =>
    set((state) => ({ demoTourPaused: !state.demoTourPaused })),

  setDemoTourStep: (index) =>
    set({
      demoTourStepIndex: Math.max(0, Math.min(DEMO_TOUR_STEPS.length - 1, index)),
    }),

  nextDemoTourStep: () =>
    set((state) => {
      if (state.demoTourStepIndex + 1 >= DEMO_TOUR_STEPS.length) {
        return { demoTourActive: false, demoTourPaused: false, demoTourStepIndex: 0 };
      }
      return { demoTourStepIndex: state.demoTourStepIndex + 1 };
    }),

  setTelemetryHistory: (items) => set({ telemetryHistory: items }),

  toggleAnalyticsPanel: () =>
    set((state) => {
      const nextOpen = !state.analyticsPanelOpen;
      return {
        analyticsPanelOpen: nextOpen,
        anomaliesPanelOpen: nextOpen ? false : state.anomaliesPanelOpen,
        visionPipOpen: nextOpen ? false : state.visionPipOpen,
        chaosPanelOpen: nextOpen ? false : state.chaosPanelOpen,
        replayIndex: nextOpen ? state.replayIndex : null,
      };
    }),

  setAnalyticsPanelOpen: (open) =>
    set((state) => ({
      analyticsPanelOpen: open,
      replayIndex: open ? state.replayIndex : null,
    })),

  setReplayIndex: (index) =>
    set((state) => {
      if (state.telemetryHistory.length === 0) {
        return state;
      }
      const clamped = Math.max(0, Math.min(state.telemetryHistory.length - 1, index));
      const point = state.telemetryHistory[clamped];
      if (!point) {
        return state;
      }
      return {
        replayIndex: clamped,
        tick: point.tick,
      };
    }),

  exitReplayMode: () =>
    set((state) => {
      const latest = state.telemetryHistory[state.telemetryHistory.length - 1];
      return {
        replayIndex: null,
        tick: latest ? latest.tick : state.tick,
      };
    }),

  triggerChaos: async (scenario) => {
    const scenariosToActivate: ChaosScenario[] =
      scenario === 'ALL_THREE'
        ? ['LOW_GRADE_TBS', 'STERILIZER_DROP', 'TANK_OVERHEAT']
        : [scenario];

    // Update active list & auto-enable X-Ray on CPO Tank #2 if overheat triggered
    set((state) => {
      const merged = Array.from(new Set([...state.activeChaos, ...scenariosToActivate]));
      const nextXray = scenariosToActivate.includes('TANK_OVERHEAT')
        ? { ...state.xrayTankIds, cpo_tank_02: true }
        : state.xrayTankIds;
      const { tick } = stepTelemetrySimulator(
        state.simState,
        0,
        state.tankOverrides,
        Date.now(),
        merged,
      );
      return {
        activeChaos: merged,
        xrayTankIds: nextXray,
        tick: state.connectionMode === 'live' ? state.tick : tick,
      };
    });

    if (get().connectionMode === 'live') {
      try {
        const res = await triggerRemoteChaos(scenario);
        set({ activeChaos: res.active_scenarios });
        return;
      } catch {
        // Fall through to local alert emission if Go backend disconnects mid-demo
      }
    }

    const baseId = Date.now();
    scenariosToActivate.forEach((sc, idx) => {
      get().pushAnomalyAlert(buildLocalChaosAlert(sc, baseId + idx));
    });
  },

  resetChaos: async () => {
    set((state) => {
      const { tick } = stepTelemetrySimulator(
        state.simState,
        0,
        state.tankOverrides,
        Date.now(),
        [],
      );
      const remainingAnomalies = state.anomalies.filter(
        (item) => !item.message.startsWith('CHAOS:'),
      );
      const removed = state.anomalies.length - remainingAnomalies.length;
      return {
        activeChaos: [],
        anomalies: remainingAnomalies,
        anomaliesTotal: Math.max(0, state.anomaliesTotal - removed),
        tick: state.connectionMode === 'live' ? state.tick : tick,
      };
    });

    if (get().connectionMode === 'live') {
      try {
        const res = await resetRemoteChaos();
        if (res.resolved_ids && res.resolved_ids.length > 0) {
          get().removeResolvedAnomalies(res.resolved_ids);
        }
      } catch {
        // Ignore transient disconnect on reset
      }
    }
  },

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
      const { tick } = stepTelemetrySimulator(
        state.simState,
        0,
        mergedOverrides,
        Date.now(),
        state.activeChaos,
      );
      return {
        tankOverrides: mergedOverrides,
        tick: state.connectionMode === 'live' ? state.tick : tick,
      };
    });

    if (get().connectionMode === 'live') {
      void syncRemoteTankOverride(assetId, patch).catch(() => {});
    }
  },

  clearTankOverride: (assetId) => {
    set((state) => {
      const nextOverrides = { ...state.tankOverrides };
      delete nextOverrides[assetId];
      const { tick } = stepTelemetrySimulator(
        state.simState,
        0,
        nextOverrides,
        Date.now(),
        state.activeChaos,
      );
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
        Date.now(),
        state.activeChaos,
      );
      const pressure = tick.assets.sterilizer_01?.pressure_bar ?? 0;
      const sterilizerHistory =
        state.sterilizerHistory.length >= MAX_HISTORY_POINTS
          ? [...state.sterilizerHistory.slice(1), pressure]
          : [...state.sterilizerHistory, pressure];

      const nextHistory = appendHistoryPoint(state.telemetryHistory, tick);
      const nextTruckSec =
        syncTruckSec !== undefined
          ? syncTruckSec
          : state.truckElapsedSec + Math.min(dtSeconds, 0.5);

      if (state.replayIndex !== null) {
        return {
          simState: nextState,
          telemetryHistory: nextHistory,
          truckElapsedSec: nextTruckSec,
          truckStatus: buildTruckStatus(nextTruckSec),
        };
      }

      return {
        simState: nextState,
        tick,
        sterilizerHistory,
        telemetryHistory: nextHistory,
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
      cameraMode: 'orbit',
      selectedAssetId: null,
      cameraRequestId: state.cameraRequestId + 1,
    })),
}));
