import type {
  AnomalyAlertMessage,
  AnomalyResolvedMessage,
  ChaosScenario,
  ChaosStateMessage,
  ChaosTriggerType,
  ConnectionMode,
  H3SummaryBucket,
  SpatialAnomaly,
  SpatialAnomalyPage,
  TankOverride,
  TankOverridesStateMessage,
  TelemetryHistoryPoint,
  TelemetryTick,
  ZoneId,
} from '../types/mill';

const DEFAULT_WS_URL = 'ws://localhost:8080/ws/telemetry';
const DEFAULT_API_BASE = 'http://localhost:8080/api';

function getOptionalApiKey(): string {
  const configured = import.meta.env.VITE_API_KEY;
  return typeof configured === 'string' ? configured.trim() : '';
}

function buildWriteHeaders(includeJson = false): HeadersInit {
  const headers: Record<string, string> = {};
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  const key = getOptionalApiKey();
  if (key) {
    headers['X-API-Key'] = key;
  }
  return headers;
}

export function getTelemetryWsUrl(): string {
  const configured = import.meta.env.VITE_WS_TELEMETRY_URL;
  return typeof configured === 'string' && configured.trim() !== ''
    ? configured.trim()
    : DEFAULT_WS_URL;
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  const base =
    typeof configured === 'string' && configured.trim() !== ''
      ? configured.trim()
      : DEFAULT_API_BASE;
  return base.replace(/\/+$/, '');
}

export interface TelemetryStreamHandlers {
  onStatus: (mode: ConnectionMode) => void;
  onTick: (tick: TelemetryTick) => void;
  onAlert: (alert: AnomalyAlertMessage) => void;
  onResolved?: (event: AnomalyResolvedMessage) => void;
  onChaosState?: (event: ChaosStateMessage) => void;
  onTankOverridesState?: (event: TankOverridesStateMessage) => void;
}

export function connectTelemetryStream(
  handlers: TelemetryStreamHandlers,
  wsUrl = getTelemetryWsUrl(),
): () => void {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') {
    handlers.onStatus('local');
    return () => {};
  }

  let socket: WebSocket | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let closedByClient = false;
  let attempt = 0;

  const scheduleReconnect = () => {
    if (closedByClient) {
      return;
    }
    const delayMs = Math.min(12000, 2000 * 2 ** Math.min(attempt, 3));
    attempt += 1;
    retryTimer = setTimeout(openSocket, delayMs);
  };

  const openSocket = () => {
    if (closedByClient) {
      return;
    }
    handlers.onStatus(attempt === 0 ? 'connecting' : 'local');
    try {
      socket = new WebSocket(wsUrl);
    } catch {
      handlers.onStatus('local');
      scheduleReconnect();
      return;
    }

    socket.onopen = () => {
      if (closedByClient) {
        socket?.close();
        return;
      }
      attempt = 0;
      handlers.onStatus('live');
    };

    socket.onmessage = (event: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(event.data) as { type?: string };
        if (parsed.type === 'TELEMETRY_TICK') {
          handlers.onTick(parsed as TelemetryTick);
        } else if (parsed.type === 'ANOMALY_ALERT') {
          handlers.onAlert(parsed as AnomalyAlertMessage);
        } else if (parsed.type === 'ANOMALY_RESOLVED') {
          handlers.onResolved?.(parsed as AnomalyResolvedMessage);
        } else if (parsed.type === 'CHAOS_STATE') {
          handlers.onChaosState?.(parsed as ChaosStateMessage);
        } else if (parsed.type === 'TANK_OVERRIDES_STATE') {
          handlers.onTankOverridesState?.(parsed as TankOverridesStateMessage);
        }
      } catch {
        // Ignore malformed frames without breaking live stream
      }
    };

    socket.onerror = () => {
      socket?.close();
    };

    socket.onclose = () => {
      if (!closedByClient) {
        handlers.onStatus('local');
        scheduleReconnect();
      }
    };
  };

  openSocket();

  return () => {
    closedByClient = true;
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (socket && socket.readyState <= WebSocket.OPEN) {
      socket.close();
    }
    socket = null;
  };
}

async function fetchJsonWithTimeout<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

