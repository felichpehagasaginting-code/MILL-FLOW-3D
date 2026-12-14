import { Activity } from 'lucide-react';
import { useMillStore } from '../../store/useMillStore';

export function PerformanceHud() {
  const perfHudOpen = useMillStore((state) => state.perfHudOpen);
  const chaosPanelOpen = useMillStore((state) => state.chaosPanelOpen);
  const h3HeatmapEnabled = useMillStore((state) => state.h3HeatmapEnabled);
  const splatLayerEnabled = useMillStore((state) => state.splatLayerEnabled);
  const perfStats = useMillStore((state) => state.perfStats);

  const showPerf = perfHudOpen || chaosPanelOpen;
  if (!showPerf && !h3HeatmapEnabled && !splatLayerEnabled) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed right-4 bottom-[5.25rem] z-10 hidden flex-col items-end gap-1.5 sm:flex">
      {h3HeatmapEnabled && (
        <div className="pointer-events-auto flex items-center gap-2 rounded border border-[#243040] bg-[#121820]/94 px-2.5 py-1 text-[11px] text-[#94A3B8] shadow-lg">
          <span className="font-semibold text-[#EDF2F7]">H3 Heatmap</span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-[#233447]" /> Aman
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-[#E5A00D]" /> Pantau
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-[#E5484D]" /> Kritis
          </span>
        </div>
      )}

      {showPerf && (
        <div
          aria-label="Monitor performa rendering WebGL"
          className="pointer-events-auto flex items-center gap-3 rounded border border-[#243040] bg-[#121820]/94 px-3 py-1.5 font-mono-num text-[11px] text-[#EDF2F7] shadow-lg"
        >
          <Activity className="h-3.5 w-3.5 text-[#2BB673]" aria-hidden="true" />
          <span className={perfStats.fps >= 50 ? 'text-[#2BB673]' : 'text-[#E5A00D]'}>
            {perfStats.fps} FPS
          </span>
          <span className="text-[#94A3B8]">{perfStats.frameMs.toFixed(1)} ms</span>
          <span className="text-[#EDF2F7]">{perfStats.drawCalls} calls</span>
          <span className="text-[#94A3B8]">
            {(perfStats.triangles / 1000).toFixed(1)}k tris
          </span>
        </div>
      )}
    </div>
  );
}
