import type { GraphicsPreset, GraphicsSettings } from '../types/mill';

export const GRAPHICS_STORAGE_KEY = 'millflow_graphics_v1';

export const GRAPHICS_PRESETS: Record<Exclude<GraphicsPreset, 'custom'>, GraphicsSettings> = {
  smooth: {
    preset: 'smooth',
    hdr: false,
    bloom: false,
    shadows: false,
    shadowMapSize: 512,
    particles: false,
    highDpi: false,
    environmentReflections: false,
    maxQueuedTrucks: 1,
  },
  medium: {
    preset: 'medium',
    hdr: true,
    bloom: false,
    shadows: true,
    shadowMapSize: 1024,
    particles: true,
    highDpi: false,
    environmentReflections: true,
    maxQueuedTrucks: 2,
  },
  high: {
    preset: 'high',
    hdr: true,
    bloom: true,
    shadows: true,
    shadowMapSize: 1024,
    particles: true,
    highDpi: true,
    environmentReflections: true,
    maxQueuedTrucks: 2,
  },
  ultra: {
    preset: 'ultra',
    hdr: true,
    bloom: true,
    shadows: true,
    shadowMapSize: 2048,
    particles: true,
    highDpi: true,
    environmentReflections: true,
    maxQueuedTrucks: 3,
  },
};

export const DEFAULT_GRAPHICS_SETTINGS: GraphicsSettings = { ...GRAPHICS_PRESETS.high };

export function loadSavedGraphicsSettings(): GraphicsSettings {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_GRAPHICS_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(GRAPHICS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_GRAPHICS_SETTINGS };
    }
    const parsed = JSON.parse(raw) as Partial<GraphicsSettings>;
    const preset: GraphicsPreset =
      parsed.preset === 'smooth' ||
      parsed.preset === 'medium' ||
      parsed.preset === 'high' ||
      parsed.preset === 'ultra' ||
      parsed.preset === 'custom'
        ? parsed.preset
        : 'high';
    const shadowSize =
      parsed.shadowMapSize === 512 || parsed.shadowMapSize === 1024 || parsed.shadowMapSize === 2048
        ? parsed.shadowMapSize
        : DEFAULT_GRAPHICS_SETTINGS.shadowMapSize;
    const maxTrucks =
      parsed.maxQueuedTrucks === 1 || parsed.maxQueuedTrucks === 2 || parsed.maxQueuedTrucks === 3
        ? parsed.maxQueuedTrucks
        : DEFAULT_GRAPHICS_SETTINGS.maxQueuedTrucks;

    return {
      preset,
      hdr: typeof parsed.hdr === 'boolean' ? parsed.hdr : DEFAULT_GRAPHICS_SETTINGS.hdr,
      bloom: typeof parsed.bloom === 'boolean' ? parsed.bloom : DEFAULT_GRAPHICS_SETTINGS.bloom,
      shadows: typeof parsed.shadows === 'boolean' ? parsed.shadows : DEFAULT_GRAPHICS_SETTINGS.shadows,
      shadowMapSize: shadowSize,
      particles:
        typeof parsed.particles === 'boolean' ? parsed.particles : DEFAULT_GRAPHICS_SETTINGS.particles,
      highDpi: typeof parsed.highDpi === 'boolean' ? parsed.highDpi : DEFAULT_GRAPHICS_SETTINGS.highDpi,
      environmentReflections:
        typeof parsed.environmentReflections === 'boolean'
          ? parsed.environmentReflections
          : DEFAULT_GRAPHICS_SETTINGS.environmentReflections,
      maxQueuedTrucks: maxTrucks,
    };
  } catch {
    return { ...DEFAULT_GRAPHICS_SETTINGS };
  }
}

export function saveGraphicsSettings(settings: GraphicsSettings): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(GRAPHICS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}
