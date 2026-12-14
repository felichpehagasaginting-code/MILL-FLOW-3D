import {
  BarChart3,
  Camera,
  Compass,
  Factory,
  Footprints,
  Hexagon,
  Layers,
  Presentation,
  Sliders,
} from 'lucide-react';
import { MILL_ZONES } from '../../domain/millAssets';
import { useMillStore } from '../../store/useMillStore';

export function ZoneDock() {
  const activeView = useMillStore((state) => state.activeView);
  const selectedAssetId = useMillStore((state) => state.selectedAssetId);
  const visionPipOpen = useMillStore((state) => state.visionPipOpen);
  const h3HeatmapEnabled = useMillStore((state) => state.h3HeatmapEnabled);
  const splatLayerEnabled = useMillStore((state) => state.splatLayerEnabled);
  const demoTourActive = useMillStore((state) => state.demoTourActive);
  const graphicsPanelOpen = useMillStore((state) => state.graphicsPanelOpen);
  const analyticsPanelOpen = useMillStore((state) => state.analyticsPanelOpen);
  const cameraMode = useMillStore((state) => state.cameraMode);

  const selectView = useMillStore((state) => state.selectView);
  const toggleVisionPip = useMillStore((state) => state.toggleVisionPip);
  const toggleH3Heatmap = useMillStore((state) => state.toggleH3Heatmap);
  const toggleSplatLayer = useMillStore((state) => state.toggleSplatLayer);
  const startDemoTour = useMillStore((state) => state.startDemoTour);
  const stopDemoTour = useMillStore((state) => state.stopDemoTour);
  const toggleGraphicsPanel = useMillStore((state) => state.toggleGraphicsPanel);
  const toggleAnalyticsPanel = useMillStore((state) => state.toggleAnalyticsPanel);
  const toggleCameraMode = useMillStore((state) => state.toggleCameraMode);

  return (
    <nav
      aria-label="Navigasi zona dan layer spasial"
      className="safe-bottom pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 pt-2 sm:px-4"
    >
      <div className="pointer-events-auto mx-auto max-w-[1408px] rounded-lg border border-[#243040] bg-[#121820]/95 p-1.5 shadow-lg">
        <div className="thin-scroll flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => selectView('OVERVIEW')}
            aria-current={activeView === 'OVERVIEW' && !selectedAssetId ? 'page' : undefined}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
              activeView === 'OVERVIEW' && !selectedAssetId
                ? 'bg-[#E5A00D] text-[#0B0F14]'
                : 'bg-[#18212C] text-[#EDF2F7] hover:bg-[#1F2B3A]'
            }`}
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            <span>Overview</span>
            <kbd
              className={`hidden rounded px-1.5 py-0.5 font-mono-num text-[10px] sm:inline-block ${
                activeView === 'OVERVIEW' && !selectedAssetId
                  ? 'bg-[#0B0F14]/20 text-[#0B0F14]'
                  : 'bg-[#0B0F14] text-[#94A3B8]'
              }`}
            >
              0
            </kbd>
          </button>

          {MILL_ZONES.map((zone) => {
            const isActive = activeView === zone.id;
            return (
              <button
                key={zone.id}
                type="button"
                onClick={() => selectView(zone.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
                  isActive
                    ? 'border border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                    : 'border border-transparent bg-[#18212C] text-[#EDF2F7] hover:border-[#334155] hover:bg-[#1F2B3A]'
                }`}
              >
                <Factory className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                <span className="whitespace-nowrap">{zone.shortLabel}</span>
                <span className="hidden text-[#94A3B8] xl:inline">
                  · {zone.name.split('—')[0]?.trim()}
                </span>
                <kbd className="hidden rounded bg-[#0B0F14] px-1.5 py-0.5 font-mono-num text-[10px] text-[#94A3B8] sm:inline-block">
                  {zone.hotkey}
                </kbd>
              </button>
            );
          })}

          <span aria-hidden="true" className="mx-0.5 h-6 w-px shrink-0 bg-[#243040]" />

          {/* Spatial Layers: H3 Hexagonal Heatmap (H) & Hybrid 3DGS Aerial Terrain (G) */}
          <button
            type="button"
            onClick={toggleH3Heatmap}
            aria-pressed={h3HeatmapEnabled}
            title="Overlay Heatmap Heksagonal H3 (tombol H)"
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
              h3HeatmapEnabled
                ? 'border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                : 'border-transparent bg-[#18212C] text-[#EDF2F7] hover:border-[#334155]'
            }`}
          >
            <Hexagon className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="whitespace-nowrap">H3 Map</span>
            <kbd className="hidden rounded bg-[#0B0F14] px-1.5 py-0.5 font-mono-num text-[10px] text-[#94A3B8] sm:inline-block">
              H
            </kbd>
          </button>

          <button
            type="button"
            onClick={toggleSplatLayer}
            aria-pressed={splatLayerEnabled}
            title="Layer Hybrid 3DGS Aerial Terrain (tombol G)"
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
              splatLayerEnabled
                ? 'border-[#2BB673] bg-[#2BB673]/15 text-[#2BB673]'
                : 'border-transparent bg-[#18212C] text-[#EDF2F7] hover:border-[#334155]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="whitespace-nowrap">3DGS</span>
            <kbd className="hidden rounded bg-[#0B0F14] px-1.5 py-0.5 font-mono-num text-[10px] text-[#94A3B8] sm:inline-block">
              G
            </kbd>
          </button>

          {/* Shift Analytics & Time-Travel Replay (L) */}
          <button
            type="button"
            onClick={toggleAnalyticsPanel}
            aria-pressed={analyticsPanelOpen}
            title="Analitik Shift, Grafik Tren & Time-Replay (tombol L)"
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
              analyticsPanelOpen
                ? 'border-[#7CC4FA] bg-[#7CC4FA]/15 text-[#7CC4FA]'
                : 'border-transparent bg-[#18212C] text-[#EDF2F7] hover:border-[#334155]'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#7CC4FA]" aria-hidden="true" />
            <span className="whitespace-nowrap">Laporan</span>
            <kbd className="hidden rounded bg-[#0B0F14] px-1.5 py-0.5 font-mono-num text-[10px] text-[#94A3B8] sm:inline-block">
              L
            </kbd>
          </button>

          {/* First-Person / Drone Walkthrough Mode (F) */}
          <button
            type="button"
            onClick={toggleCameraMode}
            aria-pressed={cameraMode === 'walkthrough'}
            title="Mode Jalan Kaki / Walkthrough (tombol F)"
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
              cameraMode === 'walkthrough'
                ? 'border-[#2BB673] bg-[#2BB673]/15 text-[#2BB673]'
                : 'border-transparent bg-[#18212C] text-[#EDF2F7] hover:border-[#334155]'
            }`}
          >
            <Footprints className="h-3.5 w-3.5 text-[#2BB673]" aria-hidden="true" />
            <span className="whitespace-nowrap">Jalan Kaki</span>
            <kbd className="hidden rounded bg-[#0B0F14] px-1.5 py-0.5 font-mono-num text-[10px] text-[#94A3B8] sm:inline-block">
              F
            </kbd>
          </button>

          {/* Guided Auto-Demo Tour (T) */}
          <button
            type="button"
            onClick={() => (demoTourActive ? stopDemoTour() : startDemoTour())}
            aria-pressed={demoTourActive}
            title="Tur Demo Otomatis 8 Babak (tombol T)"
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
              demoTourActive
                ? 'border-[#E5A00D] bg-[#E5A00D]/20 text-[#E5A00D]'
                : 'border-transparent bg-[#18212C] text-[#EDF2F7] hover:border-[#334155]'
            }`}
          >
            <Presentation className="h-3.5 w-3.5 text-[#E5A00D]" aria-hidden="true" />
            <span className="whitespace-nowrap">Tur Demo</span>
            <kbd className="hidden rounded bg-[#0B0F14] px-1.5 py-0.5 font-mono-num text-[10px] text-[#94A3B8] sm:inline-block">
              T
            </kbd>
          </button>

          {/* Mobile Graphics Settings button inside scrollable dock */}
          <button
            type="button"
            onClick={toggleGraphicsPanel}
            aria-pressed={graphicsPanelOpen}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] md:hidden ${
              graphicsPanelOpen
                ? 'border border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                : 'border border-transparent bg-[#18212C] text-[#EDF2F7]'
            }`}
          >
            <Sliders className="h-3.5 w-3.5 text-[#E5A00D]" aria-hidden="true" />
            <span className="whitespace-nowrap">Grafis</span>
          </button>

          {/* Mobile Vision PiP trigger inside scrollable dock */}
          <button
            type="button"
            onClick={toggleVisionPip}
            aria-pressed={visionPipOpen}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] md:hidden ${
              visionPipOpen
                ? 'border border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                : 'border border-transparent bg-[#18212C] text-[#EDF2F7]'
            }`}
          >
            <Camera className="h-3.5 w-3.5 text-[#E5A00D]" aria-hidden="true" />
            <span className="whitespace-nowrap">Vision PiP</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
