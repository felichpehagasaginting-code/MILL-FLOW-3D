export type ZoneId =
  | 'ZONA_1_HULU'
  | 'ZONA_2_PROSES'
  | 'ZONA_3_PEMURNIAN'
  | 'ZONA_4_HILIR';

export type CameraViewId = 'OVERVIEW' | ZoneId;

export type LightingMode = 'night' | 'day';

export type SkyTimePreset = 'morning' | 'day' | 'sunset' | 'night';

export type WeatherMode = 'clear' | 'rain';

export type CameraControlMode = 'orbit' | 'walkthrough';

export type ConnectionMode = 'local' | 'connecting' | 'live';

export type ChaosScenario =
  | 'LOW_GRADE_TBS'
  | 'STERILIZER_DROP'
  | 'TANK_OVERHEAT';

export type ChaosTriggerType = ChaosScenario | 'ALL_THREE';

export interface RenderPerfStats {
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
}

export type GraphicsPreset = 'smooth' | 'medium' | 'high' | 'ultra' | 'custom';

export type ShadowMapResolution = 512 | 1024 | 2048;

export interface GraphicsSettings {
  preset: GraphicsPreset;
  hdr: boolean;
  bloom: boolean;
  shadows: boolean;
  shadowMapSize: ShadowMapResolution;
  particles: boolean;
  highDpi: boolean;
  environmentReflections: boolean;
  maxQueuedTrucks: 1 | 2 | 3;
}

export interface SpatialAnomaly {
  id: number;
  asset_id: string;
  asset_name: string;
  zone: ZoneId;
  source: 'VISION_DRONE' | 'VISION_CCTV' | 'TELEMETRY_SENSOR' | 'MANUAL_TEST';
  anomaly_type: string;
  severity: number;
  message: string;
  position_3d: Vec3;
  lat: number;
  lon: number;
  alt: number;
  h3_index: string;
  snapshot_url?: string;
  detected_at: string;
  resolved_at?: string | null;
}

export interface SpatialAnomalyPage {
  items: SpatialAnomaly[];
  total: number;
  limit: number;
  offset: number;
}

export interface H3SummaryBucket {
  h3_index: string;
  zone: ZoneId;
  count: number;
  max_severity: number;
  avg_severity: number;
  lat: number;
  lon: number;
}

export interface AnomalyAlertMessage {
  type: 'ANOMALY_ALERT';
  id: string;
  numeric_id: number;
  asset_id: string;
  asset_name: string;
  zone: ZoneId;
  source: SpatialAnomaly['source'];
  anomaly_type: string;
  severity: number;
  position_3d: Vec3;
  h3_index: string;
  message: string;
  detected_at: string;
}

export interface AnomalyResolvedMessage {
  type: 'ANOMALY_RESOLVED';
  ids: number[];
  resolved_at: string;
}

export interface ChaosStateMessage {
  type: 'CHAOS_STATE';
  active_scenarios: ChaosScenario[];
}

export interface TankOverridesStateMessage {
  type: 'TANK_OVERRIDES_STATE';
  overrides: Record<string, TankOverride>;
}

export type TruckCyclePhase =
  | 'APPROACHING'
  | 'WEIGHING'
  | 'TO_RAMP'
  | 'DUMPING'
  | 'LOWERING'
  | 'DEPARTING';

export interface TruckLiveStatus {
  phase: TruckCyclePhase;
  phaseLabel: string;
  weighbridgeTons: number;
  isWeighing: boolean;
  isDumping: boolean;
  lastWeighedTons: number;
  completedLoads: number;
}

export type AssetType =
  | 'WEIGHBRIDGE'
  | 'LOADING_RAMP'
  | 'STERILIZER'
  | 'THRESHER'
  | 'DIGESTER_PRESS'
  | 'SAND_TRAP'
  | 'CST'
  | 'VACUUM_DRYER'
  | 'CPO_TANK';

export type OperationalStatus = 'OPTIMAL' | 'WARNING' | 'CRITICAL';

export type Vec3 = [number, number, number];

export interface ZoneDefinition {
  id: ZoneId;
  shortLabel: string;
  name: string;
  subtitle: string;
  hotkey: string;
  cameraPosition: Vec3;
  cameraTarget: Vec3;
  boundsCenter: Vec3;
  boundsSize: [number, number];
}

export interface AssetDefinition {
  asset_id: string;
  name: string;
  zone: ZoneId;
  asset_type: AssetType;
  position: Vec3;
  cameraPosition: Vec3;
  cameraTarget: Vec3;
  capacityTons?: number;
  description: string;
  supportsXray?: boolean;
}

export interface AssetTelemetry {
  status: OperationalStatus;
  pressure_bar?: number;
  temp_c?: number;
  rpm?: number;
  level_pct?: number;
  ffa_pct?: number;
  moisture_pct?: number;
  tons?: number;
  flow_rate?: number;
  throughput_tph?: number;
  queue_trucks?: number;
  unripe_pct?: number;
  oer_loss_pct?: number;
  cycle_phase?: string;
}

export interface GlobalMetrics {
  tbs_intake_tph: number;
  estimated_oer_pct: number;
  total_cpo_stock_tons: number;
}

/**
 * Mirrors the WebSocket TELEMETRY_TICK contract defined in technical_specification_spec.md
 * so Phase 2 can swap the local physics simulator with the Go WebSocket stream directly.
 */
export interface TelemetryTick {
  type: 'TELEMETRY_TICK';
  timestamp: number;
  global_metrics: GlobalMetrics;
  assets: Record<string, AssetTelemetry>;
}

export interface TelemetryHistoryPoint {
  timestamp: number;
  global_metrics: GlobalMetrics;
  sterilizer_1_bar: number;
  tank_2_temp_c: number;
  tank_2_level_pct: number;
  tank_2_ffa_pct: number;
  cst_oil_loss_pct: number;
  ramp_unripe_pct: number;
  tick: TelemetryTick;
}

export interface TankOverride {
  level_pct?: number;
  temp_c?: number;
}

export interface PipeRouteDefinition {
  id: string;
  label: string;
  sourceAssetId: string;
  targetAssetId: string;
  points: Vec3[];
  radius: number;
  kind: 'STEAM' | 'CRUDE_OIL' | 'PURE_CPO';
}
