import { render, screen, fireEvent, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { useMillStore } from './store/useMillStore';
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
      xrayTankIds: {},
      tankOverrides: {},
      isPaused: false,
    });
    vi.restoreAllMocks();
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

    // Navigate to Zone 2 via keyboard hotkey '2'
    fireEvent.keyDown(window, { key: '2' });
    expect(useMillStore.getState().activeView).toBe('ZONA_2_PROSES');

    // Trigger X-Ray inspection on CPO Tank #2 via hotkey 'x'
    fireEvent.keyDown(window, { key: 'x' });
    expect(useMillStore.getState().selectedAssetId).toBe('cpo_tank_02');
    expect(useMillStore.getState().xrayTankIds.cpo_tank_02).toBe(true);
    const inspector = screen.getByRole('complementary', { name: /Inspektor aset CPO Storage Tank #2/i });
    expect(within(inspector).getByRole('heading', { name: 'CPO Storage Tank #2' })).toBeInTheDocument();
    expect(within(inspector).getByRole('button', { name: /Matikan X-Ray Tangki/i })).toBeInTheDocument();

    // Adjust heating coil temperature slider into overheat range (>65 C)
    const tempSlider = screen.getByLabelText(/Suhu Heating Coil/i);
    fireEvent.change(tempSlider, { target: { value: '69' } });
    expect(useMillStore.getState().tick.assets.cpo_tank_02?.temp_c).toBe(69);
    expect(useMillStore.getState().tick.assets.cpo_tank_02?.status).toBe('CRITICAL');
    expect(screen.getByText('Kritis')).toBeInTheDocument();

    // Reset override back to live simulation
    fireEvent.click(screen.getByRole('button', { name: /Kembali ke live/i }));
    expect(useMillStore.getState().tankOverrides.cpo_tank_02).toBeUndefined();

    // Press Escape to close Asset Inspector
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useMillStore.getState().selectedAssetId).toBeNull();
  });

  it('toggles simulation pause state from the top bar', () => {
    vi.spyOn(webglUtils, 'isWebGLAvailable').mockReturnValue(true);

    render(<App />);

    expect(screen.getByText('Simulasi Live')).toBeInTheDocument();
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
});
