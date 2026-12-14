import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eye,
  Flashlight,
  Footprints,
  ScanEye,
  User,
  X,
} from 'lucide-react';
import { ASSET_MAP } from '../../domain/millAssets';
import { useMillStore } from '../../store/useMillStore';
import { walkthroughRuntime } from '../scene/walkthroughStateRef';

const SURFACE_LABELS: Record<'concrete' | 'grass' | 'steel', string> = {
  concrete: 'Beton',
  grass: 'Rumput',
  steel: 'Tangga Baja',
};

function setVirtualDir(forward: number, strafe: number) {
  walkthroughRuntime.virtualInput.forward = forward;
  walkthroughRuntime.virtualInput.strafe = strafe;
}

function clearVirtualDir() {
  walkthroughRuntime.virtualInput.forward = 0;
  walkthroughRuntime.virtualInput.strafe = 0;
}

export function WalkthroughHudPill() {
  const cameraMode = useMillStore((state) => state.cameraMode);
  const perspective = useMillStore((state) => state.walkthroughPerspective);
  const headlampEnabled = useMillStore((state) => state.headlampEnabled);
  const nearbyAssetId = useMillStore((state) => state.nearbyAssetId);
  const surface = useMillStore((state) => state.walkthroughSurface);
  const zoneLabel = useMillStore((state) => state.walkthroughZoneLabel);
  const pointerLocked = useMillStore((state) => state.pointerLocked);
  const nearbyTelemetry = useMillStore((state) =>
    state.nearbyAssetId ? state.tick.assets[state.nearbyAssetId] : undefined,
  );

  const setCameraMode = useMillStore((state) => state.setCameraMode);
  const togglePerspective = useMillStore((state) => state.toggleWalkthroughPerspective);
  const toggleHeadlamp = useMillStore((state) => state.toggleHeadlamp);
  const selectAsset = useMillStore((state) => state.selectAsset);

  if (cameraMode !== 'walkthrough') {
    return null;
  }

  const nearbyAsset = nearbyAssetId ? ASSET_MAP[nearbyAssetId] : null;

  return (
    <>
      {/* Subtle center crosshair reticle in 1st-Person mode */}
      {perspective === 'first' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
        >
          <div
            className={`h-2 w-2 rounded-full border transition-transform ${
              nearbyAsset
                ? 'scale-150 border-[#E5A00D] bg-[#E5A00D]/50'
                : 'border-[#EDF2F7]/75 bg-[#0B0F14]/40'
            }`}
          />
        </div>
      )}

      {/* Proximity Asset Inspection Prompt ([E]) + Mini 1st-Person Field Tablet Card */}
      {nearbyAsset && (
        <div className="pointer-events-none fixed bottom-[9.2rem] left-1/2 z-20 -translate-x-1/2 px-3">
          <button
            type="button"
            onClick={() => selectAsset(nearbyAsset.asset_id)}
            className="pointer-events-auto inline-flex items-center gap-2.5 rounded-lg border border-[#E5A00D]/80 bg-[#121820]/96 px-3.5 py-2 text-xs font-medium text-[#EDF2F7] shadow-xl transition-colors hover:bg-[#1B2430] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
          >
            <ScanEye className="h-4 w-4 text-[#E5A00D]" aria-hidden="true" />
            <kbd className="rounded bg-[#E5A00D] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#0B0F14]">
              E
            </kbd>
            <span className="whitespace-nowrap">Inspeksi · {nearbyAsset.name}</span>
            {nearbyTelemetry && (
              <span
                className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-semibold ${
                  nearbyTelemetry.status === 'CRITICAL'
                    ? 'bg-[#E5484D]/20 text-[#FCA5A5]'
                    : nearbyTelemetry.status === 'WARNING'
                      ? 'bg-[#E5A00D]/20 text-[#FCD34D]'
                      : 'bg-[#2BB673]/20 text-[#86EFAC]'
                }`}
              >
                {nearbyTelemetry.status}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Mobile Touch D-Pad (shown only on < md screens) */}
      <div className="pointer-events-auto fixed bottom-[9.5rem] left-3 z-20 flex flex-col items-center gap-1 md:hidden">
        <button
          type="button"
          aria-label="Jalan maju"
          onPointerDown={() => setVirtualDir(1, 0)}
          onPointerUp={clearVirtualDir}
          onPointerLeave={clearVirtualDir}
          onPointerCancel={clearVirtualDir}
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#243040] bg-[#121820]/90 text-[#EDF2F7] active:border-[#2BB673] active:bg-[#2BB673]/25"
        >
          <ArrowUp className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Geser kiri"
            onPointerDown={() => setVirtualDir(0, -1)}
            onPointerUp={clearVirtualDir}
            onPointerLeave={clearVirtualDir}
            onPointerCancel={clearVirtualDir}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#243040] bg-[#121820]/90 text-[#EDF2F7] active:border-[#2BB673] active:bg-[#2BB673]/25"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Jalan mundur"
            onPointerDown={() => setVirtualDir(-1, 0)}
            onPointerUp={clearVirtualDir}
            onPointerLeave={clearVirtualDir}
            onPointerCancel={clearVirtualDir}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#243040] bg-[#121820]/90 text-[#EDF2F7] active:border-[#2BB673] active:bg-[#2BB673]/25"
          >
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Geser kanan"
            onPointerDown={() => setVirtualDir(0, 1)}
            onPointerUp={clearVirtualDir}
            onPointerLeave={clearVirtualDir}
            onPointerCancel={clearVirtualDir}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#243040] bg-[#121820]/90 text-[#EDF2F7] active:border-[#2BB673] active:bg-[#2BB673]/25"
          >
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Human Walkthrough Status & Controls Bar */}
      <div
        role="status"
        aria-label="Mode Jalan Kaki Walkthrough aktif"
        className="pointer-events-auto fixed bottom-[5.25rem] left-1/2 z-20 flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2 overflow-x-auto rounded-lg border border-[#2BB673]/60 bg-[#121820]/96 px-3 py-1.5 text-xs text-[#EDF2F7] shadow-2xl"
      >
        <div className="flex shrink-0 items-center gap-1.5">
          <Footprints className="h-4 w-4 text-[#2BB673]" aria-hidden="true" />
          <strong className="whitespace-nowrap text-[#2BB673]">Walkthrough</strong>
        </div>

        <span className="hidden shrink-0 rounded bg-[#18212C] px-2 py-0.5 text-[11px] text-[#CBD5E1] sm:inline-block">
          {zoneLabel} · {SURFACE_LABELS[surface]}
        </span>

        <span className="hidden shrink-0 text-[11px] text-[#94A3B8] lg:inline">
          {pointerLocked
            ? 'Mouse 360° aktif (Esc lepas) · WASD · Shift Lari · Space Lompat · C Jongkok'
            : 'Klik layar lihat 360° / seret · WASD · Shift Lari · Space Lompat · C Jongkok'}
        </span>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={togglePerspective}
            title="Ganti sudut pandang 1st-Person / 3rd-Person Avatar (Tab)"
            className="inline-flex h-8 items-center gap-1 rounded border border-[#243040] bg-[#18212C] px-2 text-[11px] font-medium text-[#EDF2F7] hover:border-[#E5A00D]"
          >
            {perspective === 'first' ? (
              <Eye className="h-3.5 w-3.5 text-[#7CC4FA]" aria-hidden="true" />
            ) : (
              <User className="h-3.5 w-3.5 text-[#E5A00D]" aria-hidden="true" />
            )}
            <span className="whitespace-nowrap">
              {perspective === 'first' ? '1st Person' : '3rd Avatar'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleHeadlamp}
            aria-pressed={headlampEnabled}
            title="Senter Helm Safety (tombol B)"
            className={`inline-flex h-8 items-center gap-1 rounded border px-2 text-[11px] font-medium transition-colors ${
              headlampEnabled
                ? 'border-[#E5A00D] bg-[#E5A00D]/20 text-[#E5A00D]'
                : 'border-[#243040] bg-[#18212C] text-[#94A3B8] hover:border-[#334155] hover:text-[#EDF2F7]'
            }`}
          >
            <Flashlight className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden whitespace-nowrap sm:inline">Senter</span>
          </button>

          <button
            type="button"
            onClick={() => setCameraMode('orbit')}
            className="inline-flex h-8 items-center gap-1 rounded border border-[#243040] bg-[#18212C] px-2 text-[11px] font-medium text-[#EDF2F7] hover:border-[#E5484D]"
          >
            <X className="h-3 w-3" aria-hidden="true" />
            <span className="whitespace-nowrap">Keluar (F)</span>
          </button>
        </div>
      </div>
    </>
  );
}
