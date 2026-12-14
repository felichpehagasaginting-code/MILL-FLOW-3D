import type { Vec3, ZoneId } from '../types/mill';

export type VisionCameraId =
  | 'cam_loading_ramp_cctv'
  | 'cam_sterilizer_cctv'
  | 'cam_drone_tankfarm';

export type VisionScenario = 'anomaly' | 'normal' | 'low_light_noise';

export interface VisionCameraMeta {
  camera_id: VisionCameraId;
  shortName: string;
  name: string;
  targetAssetId: string;
  zone: ZoneId;
  source: 'VISION_CCTV' | 'VISION_DRONE';
}

export const VISION_CAMERAS: readonly VisionCameraMeta[] = [
  {
    camera_id: 'cam_loading_ramp_cctv',
    shortName: 'CCTV Ramp',
    name: 'CCTV Loading Ramp (Zona 1)',
    targetAssetId: 'loading_ramp_01',
    zone: 'ZONA_1_HULU',
    source: 'VISION_CCTV',
  },
  {
    camera_id: 'cam_sterilizer_cctv',
    shortName: 'Sterilizer',
    name: 'Thermal CCTV Sterilizer (Zona 2)',
    targetAssetId: 'sterilizer_01',
    zone: 'ZONA_2_PROSES',
    source: 'VISION_CCTV',
  },
  {
    camera_id: 'cam_drone_tankfarm',
    shortName: 'Drone Tank',
    name: 'Aerial Drone Tank Farm (Zona 4)',
    targetAssetId: 'cpo_tank_02',
    zone: 'ZONA_4_HILIR',
    source: 'VISION_DRONE',
  },
] as const;

export interface ProjectedVisionDetection {
  bbox_2d: [number, number, number, number];
  label: 'UNRIPE_TBS' | 'STEAM_LEAK' | 'TANK_CORROSION';
  confidence: number;
  severity: number;
  asset_id: string;
  zone: ZoneId;
  source: 'VISION_CCTV' | 'VISION_DRONE';
  position_3d: Vec3;
  lat: number;
  lon: number;
  alt: number;
  h3_index: string;
  message: string;
}

export interface VisionScanResult {
  camera_id: VisionCameraId;
  scenario: string;
  detector: string;
  inference_ms: number;
  total_ms: number;
  forwarded_to_go: boolean;
  forwarded_count: number;
  detections: ProjectedVisionDetection[];
}

export interface VisionHealthStatus {
  status: string;
  detector: string;
  cameras: number;
}

const DEFAULT_VISION_BASE = 'http://localhost:8090';

export function getVisionBaseUrl(): string {
  const configured = import.meta.env.VITE_VISION_API_BASE_URL;
  const base =
    typeof configured === 'string' && configured.trim() !== ''
      ? configured.trim()
      : DEFAULT_VISION_BASE;
  return base.replace(/\/+$/, '');
}

export function getVisionFrameUrl(
  cameraId: VisionCameraId,
  scenario: VisionScenario,
  tick: number,
): string {
  const params = new URLSearchParams({
    scenario,
    tick: String(tick),
  });
  return `${getVisionBaseUrl()}/api/vision/frame/${encodeURIComponent(cameraId)}?${params.toString()}`;
}

async function fetchVisionJson<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Vision HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkVisionHealth(): Promise<VisionHealthStatus> {
  return fetchVisionJson<VisionHealthStatus>(`${getVisionBaseUrl()}/healthz`);
}

export async function scanVisionCamera(
  cameraId: VisionCameraId,
  scenario: VisionScenario,
  forward = true,
  tick = 0,
): Promise<VisionScanResult> {
  const params = new URLSearchParams({
    scenario,
    forward: String(forward),
    tick: String(tick),
  });
  const url = `${getVisionBaseUrl()}/api/vision/scan/${encodeURIComponent(cameraId)}?${params.toString()}`;
  const apiKey = typeof import.meta.env.VITE_API_KEY === 'string' ? import.meta.env.VITE_API_KEY.trim() : '';
  const headers: Record<string, string> = apiKey ? { 'X-API-Key': apiKey } : {};
  return fetchVisionJson<VisionScanResult>(url, { method: 'POST', headers });
}
