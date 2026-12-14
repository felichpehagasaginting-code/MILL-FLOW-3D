import { useEffect } from 'react';
import { BarChart3, Download, History, Printer, RotateCcw, X } from 'lucide-react';
import { fetchTelemetryHistory } from '../../services/telemetryClient';
import { useMillStore } from '../../store/useMillStore';
import { downloadShiftCsv, openPrintableShiftReport } from '../../utils/reportExport';

interface MiniAreaChartProps {
  title: string;
  unit: string;
  color: string;
  values: number[];
  highlightIndex: number | null;
  decimals?: number;
}

function MiniAreaChart({
  title,
  unit,
  color,
  values,
  highlightIndex,
  decimals = 1,
}: MiniAreaChartProps) {
  if (values.length < 2) {
    return null;
  }
  const width = 300;
  const height = 56;
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(0.1, maxVal - minVal);
  const padMin = minVal - span * 0.12;
  const padSpan = span * 1.24;

  const coords = values.map((v, idx) => {
    const x = (idx / (values.length - 1)) * width;
    const y = height - ((v - padMin) / padSpan) * (height - 8) - 4;
    return { x, y };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPoints = `0,${height} ${polyline} ${width},${height}`;
  const activeIdx =
    highlightIndex !== null && highlightIndex >= 0 && highlightIndex < values.length
      ? highlightIndex
      : values.length - 1;
  const activeVal = values[activeIdx] ?? 0;
  const activeCoord = coords[activeIdx];

  return (
    <div className="rounded border border-[#243040] bg-[#0B0F14] p-2.5">
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="text-[#94A3B8]">{title}</span>
        <span className="font-mono-num font-semibold text-[#EDF2F7]">
          {activeVal.toFixed(decimals)} <span className="font-normal text-[#94A3B8]">{unit}</span>
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-14 w-full"
        role="img"
        aria-label={`Grafik tren ${title}`}
      >
        <polygon points={areaPoints} fill={color} fillOpacity={0.14} />
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={polyline}
        />
        {activeCoord && (
          <>
            <line
              x1={activeCoord.x}
              y1="0"
              x2={activeCoord.x}
              y2={height}
              stroke="#94A3B8"
              strokeDasharray="2 2"
              strokeWidth="1"
            />
            <circle cx={activeCoord.x} cy={activeCoord.y} r="3.5" fill={color} />
          </>
        )}
      </svg>
    </div>
  );
}

export function ShiftAnalyticsDrawer() {
  const isOpen = useMillStore((state) => state.analyticsPanelOpen);
  const connectionMode = useMillStore((state) => state.connectionMode);
  const history = useMillStore((state) => state.telemetryHistory);
  const anomalies = useMillStore((state) => state.anomalies);
  const replayIndex = useMillStore((state) => state.replayIndex);

  const setAnalyticsPanelOpen = useMillStore((state) => state.setAnalyticsPanelOpen);
  const setTelemetryHistory = useMillStore((state) => state.setTelemetryHistory);
  const setReplayIndex = useMillStore((state) => state.setReplayIndex);
  const exitReplayMode = useMillStore((state) => state.exitReplayMode);

  useEffect(() => {
    if (!isOpen || connectionMode !== 'live') {
      return;
    }
    let cancelled = false;
    void fetchTelemetryHistory(30, 120)
      .then((items) => {
        if (!cancelled && items.length >= 2) {
          setTelemetryHistory(items);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, connectionMode, setTelemetryHistory]);

  if (!isOpen) {
    return null;
  }

  const isReplaying = replayIndex !== null;
  const activeIdx = isReplaying
    ? Math.min(replayIndex, Math.max(0, history.length - 1))
    : Math.max(0, history.length - 1);
  const activeSample = history[activeIdx];
  const activeTimeLabel = activeSample
    ? new Date(activeSample.timestamp).toLocaleTimeString('id-ID')
    : '--:--:--';

  return (
    <aside
      aria-label="Analitik Shift dan Time-Travel Replay"
      className="pointer-events-auto fixed inset-x-3 bottom-[4.75rem] z-20 max-h-[62dvh] overflow-y-auto rounded-lg border border-[#243040] bg-[#121820]/98 p-4 shadow-2xl thin-scroll sm:inset-x-auto sm:left-4 sm:top-20 sm:bottom-auto sm:max-h-[calc(100dvh-10.5rem)] sm:w-[372px]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#243040] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#E5A00D]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#EDF2F7]">Analitik Shift &amp; Replay</h2>
            <kbd className="rounded border border-[#243040] bg-[#0B0F14] px-1.5 py-0.5 font-mono-num text-[10px] text-[#94A3B8]">
              L
            </kbd>
          </div>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Historian {history.length} sampel · geser waktu untuk replay 3D
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            exitReplayMode();
            setAnalyticsPanelOpen(false);
          }}
          aria-label="Tutup panel analitik shift"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border border-[#243040] bg-[#18212C] text-[#94A3B8] hover:border-[#3A4D66] hover:text-[#EDF2F7]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Time-Travel Replay Scrubber */}
      <div
        className={`mt-3 rounded border p-2.5 ${
          isReplaying
            ? 'border-[#E5A00D]/70 bg-[#E5A00D]/10'
            : 'border-[#243040] bg-[#0B0F14]'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#EDF2F7]">
            <History className="h-3.5 w-3.5 text-[#E5A00D]" aria-hidden="true" />
            <span>{isReplaying ? 'MODE REPLAY 3D' : 'Time-Travel Replay'}</span>
          </span>
          <span className="font-mono-num text-[11px] text-[#E5A00D]">{activeTimeLabel}</span>
        </div>
        <input
          type="range"
          aria-label="Slider Time-Travel Replay telemetri 3D"
          min={0}
          max={Math.max(0, history.length - 1)}
          value={activeIdx}
          disabled={history.length < 2}
          onChange={(e) => {
            const idx = Number(e.target.value);
            if (idx >= history.length - 1) {
              exitReplayMode();
            } else {
              setReplayIndex(idx);
            }
          }}
          className="mt-2 h-2 w-full cursor-pointer accent-[#E5A00D]"
        />
        <div className="mt-1 flex items-center justify-between text-[10px] text-[#94A3B8]">
          <span>Riwayat Awal</span>
          {isReplaying ? (
            <button
              type="button"
              onClick={exitReplayMode}
              className="inline-flex items-center gap-1 font-semibold text-[#2BB673] hover:underline"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Kembali ke Live
            </button>
          ) : (
            <span className="font-semibold text-[#2BB673]">● LIVE</span>
          )}
        </div>
      </div>

      {/* 4 Multi-Metric Trend Charts */}
      <div className="mt-3 space-y-2">
        <MiniAreaChart
          title="TBS Masuk"
          unit="t/jam"
          color="#7CC4FA"
          values={history.map((h) => h.global_metrics.tbs_intake_tph)}
          highlightIndex={isReplaying ? activeIdx : null}
          decimals={1}
        />
        <MiniAreaChart
          title="Estimasi OER"
          unit="%"
          color="#2BB673"
          values={history.map((h) => h.global_metrics.estimated_oer_pct)}
          highlightIndex={isReplaying ? activeIdx : null}
          decimals={2}
        />
        <MiniAreaChart
          title="Total Stok CPO"
          unit="t"
          color="#E5A00D"
          values={history.map((h) => h.global_metrics.total_cpo_stock_tons)}
          highlightIndex={isReplaying ? activeIdx : null}
          decimals={1}
        />
        <MiniAreaChart
          title="Suhu Tangki CPO #2"
          unit="°C"
          color="#E5484D"
          values={history.map((h) => h.tank_2_temp_c)}
          highlightIndex={isReplaying ? activeIdx : null}
          decimals={1}
        />
      </div>

      {/* Export Controls: CSV & Printable Shift PDF */}
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#243040] pt-3">
        <button
          type="button"
          onClick={() => downloadShiftCsv(history)}
          disabled={history.length === 0}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded bg-[#E5A00D] px-3 text-xs font-semibold text-[#0B0F14] transition-colors hover:bg-[#F0AF22] disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Export CSV</span>
        </button>
        <button
          type="button"
          onClick={() => openPrintableShiftReport(history, anomalies)}
          disabled={history.length === 0}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded border border-[#243040] bg-[#18212C] px-3 text-xs font-semibold text-[#EDF2F7] transition-colors hover:border-[#E5A00D] disabled:opacity-50"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Cetak / PDF</span>
        </button>
      </div>
    </aside>
  );
}
