import { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AnomaliesDrawer } from './components/hud/AnomaliesDrawer';
import { AssetInspector } from './components/hud/AssetInspector';
import { ChaosPanel } from './components/hud/ChaosPanel';
import { CriticalAlertToast } from './components/hud/CriticalAlertToast';
import { DemoTourBanner } from './components/hud/DemoTourBanner';
import { GraphicsSettingsPanel } from './components/hud/GraphicsSettingsPanel';
import { PerformanceHud } from './components/hud/PerformanceHud';
import { ShiftAnalyticsDrawer } from './components/hud/ShiftAnalyticsDrawer';
import {
  EmptySelectionHint,
  SceneErrorFallback,
  SceneLoadingOverlay,
} from './components/hud/SceneOverlays';
import { TopBar } from './components/hud/TopBar';
import { VisionPipPanel } from './components/hud/VisionPipPanel';
import { WalkthroughHudPill } from './components/hud/WalkthroughHudPill';
import { ZoneDock } from './components/hud/ZoneDock';
import { MillScene } from './components/scene/MillScene';
import { ASSET_MAP, MILL_ZONES } from './domain/millAssets';
import {
  connectTelemetryStream,
  fetchChaosStatus,
  fetchH3Summary,
  fetchSpatialAnomalies,
} from './services/telemetryClient';
import { useMillStore } from './store/useMillStore';
import { isWebGLAvailable, usePrefersReducedMotion } from './utils/webgl';

