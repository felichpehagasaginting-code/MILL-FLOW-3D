import { AlertTriangle, RefreshCw, ScanEye } from 'lucide-react';
import { MILL_ASSETS } from '../../domain/millAssets';
import { useMillStore } from '../../store/useMillStore';

export function SceneLoadingOverlay() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#0B0F14] px-6 text-center"
    >
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#243040] border-t-[#E5A00D]" />
      <p className="mt-4 text-sm font-semibold text-[#EDF2F7]">
        Menyiapkan viewport 3D MILL-FLOW 3D
      </p>
      <p className="mt-1 text-xs text-[#94A3B8]">
        Memuat 4 zona PKS, pipa aliran proses, dan shader X-Ray tangki CPO…
      </p>
    </div>
  );
}

interface SceneErrorFallbackProps {
  reason: 'unsupported' | 'context-lost' | 'runtime';
  onRetry: () => void;
}

export function SceneErrorFallback({ reason, onRetry }: SceneErrorFallbackProps) {
  const selectAsset = useMillStore((state) => state.selectAsset);

  const title =
    reason === 'unsupported'
      ? 'Browser ini belum mendukung WebGL 3D'
      : reason === 'context-lost'
        ? 'Koneksi GPU WebGL terputus'
        : 'Viewport 3D mengalami kendala saat dirender';

  const help =
    reason === 'unsupported'
      ? 'Aktifkan akselerasi perangkat keras (hardware acceleration) atau buka di Chrome/Edge versi terbaru. Kamu tetap bisa memantau telemetri aset di bawah.'
      : 'Coba muat ulang viewport 3D. Data simulasi pabrik tetap berjalan aman di latar belakang.';

  return (
    <div
      role="alert"
      className="flex h-full w-full items-center justify-center bg-[#0B0F14] px-4 py-24"
    >
      <div className="w-full max-w-md rounded-lg border border-[#243040] bg-[#121820] p-5 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[#E5484D]/40 bg-[#E5484D]/15 text-[#E5484D]">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#EDF2F7]">{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-[#94A3B8]">{help}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex h-11 items-center gap-2 rounded bg-[#E5A00D] px-4 text-xs font-semibold text-[#0B0F14] hover:bg-[#F0AF22] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Muat ulang tampilan 3D</span>
          </button>
        </div>

        {/* Keep telemetry accessible even when 3D canvas fails */}
        <div className="mt-5 border-t border-[#243040] pt-4">
          <p className="text-xs font-medium text-[#94A3B8]">
            Akses cepat telemetri aset (mode non-3D):
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {MILL_ASSETS.slice(0, 6).map((asset) => (
              <button
                key={asset.asset_id}
                type="button"
                onClick={() => selectAsset(asset.asset_id)}
                className="h-9 rounded border border-[#243040] bg-[#18212C] px-2.5 text-xs text-[#EDF2F7] hover:border-[#E5A00D]"
              >
                {asset.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function EmptySelectionHint() {
  const selectedAssetId = useMillStore((state) => state.selectedAssetId);
  const anomaliesPanelOpen = useMillStore((state) => state.anomaliesPanelOpen);
  const visionPipOpen = useMillStore((state) => state.visionPipOpen);
  const chaosPanelOpen = useMillStore((state) => state.chaosPanelOpen);
  const graphicsPanelOpen = useMillStore((state) => state.graphicsPanelOpen);
  const analyticsPanelOpen = useMillStore((state) => state.analyticsPanelOpen);
  const demoTourActive = useMillStore((state) => state.demoTourActive);
  const cameraMode = useMillStore((state) => state.cameraMode);
  const selectAsset = useMillStore((state) => state.selectAsset);

  if (
    selectedAssetId ||
    anomaliesPanelOpen ||
    visionPipOpen ||
    chaosPanelOpen ||
    graphicsPanelOpen ||
    analyticsPanelOpen ||
    demoTourActive ||
    cameraMode === 'walkthrough'
  ) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed left-4 bottom-[5.25rem] z-10 hidden items-center gap-2 md:flex">
      <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-[#243040] bg-[#121820]/92 px-3 py-2 text-xs text-[#94A3B8] shadow-lg">
        <span>Klik aset 3D untuk inspeksi · Seret untuk orbit</span>
        <button
          type="button"
          onClick={() => selectAsset('cpo_tank_02')}
          className="inline-flex h-8 items-center gap-1.5 rounded border border-[#E5A00D]/50 bg-[#E5A00D]/15 px-2.5 font-medium text-[#E5A00D] transition-colors hover:bg-[#E5A00D]/25 focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
        >
          <ScanEye className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Coba X-Ray Tangki #2</span>
        </button>
      </div>
    </div>
  );
}
