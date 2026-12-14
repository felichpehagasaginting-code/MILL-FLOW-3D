import { RotateCcw, ScanEye, SlidersHorizontal, Truck, X } from 'lucide-react';
import { ASSET_MAP, ZONE_MAP } from '../../domain/millAssets';
import { useMillStore } from '../../store/useMillStore';
import type { OperationalStatus } from '../../types/mill';
import { formatFixed, formatPercent, formatTons } from '../../utils/format';

function StatusBadge({ status }: { status: OperationalStatus }) {
  const styles: Record<OperationalStatus, string> = {
    OPTIMAL: 'border-[#2BB673]/40 bg-[#2BB673]/15 text-[#2BB673]',
    WARNING: 'border-[#E5A00D]/40 bg-[#E5A00D]/15 text-[#E5A00D]',
    CRITICAL: 'border-[#E5484D]/50 bg-[#E5484D]/15 text-[#E5484D]',
  };
  const labels: Record<OperationalStatus, string> = {
    OPTIMAL: 'Optimal',
    WARNING: 'Perlu Pantauan',
    CRITICAL: 'Kritis',
  };

  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

function PressureSparkline({ values }: { values: number[] }) {
  if (values.length < 2) {
    return null;
  }
  const width = 288;
  const height = 64;
  const maxVal = 3.2;

  const points = values
    .map((val, idx) => {
      const x = (idx / (values.length - 1)) * width;
      const y = height - (Math.min(maxVal, Math.max(0, val)) / maxVal) * (height - 8) - 4;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const targetY = height - (2.9 / maxVal) * (height - 8) - 4;

  return (
    <div className="rounded border border-[#243040] bg-[#0B0F14] p-2.5">
      <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#94A3B8]">
        <span>Kurva Tekanan Sterilizer (bar)</span>
        <span className="font-mono-num text-[#E5A00D]">Target 2.8–3.0</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-16 w-full"
        role="img"
        aria-label="Grafik tekanan sterilizer real-time"
      >
        <line
          x1="0"
          y1={targetY}
          x2={width}
          y2={targetY}
          stroke="#243040"
          strokeDasharray="4 3"
          strokeWidth="1"
        />
        <polyline
          fill="none"
          stroke="#E5A00D"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={points}
        />
      </svg>
    </div>
  );
}

export function AssetInspector() {
  const selectedAssetId = useMillStore((state) => state.selectedAssetId);
  const telemetry = useMillStore((state) =>
    selectedAssetId ? state.tick.assets[selectedAssetId] : undefined,
  );
  const sterilizerHistory = useMillStore((state) => state.sterilizerHistory);
  const truckStatus = useMillStore((state) => state.truckStatus);
  const isXray = useMillStore((state) =>
    selectedAssetId ? Boolean(state.xrayTankIds[selectedAssetId]) : false,
  );
  const tankOverride = useMillStore((state) =>
    selectedAssetId ? state.tankOverrides[selectedAssetId] : undefined,
  );

  const selectAsset = useMillStore((state) => state.selectAsset);
  const toggleTankXray = useMillStore((state) => state.toggleTankXray);
  const setTankOverride = useMillStore((state) => state.setTankOverride);
  const clearTankOverride = useMillStore((state) => state.clearTankOverride);
  const jumpTruckStage = useMillStore((state) => state.jumpTruckStage);

  if (!selectedAssetId) {
    return null;
  }

  const asset = ASSET_MAP[selectedAssetId];
  if (!asset || !telemetry) {
    return null;
  }

  const zone = ZONE_MAP[asset.zone];
  const hasOverride = Boolean(
    tankOverride?.level_pct !== undefined || tankOverride?.temp_c !== undefined,
  );

  return (
    <aside
      aria-label={`Inspektor aset ${asset.name}`}
      className="pointer-events-auto fixed inset-x-3 bottom-[4.75rem] z-20 max-h-[54dvh] overflow-y-auto rounded-lg border border-[#243040] bg-[#121820]/96 p-4 shadow-2xl thin-scroll sm:inset-x-auto sm:right-4 sm:top-20 sm:bottom-auto sm:max-h-[calc(100dvh-10.5rem)] sm:w-[348px]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[#243040] pb-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono-num text-[11px] text-[#94A3B8]">
              {zone.shortLabel} · {asset.asset_id}
            </span>
            <StatusBadge status={telemetry.status} />
          </div>
          <h2 className="mt-1 text-base font-semibold text-[#EDF2F7]">{asset.name}</h2>
        </div>

        <button
          type="button"
          onClick={() => selectAsset(null)}
          aria-label="Tutup panel inspektor"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border border-[#243040] bg-[#18212C] text-[#94A3B8] transition-colors hover:border-[#3A4D66] hover:text-[#EDF2F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-[#94A3B8]">{asset.description}</p>

      {/* Telemetry key-value grid */}
      <dl className="mt-4 grid grid-cols-2 gap-2">
        {telemetry.pressure_bar !== undefined && (
          <div className="rounded border border-[#243040] bg-[#0B0F14] p-2.5">
            <dt className="text-[11px] text-[#94A3B8]">Tekanan</dt>
            <dd className="font-mono-num mt-0.5 text-base font-semibold text-[#EDF2F7]">
              {formatFixed(telemetry.pressure_bar, 2)}{' '}
              <span className="text-xs font-normal text-[#94A3B8]">bar</span>
            </dd>
          </div>
        )}

        {telemetry.temp_c !== undefined && (
          <div className="rounded border border-[#243040] bg-[#0B0F14] p-2.5">
            <dt className="text-[11px] text-[#94A3B8]">Suhu</dt>
            <dd
              className={`font-mono-num mt-0.5 text-base font-semibold ${
                telemetry.status === 'CRITICAL'
                  ? 'text-[#E5484D]'
                  : telemetry.status === 'WARNING'
                    ? 'text-[#E5A00D]'
                    : 'text-[#EDF2F7]'
              }`}
            >
              {formatFixed(telemetry.temp_c, 1)}{' '}
              <span className="text-xs font-normal text-[#94A3B8]">°C</span>
            </dd>
          </div>
        )}

        {telemetry.level_pct !== undefined && (
          <div className="rounded border border-[#243040] bg-[#0B0F14] p-2.5">
            <dt className="text-[11px] text-[#94A3B8]">Level Isi</dt>
            <dd className="font-mono-num mt-0.5 text-base font-semibold text-[#E5A00D]">
              {formatPercent(telemetry.level_pct, 1)}
            </dd>
          </div>
        )}

        {telemetry.tons !== undefined && (
          <div className="rounded border border-[#243040] bg-[#0B0F14] p-2.5">
            <dt className="text-[11px] text-[#94A3B8]">Estimasi Tonase</dt>
            <dd className="font-mono-num mt-0.5 text-base font-semibold text-[#EDF2F7]">
              {formatTons(telemetry.tons)}{' '}
              <span className="text-xs font-normal text-[#94A3B8]">t</span>
            </dd>
          </div>
        )}

        {telemetry.ffa_pct !== undefined && (
          <div className="rounded border border-[#243040] bg-[#0B0F14] p-2.5">
            <dt className="text-[11px] text-[#94A3B8]">Kadar FFA</dt>
            <dd className="font-mono-num mt-0.5 text-base font-semibold text-[#EDF2F7]">
              {formatFixed(telemetry.ffa_pct, 2)}
              <span className="text-xs font-normal text-[#94A3B8]">%</span>
            </dd>
          </div>
        )}

        {telemetry.moisture_pct !== undefined && (
          <div className="rounded border border-[#243040] bg-[#0B0F14] p-2.5">
            <dt className="text-[11px] text-[#94A3B8]">Kadar Air</dt>
            <dd className="font-mono-num mt-0.5 text-base font-semibold text-[#EDF2F7]">
              {formatFixed(telemetry.moisture_pct, 2)}
              <span className="text-xs font-normal text-[#94A3B8]">%</span>
            </dd>
          </div>
        )}

        {telemetry.rpm !== undefined && (
          <div className="rounded border border-[#243040] bg-[#0B0F14] p-2.5">
            <dt className="text-[11px] text-[#94A3B8]">Putaran</dt>
            <dd className="font-mono-num mt-0.5 text-base font-semibold text-[#EDF2F7]">
              {formatFixed(telemetry.rpm, 1)}{' '}
              <span className="text-xs font-normal text-[#94A3B8]">RPM</span>
            </dd>
          </div>
        )}

        {telemetry.flow_rate !== undefined && (
          <div className="rounded border border-[#243040] bg-[#0B0F14] p-2.5">
            <dt className="text-[11px] text-[#94A3B8]">Laju Aliran</dt>
            <dd className="font-mono-num mt-0.5 text-base font-semibold text-[#EDF2F7]">
              {formatFixed(telemetry.flow_rate, 2)}{' '}
              <span className="text-xs font-normal text-[#94A3B8]">t/jam</span>
            </dd>
          </div>
        )}

        {telemetry.throughput_tph !== undefined && (
          <div className="rounded border border-[#243040] bg-[#0B0F14] p-2.5">
            <dt className="text-[11px] text-[#94A3B8]">Throughput TBS</dt>
            <dd className="font-mono-num mt-0.5 text-base font-semibold text-[#EDF2F7]">
              {formatFixed(telemetry.throughput_tph, 1)}{' '}
              <span className="text-xs font-normal text-[#94A3B8]">t/jam</span>
            </dd>
          </div>
        )}

        {telemetry.queue_trucks !== undefined && (
          <div className="rounded border border-[#243040] bg-[#0B0F14] p-2.5">
            <dt className="text-[11px] text-[#94A3B8]">Antrean Truk</dt>
            <dd className="font-mono-num mt-0.5 text-base font-semibold text-[#EDF2F7]">
              {telemetry.queue_trucks}{' '}
              <span className="text-xs font-normal text-[#94A3B8]">unit</span>
            </dd>
          </div>
        )}

        {telemetry.unripe_pct !== undefined && (
          <div className="rounded border border-[#243040] bg-[#0B0F14] p-2.5">
            <dt className="text-[11px] text-[#94A3B8]">Fraksi Mentah</dt>
            <dd className="font-mono-num mt-0.5 text-base font-semibold text-[#2BB673]">
              {formatFixed(telemetry.unripe_pct, 1)}
              <span className="text-xs font-normal text-[#94A3B8]">%</span>
            </dd>
          </div>
        )}

        {telemetry.oer_loss_pct !== undefined && (
          <div className="rounded border border-[#243040] bg-[#0B0F14] p-2.5">
            <dt className="text-[11px] text-[#94A3B8]">Oil Losses</dt>
            <dd className="font-mono-num mt-0.5 text-base font-semibold text-[#E5A00D]">
              {formatFixed(telemetry.oer_loss_pct, 2)}
              <span className="text-xs font-normal text-[#94A3B8]">%</span>
            </dd>
          </div>
        )}
      </dl>

      {/* Live FFB Truck Weighing & Dumping Status for Zone 1 assets */}
      {(asset.asset_type === 'WEIGHBRIDGE' || asset.asset_type === 'LOADING_RAMP') && (
        <div className="mt-3 space-y-2 rounded-md border border-[#243040] bg-[#0B0F14] p-3">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#EDF2F7]">
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-[#E5A00D]" aria-hidden="true" />
              <span>Aktivitas Truk TBS Live</span>
            </span>
            <span className="font-mono-num text-[11px] text-[#94A3B8]">
              Ritase #{truckStatus.completedLoads + 1}
            </span>
          </div>
          <p className="text-xs text-[#E5A00D]">{truckStatus.phaseLabel}</p>
          <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
            <div className="rounded border border-[#243040] bg-[#121820] px-2.5 py-1.5">
              <div className="text-[10px] text-[#94A3B8]">Bobot Timbangan</div>
              <div className="font-mono-num font-semibold text-[#EDF2F7]">
                {formatFixed(truckStatus.weighbridgeTons, 1)} t
              </div>
            </div>
            <div className="rounded border border-[#243040] bg-[#121820] px-2.5 py-1.5">
              <div className="text-[10px] text-[#94A3B8]">Muatan Terakhir</div>
              <div className="font-mono-num font-semibold text-[#2BB673]">
                {formatFixed(truckStatus.lastWeighedTons, 1)} t
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => jumpTruckStage('WEIGHING')}
              className="h-9 rounded border border-[#243040] bg-[#18212C] px-2 text-[11px] font-medium text-[#EDF2F7] transition-colors hover:border-[#E5A00D] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
            >
              Lihat Menimbang
            </button>
            <button
              type="button"
              onClick={() => jumpTruckStage('DUMPING')}
              className="h-9 rounded border border-[#243040] bg-[#18212C] px-2 text-[11px] font-medium text-[#EDF2F7] transition-colors hover:border-[#E5A00D] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
            >
              Lihat Bongkar TBS
            </button>
          </div>
        </div>
      )}

      {/* Sterilizer live triple-peak phase & sparkline */}
      {asset.asset_type === 'STERILIZER' && (
        <div className="mt-3 space-y-2">
          {telemetry.cycle_phase && (
            <div className="rounded border border-[#243040] bg-[#0B0F14] px-3 py-2 text-xs text-[#EDF2F7]">
              <span className="text-[#94A3B8]">Fase Siklus: </span>
              <span className="font-medium text-[#E5A00D]">{telemetry.cycle_phase}</span>
            </div>
          )}
          <PressureSparkline values={sterilizerHistory} />
        </div>
      )}

      {/* Signature Element: X-Ray Volumetric CPO Tank controls */}
      {asset.supportsXray && (
        <div className="mt-4 space-y-3 rounded-md border border-[#E5A00D]/40 bg-[#0B0F14] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#EDF2F7]">
              <ScanEye className="h-4 w-4 text-[#E5A00D]" aria-hidden="true" />
              <span>Mode X-Ray Volumetrik</span>
            </div>
            <kbd className="rounded border border-[#243040] bg-[#121820] px-1.5 py-0.5 font-mono-num text-[10px] text-[#94A3B8]">
              X
            </kbd>
          </div>

          <button
            type="button"
            onClick={() => toggleTankXray(asset.asset_id)}
            aria-pressed={isXray}
            className={`flex h-11 w-full items-center justify-center gap-2 rounded text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
              isXray
                ? 'bg-[#E5A00D] text-[#0B0F14] hover:bg-[#F0AF22]'
                : 'border border-[#243040] bg-[#18212C] text-[#EDF2F7] hover:border-[#E5A00D]'
            }`}
          >
            <ScanEye className="h-4 w-4" aria-hidden="true" />
            <span>{isXray ? 'Matikan X-Ray Tangki' : 'Aktifkan X-Ray Tangki'}</span>
          </button>

          {/* Interactive demo calibration sliders */}
          <div className="space-y-3 border-t border-[#243040] pt-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#94A3B8]">
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Uji Reaksi Shader (Simulasi)
              </span>
              {hasOverride && (
                <button
                  type="button"
                  onClick={() => clearTankOverride(asset.asset_id)}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#E5A00D] hover:bg-[#18212C] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Kembali ke live
                </button>
              )}
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="tank-level-slider" className="text-[#94A3B8]">
                  Level Cairan CPO
                </label>
                <span className="font-mono-num text-[#EDF2F7]">
                  {formatPercent(telemetry.level_pct, 0)}
                </span>
              </div>
              <input
                id="tank-level-slider"
                type="range"
                min={5}
                max={96}
                step={1}
                value={Math.round((telemetry.level_pct ?? 0.7) * 100)}
                onChange={(event) =>
                  setTankOverride(asset.asset_id, {
                    level_pct: Number(event.target.value) / 100,
                  })
                }
                className="mt-1.5 h-2 w-full cursor-pointer accent-[#E5A00D]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="tank-temp-slider" className="text-[#94A3B8]">
                  Suhu Heating Coil
                </label>
                <span
                  className={`font-mono-num ${
                    (telemetry.temp_c ?? 50) >= 65
                      ? 'font-semibold text-[#E5484D]'
                      : 'text-[#EDF2F7]'
                  }`}
                >
                  {formatFixed(telemetry.temp_c, 1)} °C
                </span>
              </div>
              <input
                id="tank-temp-slider"
                type="range"
                min={40}
                max={74}
                step={0.5}
                value={telemetry.temp_c ?? 52}
                onChange={(event) =>
                  setTankOverride(asset.asset_id, {
                    temp_c: Number(event.target.value),
                  })
                }
                className="mt-1.5 h-2 w-full cursor-pointer accent-[#E5A00D]"
              />
              <div className="mt-1 flex justify-between text-[10px] text-[#94A3B8]">
                <span>Optimal 45–55°C</span>
                <span className="text-[#E5484D]">Overheat &gt;65°C</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