export function App() {
  const [webglSupported] = useState<boolean>(() => isWebGLAvailable());
  const [sceneReady, setSceneReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);

  const reducedMotion = usePrefersReducedMotion();
  const connectionMode = useMillStore((state) => state.connectionMode);

  const handleSceneReady = useCallback(() => {
    setSceneReady(true);
  }, []);

  const handleContextLost = useCallback(() => {
    setContextLost(true);
  }, []);

  const handleRetryCanvas = useCallback(() => {
    setContextLost(false);
    setSceneReady(false);
    setCanvasKey((k) => k + 1);
  }, []);

  // Connect to Go Telemetry WebSocket Hub with automatic local fallback
  useEffect(() => {
    return connectTelemetryStream({
      onStatus: (mode) => useMillStore.getState().setConnectionMode(mode),
      onTick: (tick) => useMillStore.getState().applyRemoteTick(tick),
      onAlert: (alert) => useMillStore.getState().pushAnomalyAlert(alert),
      onResolved: (ev) => useMillStore.getState().removeResolvedAnomalies(ev.ids),
      onChaosState: (ev) => useMillStore.getState().applyRemoteChaosState(ev.active_scenarios),
      onTankOverridesState: (ev) => useMillStore.getState().applyRemoteTankOverrides(ev.overrides),
    });
  }, []);

  // Hydrate initial spatial anomalies, H3 summary & active Chaos state when Go connects
  useEffect(() => {
    if (connectionMode !== 'live') {
      return;
    }
    let cancelled = false;
    void Promise.all([
      fetchSpatialAnomalies({ limit: 25 }),
      fetchH3Summary(),
      fetchChaosStatus().catch(() => ({ active_scenarios: [] })),
    ])
      .then(([page, h3, chaos]) => {
        if (!cancelled) {
          const store = useMillStore.getState();
          store.setSpatialAnomalies(page.items, page.total, h3);
          store.applyRemoteChaosState(chaos.active_scenarios);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [connectionMode]);

  // Keyboard shortcuts:
  // Ctrl+Shift+C = Hidden Chaos Panel
  // 0 = Overview, 1-4 = Zones, N = Day/Night, A = Anomalies, V = Vision PiP,
  // H = H3 Heatmap, G = 3DGS Aerial Layer, P = Perf HUD, X = X-Ray Tank, Esc = Close
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isFormControl =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (isFormControl) {
        return;
      }

      const store = useMillStore.getState();

      if (event.ctrlKey && event.shiftKey && (event.key === 'C' || event.key === 'c')) {
        event.preventDefault();
        store.toggleChaosPanel();
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (event.key === '0') {
        store.resetOverview();
        return;
      }

      const matchedZone = MILL_ZONES.find((z) => z.hotkey === event.key);
      if (matchedZone) {
        store.selectView(matchedZone.id);
        return;
      }

      if (event.key === 'n' || event.key === 'N') {
        store.toggleLightingMode();
        return;
      }

      if (event.key === 'f' || event.key === 'F') {
        store.toggleCameraMode();
        return;
      }

      if (event.key === 'r' || event.key === 'R') {
        store.toggleWeatherMode();
        return;
      }

      if ((event.key === 'a' || event.key === 'A') && store.cameraMode !== 'walkthrough') {
        store.toggleAnomaliesPanel();
        return;
      }

      if (event.key === 'v' || event.key === 'V') {
        store.toggleVisionPip();
        return;
      }

      if (event.key === 'h' || event.key === 'H') {
        store.toggleH3Heatmap();
        return;
      }

      if (event.key === 'g' || event.key === 'G') {
        store.toggleSplatLayer();
        return;
      }

      if (event.key === 'p' || event.key === 'P') {
        store.togglePerfHud();
        return;
      }

      if (event.key === 'l' || event.key === 'L') {
        store.toggleAnalyticsPanel();
        return;
      }

      if (event.key === 'q' || event.key === 'Q') {
        store.toggleGraphicsPanel();
        return;
      }

      if (event.key === 't' || event.key === 'T') {
        if (store.demoTourActive) {
          store.stopDemoTour();
        } else {
          store.startDemoTour();
        }
        return;
      }

      if (event.key === 'x' || event.key === 'X') {
        const selected = store.selectedAssetId ? ASSET_MAP[store.selectedAssetId] : undefined;
        if (selected?.supportsXray) {
          store.toggleTankXray(selected.asset_id);
        } else {
          store.selectAsset('cpo_tank_02');
        }
        return;
      }

      if (event.key === 'Escape') {
        if (store.cameraMode === 'walkthrough') {
          store.setCameraMode('orbit');
        } else if (store.demoTourActive) {
          store.stopDemoTour();
        } else if (store.graphicsPanelOpen) {
          store.setGraphicsPanelOpen(false);
        } else if (store.analyticsPanelOpen) {
          store.setAnalyticsPanelOpen(false);
        } else if (store.selectedAssetId) {
          store.selectAsset(null);
        } else if (store.chaosPanelOpen) {
          store.setChaosPanelOpen(false);
        } else if (store.visionPipOpen) {
          store.setVisionPipOpen(false);
        } else if (store.anomaliesPanelOpen) {
          store.setAnomaliesPanelOpen(false);
        } else if (store.activeView !== 'OVERVIEW') {
          store.resetOverview();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showLoading = webglSupported && !contextLost && !sceneReady;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#0B0F14] text-[#EDF2F7]">
      <main aria-label="Viewport 3D Pabrik Kelapa Sawit" className="h-full w-full">
        {!webglSupported ? (
          <SceneErrorFallback reason="unsupported" onRetry={handleRetryCanvas} />
        ) : contextLost ? (
          <SceneErrorFallback reason="context-lost" onRetry={handleRetryCanvas} />
        ) : (
          <ErrorBoundary
            fallback={(reset) => (
              <SceneErrorFallback
                reason="runtime"
                onRetry={() => {
                  reset();
                  handleRetryCanvas();
                }}
              />
            )}
          >
            <MillScene
              key={canvasKey}
              reducedMotion={reducedMotion}
              onSceneReady={handleSceneReady}
              onContextLost={handleContextLost}
            />
          </ErrorBoundary>
        )}
      </main>

      {showLoading && <SceneLoadingOverlay />}

      <TopBar />
      <CriticalAlertToast />
      <AnomaliesDrawer />
      <ShiftAnalyticsDrawer />
      <VisionPipPanel />
      <ChaosPanel />
      <GraphicsSettingsPanel />
      <DemoTourBanner />
      <WalkthroughHudPill />
      <EmptySelectionHint />
      <PerformanceHud />
      <AssetInspector />
      <ZoneDock />
    </div>
  );
}

export default App;
