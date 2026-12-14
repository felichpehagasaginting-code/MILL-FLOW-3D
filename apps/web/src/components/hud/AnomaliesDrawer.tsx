import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, MapPin, RefreshCw, X } from 'lucide-react';
import { MILL_ZONES, ZONE_MAP } from '../../domain/millAssets';
import { fetchH3Summary, fetchSpatialAnomalies } from '../../services/telemetryClient';
import { useMillStore } from '../../store/useMillStore';
import type { ZoneId } from '../../types/mill';

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) {
    return 'baru saja';
  }
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 1) {
    return 'baru saja';
  }
  if (diffMin < 60) {
    return `${diffMin} mnt lalu`;
  }
  const diffHr = Math.round(diffMin / 60);
  return `${diffHr} jam lalu`;
}

export function AnomaliesDrawer() {
  const isOpen = useMillStore((state) => state.anomaliesPanelOpen);
  const connectionMode = useMillStore((state) => state.connectionMode);
  const anomalies = useMillStore((state) => state.anomalies);
  const anomaliesTotal = useMillStore((state) => state.anomaliesTotal);
  const h3Summary = useMillStore((state) => state.h3Summary);
  const setAnomaliesPanelOpen = useMillStore((state) => state.setAnomaliesPanelOpen);
  const setSpatialAnomalies = useMillStore((state) => state.setSpatialAnomalies);
  const resolveAnomaly = useMillStore((state) => state.resolveAnomaly);
  const selectAsset = useMillStore((state) => state.selectAsset);

  const [zoneFilter, setZoneFilter] = useState<ZoneId | ''>('');
  const [minSeverity, setMinSeverity] = useState<number>(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [statusState, setStatusState] = useState<{
    loading: boolean;
    errorMsg: string | null;
  }>({ loading: false, errorMsg: null });

  const triggerReload = useCallback(() => {
    setStatusState({ loading: true, errorMsg: null });
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    let cancelled = false;

    void Promise.all([
      fetchSpatialAnomalies({ zone: zoneFilter, minSeverity, limit: 25 }),
      fetchH3Summary(zoneFilter, minSeverity),
    ])
      .then(([page, h3]) => {
        if (!cancelled) {
          setSpatialAnomalies(page.items, page.total, h3);
          setStatusState({ loading: false, errorMsg: null });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatusState({
            loading: false,
            errorMsg:
              'Backend Go telemetri belum aktif di localhost:8080. Jalankan server Go untuk query spasial PostGIS/H3.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, zoneFilter, minSeverity, refreshKey, setSpatialAnomalies]);

  const { loading, errorMsg } = statusState;

  if (!isOpen) {
    return null;
  }

  return (
    <aside
      aria-label="Panel log anomali spasial"
      className="pointer-events-auto fixed inset-x-3 bottom-[4.75rem] z-20 max-h-[56dvh] overflow-y-auto rounded-lg border border-[#243040] bg-[#121820]/96 p-4 shadow-2xl thin-scroll sm:inset-x-auto sm:left-4 sm:top-20 sm:bottom-auto sm:max-h-[calc(100dvh-10.5rem)] sm:w-[352px]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#243040] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#E5A00D]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#EDF2F7]">Anomali Spasial &amp; H3</h2>
            <span className="font-mono-num rounded border border-[#243040] bg-[#0B0F14] px-1.5 py-0.5 text-[11px] text-[#E5A00D]">
              {anomaliesTotal}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#94A3B8]">
            {connectionMode === 'live'
              ? 'Tersinkronisasi real-time dengan Go Telemetry Backbone'
              : 'Mode offline — hubungkan backend Go untuk data spasial'}
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={triggerReload}
            aria-label="Muat ulang daftar anomali"
            className="inline-flex h-11 w-11 items-center justify-center rounded border border-[#243040] bg-[#18212C] text-[#94A3B8] hover:border-[#3A4D66] hover:text-[#EDF2F7] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setAnomaliesPanelOpen(false)}
            aria-label="Tutup panel anomali"
            className="inline-flex h-11 w-11 items-center justify-center rounded border border-[#243040] bg-[#18212C] text-[#94A3B8] hover:border-[#3A4D66] hover:text-[#EDF2F7] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="anomaly-zone-filter" className="block text-[11px] text-[#94A3B8]">
            Filter Zona
          </label>
          <select
            id="anomaly-zone-filter"
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value as ZoneId | '')}
            className="mt-1 h-10 w-full rounded border border-[#243040] bg-[#0B0F14] px-2 text-xs text-[#EDF2F7] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
          >
            <option value="">Semua Zona</option>
            {MILL_ZONES.map((z) => (
              <option key={z.id} value={z.id}>
                {z.shortLabel}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="anomaly-sev-filter" className="block text-[11px] text-[#94A3B8]">
            Min. Keparahan
          </label>
          <select
            id="anomaly-sev-filter"
            value={String(minSeverity)}
            onChange={(e) => setMinSeverity(Number(e.target.value))}
            className="mt-1 h-10 w-full rounded border border-[#243040] bg-[#0B0F14] px-2 text-xs text-[#EDF2F7] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
          >
            <option value="0">Semua (≥ 0.0)</option>
            <option value="0.5">Sedang (≥ 0.5)</option>
            <option value="0.7">Kritis (≥ 0.7)</option>
          </select>
        </div>
      </div>

      {/* H3 Spatial Index Summary Strip */}
      {h3Summary.length > 0 && !errorMsg && (
        <div className="mt-3 rounded border border-[#243040] bg-[#0B0F14] p-2.5">
          <div className="text-[11px] font-medium text-[#94A3B8]">
            Agregasi Sel H3 Aktif ({h3Summary.length} sel)
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {h3Summary.slice(0, 4).map((bucket) => (
              <span
                key={bucket.h3_index}
                className="font-mono-num inline-flex items-center gap-1 rounded border border-[#243040] bg-[#121820] px-2 py-0.5 text-[10px] text-[#EDF2F7]"
              >
                <span className="text-[#94A3B8]">{bucket.h3_index.slice(0, 9)}…</span>
                <span className="font-semibold text-[#E5A00D]">{bucket.count}×</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* States: Loading / Error / Empty / Success */}
      <div className="mt-3 space-y-2">
        {loading && (
          <div
            role="status"
            className="rounded border border-[#243040] bg-[#0B0F14] px-3 py-6 text-center text-xs text-[#94A3B8]"
          >
            Memuat data anomali spasial…
          </div>
        )}

        {!loading && errorMsg && (
          <div
            role="alert"
            className="rounded border border-[#E5484D]/40 bg-[#E5484D]/10 p-3 text-xs text-[#EDF2F7]"
          >
            <p className="leading-relaxed text-[#EDF2F7]">{errorMsg}</p>
            <button
              type="button"
              onClick={triggerReload}
              className="mt-2.5 inline-flex h-9 items-center gap-1.5 rounded bg-[#E5A00D] px-3 text-xs font-semibold text-[#0B0F14] hover:bg-[#F0AF22]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Coba hubungkan ulang
            </button>
          </div>
        )}

        {!loading && !errorMsg && anomalies.length === 0 && (
          <div className="rounded border border-[#243040] bg-[#0B0F14] px-3 py-6 text-center text-xs text-[#94A3B8]">
            Tidak ada anomali aktif pada filter zona dan keparahan ini.
          </div>
        )}

        {!loading &&
          !errorMsg &&
          anomalies.map((item) => {
            const isCritical = item.severity >= 0.7;
            const zoneInfo = ZONE_MAP[item.zone];
            return (
              <div
                key={item.id}
                className="rounded border border-[#243040] bg-[#0B0F14] p-3 transition-colors hover:border-[#3A4D66]"
              >
                <button
                  type="button"
                  onClick={() => selectAsset(item.asset_id)}
                  className="w-full text-left focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-[#EDF2F7]">
                      {item.asset_name}
                    </span>
                    <span
                      className={`font-mono-num shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                        isCritical
                          ? 'border-[#E5484D]/50 bg-[#E5484D]/15 text-[#E5484D]'
                          : 'border-[#E5A00D]/40 bg-[#E5A00D]/15 text-[#E5A00D]'
                      }`}
                    >
                      SEV {item.severity.toFixed(2)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-snug text-[#94A3B8]">{item.message}</p>
                </button>
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#1A2431] pt-2 text-[10px] text-[#94A3B8]">
                  <span className="inline-flex min-w-0 items-center gap-1 truncate">
                    <MapPin className="h-3 w-3 shrink-0 text-[#E5A00D]" aria-hidden="true" />
                    <span className="truncate">
                      {zoneInfo?.shortLabel ?? item.zone} · {item.anomaly_type}
                    </span>
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono-num">{formatRelativeTime(item.detected_at)}</span>
                    <button
                      type="button"
                      onClick={() => void resolveAnomaly(item.id)}
                      aria-label={`Selesaikan anomali ${item.anomaly_type}`}
                      className="inline-flex h-7 items-center gap-1 rounded border border-[#2BB673]/40 bg-[#2BB673]/10 px-2 text-[10px] font-semibold text-[#2BB673] transition-colors hover:bg-[#2BB673]/20 focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
                    >
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      <span>Selesai</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
      </div>
    </aside>
  );
}
