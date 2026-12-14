import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { useMillStore } from './store/useMillStore';
import * as telemetryClient from './services/telemetryClient';
import * as visionClient from './services/visionClient';
import * as webglUtils from './utils/webgl';

vi.mock('./components/scene/MillScene', () => ({
  MillScene: ({ onSceneReady }: { onSceneReady: () => void }) => {
    return (
      <div data-testid="mock-mill-scene">
        <button type="button" onClick={onSceneReady}>
          mark-ready
        </button>
      </div>
    );
  },
}));

describe('MILL-FLOW 3D App HUD & interactions', () => {
  beforeEach(() => {
    useMillStore.setState({
      activeView: 'OVERVIEW',
      selectedAssetId: null,
      hoveredAssetId: null,
      lightingMode: 'night',
      skyTime: 'night',
      weatherMode: 'clear',
      cameraMode: 'orbit',
      connectionMode: 'local',
      xrayTankIds: {},
      tankOverrides: {},
      isPaused: false,
      anomalies: [],
      anomaliesTotal: 0,
      h3Summary: [],
      anomaliesPanelOpen: false,
      visionPipOpen: false,
      chaosPanelOpen: false,
      activeChaos: [],
      h3HeatmapEnabled: false,
      splatLayerEnabled: false,
      customSplatCloud: null,
      perfHudOpen: false,
      graphicsPanelOpen: false,
      audioEnabled: false,
      activeToast: null,
      demoTourActive: false,
      demoTourStepIndex: 0,
      demoTourPaused: false,
      analyticsPanelOpen: false,
      replayIndex: null,
    });
    vi.restoreAllMocks();
    vi.spyOn(visionClient, 'checkVisionHealth').mockResolvedValue({
      status: 'ok',
      detector: 'opencv-heuristic',
      cameras: 3,
    });
    vi.spyOn(telemetryClient, 'connectTelemetryStream').mockImplementation((handlers) => {
      handlers.onStatus('local');
      return () => {};
    });
    vi.spyOn(telemetryClient, 'fetchSpatialAnomalies').mockResolvedValue({
      items: [],
      total: 0,
      limit: 25,
      offset: 0,
    });
    vi.spyOn(telemetryClient, 'fetchH3Summary').mockResolvedValue([]);
    vi.spyOn(telemetryClient, 'fetchChaosStatus').mockResolvedValue({ active_scenarios: [] });
    vi.spyOn(telemetryClient, 'resolveSpatialAnomaly').mockResolvedValue({
      id: 101,
      asset_id: 'cpo_tank_02',
      asset_name: 'CPO Storage Tank #2',
      zone: 'ZONA_4_HILIR',
      source: 'VISION_DRONE',
      anomaly_type: 'ROOF_CORROSION_EARLY',
      severity: 0.78,
      message: 'Bercak korosi ringan',
      position_3d: [39.5, 0, -0.5],
      lat: 3.595205,
      lon: 98.672556,
      alt: 22,
      h3_index: '8b652a48a01dfff',
      detected_at: new Date().toISOString(),
      resolved_at: new Date().toISOString(),
    });
  });

  it('renders graceful WebGL unsupported error fallback when GPU context is unavailable', () => {
    vi.spyOn(webglUtils, 'isWebGLAvailable').mockReturnValue(false);

    render(<App />);

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/belum mendukung WebGL 3D/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Muat ulang tampilan 3D/i })).toBeInTheDocument();
  });

  it('renders brand, 3 global metrics, 4 zones, and supports keyboard navigation + X-Ray inspection', () => {
    vi.spyOn(webglUtils, 'isWebGLAvailable').mockReturnValue(true);

    render(<App />);

    expect(screen.getByRole('heading', { name: 'MILL-FLOW 3D' })).toBeInTheDocument();
    expect(screen.getByText('TBS Masuk')).toBeInTheDocument();
    expect(screen.getByText('Estimasi OER')).toBeInTheDocument();
    expect(screen.getByText('Stok CPO')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: '2' });
    expect(useMillStore.getState().activeView).toBe('ZONA_2_PROSES');

    fireEvent.keyDown(window, { key: 'x' });
    expect(useMillStore.getState().selectedAssetId).toBe('cpo_tank_02');
    expect(useMillStore.getState().xrayTankIds.cpo_tank_02).toBe(true);
    const inspector = screen.getByRole('complementary', {
      name: /Inspektor aset CPO Storage Tank #2/i,
    });
    expect(within(inspector).getByRole('heading', { name: 'CPO Storage Tank #2' })).toBeInTheDocument();
    expect(within(inspector).getByRole('button', { name: /Matikan X-Ray Tangki/i })).toBeInTheDocument();

    const tempSlider = screen.getByLabelText(/Suhu Heating Coil/i);
    fireEvent.change(tempSlider, { target: { value: '69' } });
    expect(useMillStore.getState().tick.assets.cpo_tank_02?.temp_c).toBe(69);
    expect(useMillStore.getState().tick.assets.cpo_tank_02?.status).toBe('CRITICAL');
    expect(screen.getByText('Kritis')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Kembali ke live/i }));
    expect(useMillStore.getState().tankOverrides.cpo_tank_02).toBeUndefined();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useMillStore.getState().selectedAssetId).toBeNull();
  });

  it('toggles simulation pause state from the top bar', () => {
    vi.spyOn(webglUtils, 'isWebGLAvailable').mockReturnValue(true);

    render(<App />);

    expect(screen.getByText('Simulasi Lokal')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Jeda$/i }));
    expect(useMillStore.getState().isPaused).toBe(true);
    expect(screen.getByText('Dijeda')).toBeInTheDocument();
  });

  it('switches between Day and Night lighting modes via button and N shortcut', () => {
    vi.spyOn(webglUtils, 'isWebGLAvailable').mockReturnValue(true);

    render(<App />);

    expect(useMillStore.getState().lightingMode).toBe('night');
    fireEvent.keyDown(window, { key: 'n' });
    expect(useMillStore.getState().lightingMode).toBe('day');
    expect(screen.getByText('Siang')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Siang/i }));
    expect(useMillStore.getState().lightingMode).toBe('night');
  });

  it('opens Spatial Anomalies drawer via A shortcut and reflects live Go WS connection', async () => {
    vi.spyOn(webglUtils, 'isWebGLAvailable').mockReturnValue(true);
    vi.spyOn(telemetryClient, 'connectTelemetryStream').mockImplementation((handlers) => {
      handlers.onStatus('live');
      return () => {};
    });
    vi.spyOn(telemetryClient, 'fetchSpatialAnomalies').mockResolvedValue({
      items: [
        {
          id: 101,
          asset_id: 'cpo_tank_02',
          asset_name: 'CPO Storage Tank #2',
          zone: 'ZONA_4_HILIR',
          source: 'VISION_DRONE',
          anomaly_type: 'ROOF_CORROSION_EARLY',
          severity: 0.78,
          message: 'Bercak korosi ringan pada tepi atap Tangki CPO #2',
          position_3d: [39.5, 0, -0.5],
          lat: 3.595205,
          lon: 98.672556,
          alt: 22.0,
          h3_index: '8b652a48a01dfff',
          detected_at: new Date().toISOString(),
        },
      ],
      total: 1,
      limit: 25,
      offset: 0,
    });

    render(<App />);

    expect(await screen.findByText('Go Live WS')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'a' });
    expect(await screen.findByText(/Bercak korosi ringan/i)).toBeInTheDocument();

    // Resolve anomaly directly from drawer
    fireEvent.click(screen.getByRole('button', { name: /Selesaikan anomali ROOF_CORROSION_EARLY/i }));
    await waitFor(() => {
      expect(useMillStore.getState().anomalies).toHaveLength(0);
    });
  });

  it('opens PiP Vision AI panel via V shortcut and projects scan result to 3D asset', async () => {
    vi.spyOn(webglUtils, 'isWebGLAvailable').mockReturnValue(true);
    vi.spyOn(visionClient, 'scanVisionCamera').mockResolvedValue({
      camera_id: 'cam_drone_tankfarm',
      scenario: 'anomaly',
      detector: 'opencv-heuristic',
      inference_ms: 8.4,
      total_ms: 14.2,
      forwarded_to_go: false,
      forwarded_count: 0,
      detections: [
        {
          bbox_2d: [280, 160, 82, 64],
          label: 'TANK_CORROSION',
          confidence: 0.91,
          severity: 0.91,
          asset_id: 'cpo_tank_02',
          zone: 'ZONA_4_HILIR',
          source: 'VISION_DRONE',
          position_3d: [40.2, 11.1, -0.2],
          lat: 3.595202,
          lon: 98.672562,
          alt: 23.1,
          h3_index: '8b652a48a01dfff',
          message: 'AI Drone mendeteksi korosi oksidasi pada permukaan atap Tangki CPO',
        },
      ],
    });

    render(<App />);

    fireEvent.keyDown(window, { key: 'v' });
    expect(await screen.findByText(/PiP Vision AI/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Pindai → 3D/i }));
    expect(await screen.findByText('TANK_CORROSION')).toBeInTheDocument();
    expect(useMillStore.getState().selectedAssetId).toBe('cpo_tank_02');
    expect(useMillStore.getState().anomalies[0]?.position_3d).toEqual([40.2, 11.1, -0.2]);
  });

  it('opens hidden Chaos Panel via Ctrl+Shift+C, triggers 3 faults, toggles H3/3DGS layers, and resets', async () => {
    vi.spyOn(webglUtils, 'isWebGLAvailable').mockReturnValue(true);

    render(<App />);

    // Open Chaos panel with Ctrl+Shift+C
    fireEvent.keyDown(window, { key: 'C', ctrlKey: true, shiftKey: true });
    expect(await screen.findByText(/Chaos \/ Fault Injection/i)).toBeInTheDocument();

    // Trigger all 3 crisis faults simultaneously (local fallback mode)
    const triggerAllBtn = screen.getByRole('button', { name: /Picu 3 Krisis/i });
    const resetAllBtn = screen.getByRole('button', { name: /Pulihkan Semua/i });
    fireEvent.click(triggerAllBtn);
    await waitFor(() => {
      expect(useMillStore.getState().activeChaos).toHaveLength(3);
      expect(resetAllBtn).not.toBeDisabled();
    });

    const stateAfter = useMillStore.getState();
    expect(stateAfter.tick.assets.sterilizer_01?.status).toBe('CRITICAL');
    expect(stateAfter.tick.assets.cpo_tank_02?.status).toBe('CRITICAL');
    expect(stateAfter.anomalies.length).toBeGreaterThanOrEqual(3);

    // Toggle H3 Heatmap (H), 3DGS Aerial Layer (G), and Performance HUD (P)
    fireEvent.keyDown(window, { key: 'h' });
    fireEvent.keyDown(window, { key: 'g' });
    fireEvent.keyDown(window, { key: 'p' });
    expect(useMillStore.getState().h3HeatmapEnabled).toBe(true);
    expect(useMillStore.getState().splatLayerEnabled).toBe(true);
    expect(useMillStore.getState().perfHudOpen).toBe(true);

    // Recover all faults cleanly AND auto-clear CHAOS alerts
    fireEvent.click(resetAllBtn);
    await waitFor(() => {
      expect(useMillStore.getState().activeChaos).toHaveLength(0);
      expect(useMillStore.getState().anomalies).toHaveLength(0);
      expect(useMillStore.getState().tick.assets.sterilizer_01?.status).toBe('OPTIMAL');
      expect(triggerAllBtn).not.toBeDisabled();
    });
  });

  it('switches Graphics Presets (Smooth/Medium/High/Ultra), toggles HDR/Bloom/Shadows, and runs Guided Demo Tour', async () => {
    vi.spyOn(webglUtils, 'isWebGLAvailable').mockReturnValue(true);

    render(<App />);

    // Open Graphics Settings via hotkey Q
    fireEvent.keyDown(window, { key: 'q' });
    expect(await screen.findByText(/Pengaturan Grafis 3D/i)).toBeInTheDocument();

    // Switch to Smooth preset -> disables HDR, Bloom, Shadows, Particles
    fireEvent.click(screen.getByRole('button', { name: /Smooth/i }));
    expect(useMillStore.getState().graphics.preset).toBe('smooth');
    expect(useMillStore.getState().graphics.hdr).toBe(false);
    expect(useMillStore.getState().graphics.bloom).toBe(false);
    expect(useMillStore.getState().graphics.shadows).toBe(false);

    // Switch to Ultra preset -> enables all features + 2048px shadow map
    fireEvent.click(screen.getByRole('button', { name: /Ultra/i }));
    expect(useMillStore.getState().graphics.preset).toBe('ultra');
    expect(useMillStore.getState().graphics.shadowMapSize).toBe(2048);

    // Toggle HDR Off -> switches preset to custom
    fireEvent.click(screen.getByRole('switch', { name: /HDR Tone Mapping/i }));
    expect(useMillStore.getState().graphics.preset).toBe('custom');
    expect(useMillStore.getState().graphics.hdr).toBe(false);

    // Start Guided Demo Tour via hotkey T, advance 1 step, and stop
    fireEvent.keyDown(window, { key: 't' });
    expect(await screen.findByText(/1\/8 · Overview Pabrik/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Babak demo berikutnya/i }));
    expect(await screen.findByText(/2\/8 · Zona 1/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Hentikan tur demo/i }));
    expect(useMillStore.getState().demoTourActive).toBe(false);

    // Open Shift Analytics & Time-Travel Replay via hotkey L
    fireEvent.keyDown(window, { key: 'l' });
    expect(await screen.findByText(/Analitik Shift & Replay/i)).toBeInTheDocument();
    const scrubber = screen.getByLabelText(/Slider Time-Travel Replay/i);
    fireEvent.change(scrubber, { target: { value: '2' } });
    expect(useMillStore.getState().replayIndex).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: /Kembali ke Live/i }));
    expect(useMillStore.getState().replayIndex).toBeNull();

    // Test Tropical Rain (R), Human Walkthrough Mode (F), and 1st/3rd Person toggle
    fireEvent.keyDown(window, { key: 'r' });
    expect(useMillStore.getState().weatherMode).toBe('rain');
    fireEvent.keyDown(window, { key: 'f' });
    expect(useMillStore.getState().cameraMode).toBe('walkthrough');
    expect(await screen.findByText(/Shift Lari/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /1st Person/i }));
    expect(useMillStore.getState().walkthroughPerspective).toBe('third');
    expect(screen.getByRole('button', { name: /3rd Avatar/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useMillStore.getState().cameraMode).toBe('orbit');
  });
});