export interface SpatialAnomalyQuery {
  zone?: ZoneId | '';
  minSeverity?: number;
  limit?: number;
  offset?: number;
}

export async function fetchSpatialAnomalies(
  query: SpatialAnomalyQuery = {},
): Promise<SpatialAnomalyPage> {
  const params = new URLSearchParams();
  if (query.zone) {
    params.set('zone', query.zone);
  }
  if (query.minSeverity !== undefined && query.minSeverity > 0) {
    params.set('min_severity', String(query.minSeverity));
  }
  if (query.limit !== undefined) {
    params.set('limit', String(query.limit));
  }
  if (query.offset !== undefined && query.offset > 0) {
    params.set('offset', String(query.offset));
  }
  const qs = params.toString();
  const url = `${getApiBaseUrl()}/anomalies/spatial${qs ? `?${qs}` : ''}`;
  return fetchJsonWithTimeout<SpatialAnomalyPage>(url);
}

export async function fetchH3Summary(
  zone?: ZoneId | '',
  minSeverity = 0,
): Promise<H3SummaryBucket[]> {
  const params = new URLSearchParams();
  if (zone) {
    params.set('zone', zone);
  }
  if (minSeverity > 0) {
    params.set('min_severity', String(minSeverity));
  }
  const qs = params.toString();
  const url = `${getApiBaseUrl()}/anomalies/h3-summary${qs ? `?${qs}` : ''}`;
  const data = await fetchJsonWithTimeout<{ items: H3SummaryBucket[] }>(url);
  return data.items;
}

export async function fetchTelemetryHistory(
  minutes = 30,
  maxPoints = 120,
): Promise<TelemetryHistoryPoint[]> {
  const params = new URLSearchParams({
    minutes: String(minutes),
    max_points: String(maxPoints),
  });
  const url = `${getApiBaseUrl()}/telemetry/history?${params.toString()}`;
  const data = await fetchJsonWithTimeout<{ items: TelemetryHistoryPoint[] }>(url);
  return data.items;
}

export async function syncRemoteTankOverride(
  assetId: string,
  override: TankOverride,
): Promise<void> {
  const url = `${getApiBaseUrl()}/tanks/${encodeURIComponent(assetId)}/override`;
  await fetchJsonWithTimeout(url, {
    method: 'POST',
    headers: buildWriteHeaders(true),
    body: JSON.stringify(override),
  });
}

export async function clearRemoteTankOverride(assetId: string): Promise<void> {
  const url = `${getApiBaseUrl()}/tanks/${encodeURIComponent(assetId)}/override`;
  await fetchJsonWithTimeout(url, {
    method: 'DELETE',
    headers: buildWriteHeaders(false),
  });
}

export async function resolveSpatialAnomaly(id: number): Promise<SpatialAnomaly> {
  const url = `${getApiBaseUrl()}/anomalies/${encodeURIComponent(String(id))}/resolve`;
  return fetchJsonWithTimeout<SpatialAnomaly>(url, {
    method: 'PATCH',
    headers: buildWriteHeaders(false),
  });
}

export interface ChaosApiResponse {
  active_scenarios: ChaosScenario[];
  triggered_alerts?: SpatialAnomaly[];
  resolved_ids?: number[];
}

export async function fetchChaosStatus(): Promise<ChaosApiResponse> {
  const url = `${getApiBaseUrl()}/chaos/status`;
  return fetchJsonWithTimeout<ChaosApiResponse>(url);
}

export async function triggerRemoteChaos(
  scenario: ChaosTriggerType,
): Promise<ChaosApiResponse> {
  const url = `${getApiBaseUrl()}/chaos/trigger`;
  return fetchJsonWithTimeout<ChaosApiResponse>(url, {
    method: 'POST',
    headers: buildWriteHeaders(true),
    body: JSON.stringify({ scenario }),
  });
}

export async function resetRemoteChaos(): Promise<ChaosApiResponse> {
  const url = `${getApiBaseUrl()}/chaos/reset`;
  return fetchJsonWithTimeout<ChaosApiResponse>(url, {
    method: 'POST',
    headers: buildWriteHeaders(false),
  });
}
