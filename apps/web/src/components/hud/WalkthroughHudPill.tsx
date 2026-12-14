import { Footprints, X } from 'lucide-react';
import { useMillStore } from '../../store/useMillStore';

export function WalkthroughHudPill() {
  const cameraMode = useMillStore((state) => state.cameraMode);
  const setCameraMode = useMillStore((state) => state.setCameraMode);

  if (cameraMode !== 'walkthrough') {
    return null;
  }

  return (
    <div
      role="status"
      aria-label="Mode Jalan Kaki Walkthrough aktif"
      className="pointer-events-auto fixed bottom-[5.25rem] left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-[#2BB673]/60 bg-[#121820]/96 px-3.5 py-2 text-xs text-[#EDF2F7] shadow-2xl"
    >
      <Footprints className="h-4 w-4 shrink-0 text-[#2BB673]" aria-hidden="true" />
      <span className="whitespace-nowrap">
        <strong className="text-[#2BB673]">Walkthrough</strong> ·{' '}
        <span className="text-[#94A3B8]">WASD gerak · Seret lihat · E/C naik-turun</span>
      </span>
      <button
        type="button"
        onClick={() => setCameraMode('orbit')}
        className="inline-flex h-7 items-center gap-1 rounded border border-[#243040] bg-[#18212C] px-2 text-[11px] font-medium text-[#EDF2F7] hover:border-[#E5A00D]"
      >
        <X className="h-3 w-3" aria-hidden="true" />
        <span>Keluar (F)</span>
      </button>
    </div>
  );
}
