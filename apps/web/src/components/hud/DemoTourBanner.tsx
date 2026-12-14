import { useEffect } from 'react';
import { FastForward, Pause, Play, Presentation, Square } from 'lucide-react';
import { DEMO_TOUR_STEPS } from '../../domain/demoTour';
import { useMillStore } from '../../store/useMillStore';

export function DemoTourBanner() {
  const active = useMillStore((state) => state.demoTourActive);
  const stepIndex = useMillStore((state) => state.demoTourStepIndex);
  const paused = useMillStore((state) => state.demoTourPaused);
  const togglePause = useMillStore((state) => state.toggleDemoTourPause);
  const nextStep = useMillStore((state) => state.nextDemoTourStep);
  const stopTour = useMillStore((state) => state.stopDemoTour);

  // Execute the choreographed camera, lighting, truck & overlay state for each chapter
  useEffect(() => {
    if (!active) {
      return;
    }
    const step = DEMO_TOUR_STEPS[stepIndex];
    if (!step) {
      return;
    }
    const store = useMillStore.getState();

    switch (step.id) {
      case 'overview_day':
        store.setLightingMode('day');
        store.setVisionPipOpen(false);
        store.setChaosPanelOpen(false);
        store.setAllTanksXray(false);
        store.resetOverview();
        break;
      case 'truck_weighing':
        store.setLightingMode('day');
        store.jumpTruckStage('WEIGHING');
        store.selectAsset('weighbridge_01');
        break;
      case 'truck_dumping':
        store.jumpTruckStage('DUMPING');
        store.selectAsset('loading_ramp_01');
        break;
      case 'sterilizer_process':
        store.selectAsset('sterilizer_01');
        break;
      case 'night_floodlights':
        store.setLightingMode('night');
        store.resetOverview();
        break;
      case 'xray_tank':
        store.selectAsset('cpo_tank_02');
        break;
      case 'vision_pip':
        store.selectAsset(null);
        store.setVisionPipOpen(true);
        break;
      case 'chaos_h3_3dgs':
        store.setVisionPipOpen(false);
        store.selectAsset(null);
        store.resetOverview();
        if (!store.h3HeatmapEnabled) {
          store.toggleH3Heatmap();
        }
        if (!store.splatLayerEnabled) {
          store.toggleSplatLayer();
        }
        store.setChaosPanelOpen(true);
        void store.triggerChaos('ALL_THREE');
        break;
      default:
        break;
    }
  }, [active, stepIndex]);

  // Auto-advance timer
  useEffect(() => {
    if (!active || paused) {
      return;
    }
    const step = DEMO_TOUR_STEPS[stepIndex];
    if (!step) {
      return;
    }
    const timer = setTimeout(() => {
      const isLast = stepIndex + 1 >= DEMO_TOUR_STEPS.length;
      if (isLast) {
        const store = useMillStore.getState();
        void store.resetChaos();
        store.setChaosPanelOpen(false);
        store.stopDemoTour();
      } else {
        nextStep();
      }
    }, step.durationMs);
    return () => clearTimeout(timer);
  }, [active, paused, stepIndex, nextStep]);

  if (!active) {
    return null;
  }

  const current = DEMO_TOUR_STEPS[stepIndex] ?? DEMO_TOUR_STEPS[0];
  if (!current) {
    return null;
  }
  const progressPct = ((stepIndex + 1) / DEMO_TOUR_STEPS.length) * 100;

  return (
    <section
      aria-label="Tur Demo Otomatis MILL-FLOW 3D"
      className="pointer-events-auto fixed bottom-[5.25rem] left-1/2 z-30 w-[calc(100%-1.5rem)] max-w-[540px] -translate-x-1/2 rounded-lg border border-[#E5A00D]/60 bg-[#121820]/96 px-3.5 py-2.5 shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Presentation className="h-4 w-4 shrink-0 text-[#E5A00D]" aria-hidden="true" />
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-[#E5A00D]">{current.title}</div>
            <p className="truncate text-[11px] text-[#EDF2F7]">{current.caption}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={togglePause}
            aria-label={paused ? 'Lanjutkan tur demo' : 'Jeda tur demo'}
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#243040] bg-[#18212C] text-[#EDF2F7] hover:border-[#E5A00D]"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={nextStep}
            aria-label="Babak demo berikutnya"
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#243040] bg-[#18212C] text-[#EDF2F7] hover:border-[#E5A00D]"
          >
            <FastForward className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const store = useMillStore.getState();
              if (store.activeChaos.length > 0) {
                void store.resetChaos();
              }
              stopTour();
            }}
            aria-label="Hentikan tur demo"
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#E5484D]/50 bg-[#E5484D]/15 text-[#E5484D] hover:bg-[#E5484D]/25"
          >
            <Square className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Step Progress Track */}
      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#0B0F14]">
        <div
          className="h-full bg-[#E5A00D] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </section>
  );
}
