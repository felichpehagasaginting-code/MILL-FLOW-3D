import { useEffect } from 'react';
import { AlertOctagon, Crosshair, X } from 'lucide-react';
import { useMillStore } from '../../store/useMillStore';

export function CriticalAlertToast() {
  const activeToast = useMillStore((state) => state.activeToast);
  const dismissToast = useMillStore((state) => state.dismissToast);
  const selectAsset = useMillStore((state) => state.selectAsset);

  useEffect(() => {
    if (!activeToast) {
      return;
    }
    const timer = setTimeout(() => {
      dismissToast();
    }, 6500);
    return () => clearTimeout(timer);
  }, [activeToast, dismissToast]);

  if (!activeToast) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="assertive"
      className="pointer-events-auto fixed top-[5.25rem] left-1/2 z-30 w-[calc(100%-1.5rem)] max-w-[440px] -translate-x-1/2 rounded-lg border border-[#E5484D]/80 bg-[#121820]/98 p-3 shadow-2xl sm:top-[4.75rem]"
    >
      <div className="flex items-start gap-2.5">
        <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-[#E5484D]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold text-[#EDF2F7]">
              ALARM KRITIS · {activeToast.asset_name}
            </span>
            <span className="font-mono-num shrink-0 rounded bg-[#E5484D]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#E5484D]">
              SEV {activeToast.severity.toFixed(2)}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-xs text-[#94A3B8]">{activeToast.message}</p>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                selectAsset(activeToast.asset_id);
                dismissToast();
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded bg-[#E5484D] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#EF5A5F] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Inspeksi 3D</span>
            </button>
            <button
              type="button"
              onClick={dismissToast}
              className="inline-flex h-8 items-center rounded border border-[#243040] bg-[#18212C] px-2.5 text-[11px] text-[#94A3B8] hover:text-[#EDF2F7]"
            >
              Abaikan
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismissToast}
          aria-label="Tutup notifikasi alarm"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#94A3B8] hover:bg-[#18212C] hover:text-[#EDF2F7]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
