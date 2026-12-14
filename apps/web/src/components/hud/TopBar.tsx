import { useRef } from 'react';
import {
  AlertTriangle,
  Camera,
  Moon,
  Pause,
  Play,
  RotateCcw,
  ScanEye,
  Sliders,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CPO_TANK_IDS } from '../../domain/millAssets';
import { useMillStore } from '../../store/useMillStore';
import { formatFixed, formatTons } from '../../utils/format';

export function TopBar() {
  const globalMetrics = useMillStore((state) => state.tick.global_metrics);
  const isPaused = useMillStore((state) => state.isPaused);
  const lightingMode = useMillStore((state) => state.lightingMode);
  const connectionMode = useMillStore((state) => state.connectionMode);
  const anomaliesTotal = useMillStore((state) => state.anomaliesTotal);
  const anomaliesPanelOpen = useMillStore((state) => state.anomaliesPanelOpen);
  const visionPipOpen = useMillStore((state) => state.visionPipOpen);
  const graphicsPanelOpen = useMillStore((state) => state.graphicsPanelOpen);
  const audioEnabled = useMillStore((state) => state.audioEnabled);
  const xrayTankIds = useMillStore((state) => state.xrayTankIds);

  const togglePause = useMillStore((state) => state.togglePause);
  const toggleLightingMode = useMillStore((state) => state.toggleLightingMode);
  const toggleAnomaliesPanel = useMillStore((state) => state.toggleAnomaliesPanel);
  const toggleVisionPip = useMillStore((state) => state.toggleVisionPip);
  const toggleChaosPanel = useMillStore((state) => state.toggleChaosPanel);
  const toggleGraphicsPanel = useMillStore((state) => state.toggleGraphicsPanel);
  const toggleAudioEnabled = useMillStore((state) => state.toggleAudioEnabled);
  const setAllTanksXray = useMillStore((state) => state.setAllTanksXray);
  const selectView = useMillStore((state) => state.selectView);
  const resetOverview = useMillStore((state) => state.resetOverview);

  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Triple-tap on MF badge opens hidden Chaos Panel on touch devices without keyboard
  const handleSecretBrandTap = () => {
    tapCountRef.current += 1;
    if (tapTimerRef.current) {
      clearTimeout(tapTimerRef.current);
    }
    if (tapCountRef.current >= 3) {
      tapCountRef.current = 0;
      toggleChaosPanel();
      return;
    }
    tapTimerRef.current = setTimeout(() => {
      tapCountRef.current = 0;
    }, 650);
  };

  const anyXrayActive = CPO_TANK_IDS.some((id) => Boolean(xrayTankIds[id]));
  const isNight = lightingMode === 'night';

  const statusLabel = isPaused
    ? 'Dijeda'
    : connectionMode === 'live'
      ? 'Go Live WS'
      : connectionMode === 'connecting'
        ? 'Menghubungkan…'
        : 'Simulasi Lokal';

  const statusDotClass = isPaused
    ? 'bg-[#E5A00D]'
    : connectionMode === 'live'
      ? 'bg-[#2BB673]'
      : connectionMode === 'connecting'
        ? 'bg-[#E5A00D]'
        : 'bg-[#7CC4FA]';

  const handleToggleAllXray = () => {
    const nextEnabled = !anyXrayActive;
    setAllTanksXray(nextEnabled);
    if (nextEnabled) {
      selectView('ZONA_4_HILIR');
    }
  };

  return (
    <header className="safe-top pointer-events-none fixed inset-x-0 top-0 z-20 px-3 pb-2 sm:px-4">
      <div className="pointer-events-auto mx-auto flex max-w-[1440px] flex-col gap-2 rounded-lg border border-[#243040] bg-[#121820]/95 px-3 py-2 shadow-lg md:flex-row md:items-center md:justify-between md:gap-3 md:px-4">
        {/* Brand & simulator/WS status */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={handleSecretBrandTap}
              aria-label="MILL-FLOW 3D"
              title="MILL-FLOW 3D (Ctrl+Shift+C untuk Chaos Mode)"
              className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[#E5A00D]/50 bg-[#E5A00D]/15 font-mono-num text-xs font-bold text-[#E5A00D] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
            >
              MF
              <span
                className={`absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full ring-2 ring-[#121820] sm:hidden ${statusDotClass}`}
              />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="whitespace-nowrap text-sm font-semibold tracking-tight text-[#EDF2F7] sm:text-base">
                  MILL-FLOW 3D
                </h1>
                <span
                  title={statusLabel}
                  className="hidden shrink-0 items-center gap-1.5 rounded border border-[#243040] bg-[#0B0F14] px-2 py-0.5 text-[11px] font-medium text-[#94A3B8] sm:inline-flex"
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`} />
                  <span>{statusLabel}</span>
                </span>
              </div>
              <p className="hidden text-xs text-[#94A3B8] xl:block">
                Spatial Digital Twin Pabrik Kelapa Sawit — Hulu ke Hilir
              </p>
            </div>
          </div>

          {/* Mobile quick actions (all >=44px touch targets) */}
          <div className="flex shrink-0 items-center gap-1 md:hidden">
            <button
              type="button"
              onClick={toggleAnomaliesPanel}
              aria-pressed={anomaliesPanelOpen}
              aria-label="Buka panel anomali spasial"
              className={`relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
                anomaliesPanelOpen
                  ? 'border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                  : 'border-[#243040] bg-[#18212C] text-[#EDF2F7]'
              }`}
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              {anomaliesTotal > 0 && (
                <span className="font-mono-num absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E5484D] px-1 text-[9px] font-bold text-white">
                  {anomaliesTotal}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={toggleLightingMode}
              aria-pressed={!isNight}
              aria-label={isNight ? 'Ganti ke mode siang hari' : 'Ganti ke mode malam hari'}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border border-[#243040] bg-[#18212C] text-[#EDF2F7] transition-colors hover:border-[#3A4D66] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D]"
            >
              {isNight ? (
                <Moon className="h-4 w-4 text-[#7CC4FA]" aria-hidden="true" />
              ) : (
                <Sun className="h-4 w-4 text-[#E5A00D]" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={handleToggleAllXray}
              aria-pressed={anyXrayActive}
              aria-label={anyXrayActive ? 'Matikan X-Ray semua tangki' : 'Aktifkan X-Ray semua tangki'}
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
                anyXrayActive
                  ? 'border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                  : 'border-[#243040] bg-[#18212C] text-[#EDF2F7] hover:border-[#3A4D66]'
              }`}
            >
              <ScanEye className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={togglePause}
              aria-label={isPaused ? 'Lanjutkan simulasi' : 'Jeda simulasi'}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border border-[#243040] bg-[#18212C] text-[#EDF2F7] transition-colors hover:border-[#3A4D66] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D]"
            >
              {isPaused ? (
                <Play className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Pause className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Global telemetry strip (3 metrics from PRD/SPEC) */}
        <dl
          aria-label="Metrik global pabrik"
          className="grid grid-cols-3 divide-x divide-[#243040] rounded border border-[#243040] bg-[#0B0F14] md:min-w-[360px]"
        >
          <div className="px-2.5 py-1.5 sm:px-3">
            <dt className="truncate text-[11px] text-[#94A3B8]">TBS Masuk</dt>
            <dd className="font-mono-num text-sm font-semibold text-[#EDF2F7] sm:text-base">
              {formatFixed(globalMetrics.tbs_intake_tph, 1)}{' '}
              <span className="text-[11px] font-normal text-[#94A3B8]">t/jam</span>
            </dd>
          </div>
          <div className="px-2.5 py-1.5 sm:px-3">
            <dt className="truncate text-[11px] text-[#94A3B8]">Estimasi OER</dt>
            <dd className="font-mono-num text-sm font-semibold text-[#2BB673] sm:text-base">
              {formatFixed(globalMetrics.estimated_oer_pct, 2)}
              <span className="text-[11px] font-normal text-[#94A3B8]">%</span>
            </dd>
          </div>
          <div className="px-2.5 py-1.5 sm:px-3">
            <dt className="truncate text-[11px] text-[#94A3B8]">Stok CPO</dt>
            <dd className="font-mono-num text-sm font-semibold text-[#E5A00D] sm:text-base">
              {formatTons(globalMetrics.total_cpo_stock_tons)}{' '}
              <span className="text-[11px] font-normal text-[#94A3B8]">t</span>
            </dd>
          </div>
        </dl>

        {/* Desktop quick controls */}
        <div className="hidden items-center gap-1.5 md:flex">
          <button
            type="button"
            onClick={toggleVisionPip}
            aria-pressed={visionPipOpen}
            title="Picture-in-Picture Vision AI Feed (tombol V)"
            className={`inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
              visionPipOpen
                ? 'border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                : 'border-[#243040] bg-[#18212C] text-[#EDF2F7] hover:border-[#3A4D66]'
            }`}
          >
            <Camera className="h-4 w-4 text-[#E5A00D]" aria-hidden="true" />
            <span>Vision</span>
            <kbd className="rounded bg-[#0B0F14] px-1.5 py-0.5 font-mono-num text-[10px] text-[#94A3B8]">
              V
            </kbd>
          </button>

          <button
            type="button"
            onClick={toggleAnomaliesPanel}
            aria-pressed={anomaliesPanelOpen}
            title="Panel Anomali Spasial & H3 (tombol A)"
            className={`inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
              anomaliesPanelOpen
                ? 'border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                : 'border-[#243040] bg-[#18212C] text-[#EDF2F7] hover:border-[#3A4D66]'
            }`}
          >
            <AlertTriangle className="h-4 w-4 text-[#E5A00D]" aria-hidden="true" />
            <span>Anomali</span>
            {anomaliesTotal > 0 && (
              <span className="font-mono-num rounded bg-[#E5484D]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#E5484D]">
                {anomaliesTotal}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={toggleLightingMode}
            aria-pressed={!isNight}
            title="Ganti Siang / Malam (tombol N)"
            className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded border border-[#243040] bg-[#18212C] px-2.5 text-xs font-medium text-[#EDF2F7] transition-colors hover:border-[#3A4D66] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D]"
          >
            {isNight ? (
              <>
                <Moon className="h-4 w-4 text-[#7CC4FA]" aria-hidden="true" />
                <span>Malam</span>
              </>
            ) : (
              <>
                <Sun className="h-4 w-4 text-[#E5A00D]" aria-hidden="true" />
                <span>Siang</span>
              </>
            )}
            <kbd className="rounded bg-[#0B0F14] px-1.5 py-0.5 font-mono-num text-[10px] text-[#94A3B8]">
              N
            </kbd>
          </button>

          <button
            type="button"
            onClick={handleToggleAllXray}
            aria-pressed={anyXrayActive}
            className={`inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
              anyXrayActive
                ? 'border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                : 'border-[#243040] bg-[#18212C] text-[#EDF2F7] hover:border-[#3A4D66]'
            }`}
          >
            <ScanEye className="h-4 w-4" aria-hidden="true" />
            <span>{anyXrayActive ? 'Matikan X-Ray' : 'X-Ray Tangki'}</span>
          </button>

          <button
            type="button"
            onClick={togglePause}
            className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded border border-[#243040] bg-[#18212C] px-2.5 text-xs font-medium text-[#EDF2F7] transition-colors hover:border-[#3A4D66] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D]"
          >
            {isPaused ? (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lanjutkan</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Jeda</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={toggleAudioEnabled}
            aria-pressed={audioEnabled}
            aria-label={audioEnabled ? 'Matikan audio industri' : 'Aktifkan audio industri'}
            title={audioEnabled ? 'Audio Industri: Aktif' : 'Audio Industri: Senyap'}
            className={`inline-flex h-11 w-11 items-center justify-center rounded border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
              audioEnabled
                ? 'border-[#2BB673] bg-[#2BB673]/15 text-[#2BB673]'
                : 'border-[#243040] bg-[#18212C] text-[#94A3B8] hover:border-[#3A4D66] hover:text-[#EDF2F7]'
            }`}
          >
            {audioEnabled ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleGraphicsPanel}
            aria-pressed={graphicsPanelOpen}
            aria-label="Buka pengaturan grafis 3D"
            title="Pengaturan Grafis 3D (tombol Q)"
            className={`inline-flex h-11 w-11 items-center justify-center rounded border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
              graphicsPanelOpen
                ? 'border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                : 'border-[#243040] bg-[#18212C] text-[#94A3B8] hover:border-[#3A4D66] hover:text-[#EDF2F7]'
            }`}
          >
            <Sliders className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={resetOverview}
            aria-label="Kembali ke tampilan Overview"
            title="Overview (tombol 0)"
            className="inline-flex h-11 w-11 items-center justify-center rounded border border-[#243040] bg-[#18212C] text-[#94A3B8] transition-colors hover:border-[#3A4D66] hover:text-[#EDF2F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
