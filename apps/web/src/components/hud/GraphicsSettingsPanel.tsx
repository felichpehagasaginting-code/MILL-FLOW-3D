import { CloudRain, RotateCcw, Sliders, Sparkles, Sun, X } from 'lucide-react';
import { useMillStore } from '../../store/useMillStore';
import type { GraphicsPreset, ShadowMapResolution, SkyTimePreset } from '../../types/mill';

const SKY_TIME_OPTIONS: readonly { id: SkyTimePreset; label: string }[] = [
  { id: 'morning', label: 'Pagi' },
  { id: 'day', label: 'Siang' },
  { id: 'sunset', label: 'Senja' },
  { id: 'night', label: 'Malam' },
] as const;

interface PresetOption {
  id: Exclude<GraphicsPreset, 'custom'>;
  label: string;
  hint: string;
}

const PRESET_OPTIONS: readonly PresetOption[] = [
  { id: 'smooth', label: 'Smooth', hint: 'FPS Maks' },
  { id: 'medium', label: 'Medium', hint: 'Seimbang' },
  { id: 'high', label: 'High', hint: 'Default' },
  { id: 'ultra', label: 'Ultra', hint: 'Sinematik' },
] as const;

const SHADOW_SIZES: readonly ShadowMapResolution[] = [512, 1024, 2048] as const;

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

function ToggleRow({ label, description, checked, onToggle }: ToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded border border-[#243040] bg-[#0B0F14] px-3 py-2">
      <div className="min-w-0">
        <div className="text-xs font-medium text-[#EDF2F7]">{label}</div>
        <p className="text-[11px] text-[#94A3B8]">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onToggle}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D] ${
          checked
            ? 'border-[#2BB673] bg-[#2BB673]/30'
            : 'border-[#334155] bg-[#18212C]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
            checked ? 'translate-x-5 bg-[#2BB673]' : 'translate-x-1 bg-[#94A3B8]'
          }`}
        />
      </button>
    </div>
  );
}

export function GraphicsSettingsPanel() {
  const isOpen = useMillStore((state) => state.graphicsPanelOpen);
  const graphics = useMillStore((state) => state.graphics);
  const skyTime = useMillStore((state) => state.skyTime);
  const weatherMode = useMillStore((state) => state.weatherMode);
  const perfHudOpen = useMillStore((state) => state.perfHudOpen);

  const setGraphicsPanelOpen = useMillStore((state) => state.setGraphicsPanelOpen);
  const applyGraphicsPreset = useMillStore((state) => state.applyGraphicsPreset);
  const updateGraphicsSetting = useMillStore((state) => state.updateGraphicsSetting);
  const resetGraphicsSettings = useMillStore((state) => state.resetGraphicsSettings);
  const setSkyTime = useMillStore((state) => state.setSkyTime);
  const toggleWeatherMode = useMillStore((state) => state.toggleWeatherMode);
  const togglePerfHud = useMillStore((state) => state.togglePerfHud);

  if (!isOpen) {
    return null;
  }

  return (
    <aside
      aria-label="Pengaturan Kualitas Grafis 3D"
      className="pointer-events-auto fixed inset-x-3 bottom-[4.75rem] z-30 max-h-[64dvh] overflow-y-auto rounded-lg border border-[#243040] bg-[#121820]/98 p-4 shadow-2xl thin-scroll sm:inset-x-auto sm:right-4 sm:top-20 sm:bottom-auto sm:max-h-[calc(100dvh-10.5rem)] sm:w-[368px]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#243040] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#E5A00D]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#EDF2F7]">Pengaturan Grafis 3D</h2>
            <kbd className="rounded border border-[#243040] bg-[#0B0F14] px-1.5 py-0.5 font-mono-num text-[10px] text-[#94A3B8]">
              Q
            </kbd>
          </div>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Preset kualitas &amp; kontrol fitur WebGL (tersimpan otomatis)
          </p>
        </div>

        <button
          type="button"
          onClick={() => setGraphicsPanelOpen(false)}
          aria-label="Tutup pengaturan grafis"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border border-[#243040] bg-[#18212C] text-[#94A3B8] hover:border-[#3A4D66] hover:text-[#EDF2F7] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Dynamic Sky Time-of-Day & Tropical Rain Weather */}
      <div className="mt-3 rounded border border-[#243040] bg-[#0B0F14] p-2.5">
        <div className="flex items-center justify-between text-xs font-medium text-[#EDF2F7]">
          <span className="inline-flex items-center gap-1.5">
            <Sun className="h-3.5 w-3.5 text-[#E5A00D]" aria-hidden="true" />
            <span>Waktu Langit &amp; Cuaca</span>
          </span>
          <button
            type="button"
            aria-pressed={weatherMode === 'rain'}
            onClick={toggleWeatherMode}
            className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-semibold transition-colors ${
              weatherMode === 'rain'
                ? 'border-[#7CC4FA] bg-[#7CC4FA]/20 text-[#7CC4FA]'
                : 'border-[#243040] bg-[#18212C] text-[#94A3B8] hover:text-[#EDF2F7]'
            }`}
          >
            <CloudRain className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{weatherMode === 'rain' ? 'Hujan Aktif' : 'Hujan (R)'}</span>
          </button>
        </div>
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {SKY_TIME_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={skyTime === opt.id}
              onClick={() => setSkyTime(opt.id)}
              className={`h-8 rounded border text-xs font-medium transition-colors ${
                skyTime === opt.id
                  ? 'border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                  : 'border-[#243040] bg-[#121820] text-[#94A3B8] hover:text-[#EDF2F7]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quality Presets */}
      <div className="mt-3">
        <div className="flex items-center justify-between text-xs font-medium text-[#EDF2F7]">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#E5A00D]" aria-hidden="true" />
            <span>Preset Grafis</span>
          </span>
          {graphics.preset === 'custom' && (
            <span className="rounded border border-[#E5A00D]/50 bg-[#E5A00D]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#E5A00D]">
              Custom
            </span>
          )}
        </div>
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {PRESET_OPTIONS.map((opt) => {
            const active = graphics.preset === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => applyGraphicsPreset(opt.id)}
                className={`flex h-12 flex-col items-center justify-center rounded border px-1 text-center transition-colors focus-visible:outline-2 focus-visible:outline-[#E5A00D] ${
                  active
                    ? 'border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                    : 'border-[#243040] bg-[#0B0F14] text-[#EDF2F7] hover:border-[#3A4D66]'
                }`}
              >
                <span className="text-xs font-semibold">{opt.label}</span>
                <span className="text-[10px] text-[#94A3B8]">{opt.hint}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Granular Switches */}
      <div className="mt-3 space-y-2">
        <ToggleRow
          label="HDR Tone Mapping"
          description="ACES Filmic HDR untuk kontras cahaya siang/malam"
          checked={graphics.hdr}
          onToggle={() => updateGraphicsSetting('hdr', !graphics.hdr)}
        />
        <ToggleRow
          label="Bloom / Night Glow"
          description="Pendaran halo aditif pada lampu sorot, beacon & overheat"
          checked={graphics.bloom}
          onToggle={() => updateGraphicsSetting('bloom', !graphics.bloom)}
        />
        <ToggleRow
          label="Bayangan Dinamis (Shadows)"
          description="Shadow map real-time matahari, menara & tangki"
          checked={graphics.shadows}
          onToggle={() => updateGraphicsSetting('shadows', !graphics.shadows)}
        />
        {graphics.shadows && (
          <div className="flex items-center justify-between gap-2 rounded border border-[#243040] bg-[#0B0F14] px-3 py-2">
            <span className="text-[11px] text-[#94A3B8]">Resolusi Shadow Map</span>
            <div className="flex items-center gap-1">
              {SHADOW_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  aria-pressed={graphics.shadowMapSize === size}
                  onClick={() => updateGraphicsSetting('shadowMapSize', size)}
                  className={`h-7 rounded border px-2 font-mono-num text-[10px] font-semibold transition-colors ${
                    graphics.shadowMapSize === size
                      ? 'border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                      : 'border-[#243040] bg-[#18212C] text-[#94A3B8] hover:text-[#EDF2F7]'
                  }`}
                >
                  {size}px
                </button>
              ))}
            </div>
          </div>
        )}
        <ToggleRow
          label="Partikel Uap & Asap"
          description="Kepulan uap blowdown sterilizer & asap cerobong boiler"
          checked={graphics.particles}
          onToggle={() => updateGraphicsSetting('particles', !graphics.particles)}
        />
        <ToggleRow
          label="Refleksi Lingkungan PBR"
          description="Image-Based Lighting (IBL) untuk kilau pelat baja"
          checked={graphics.environmentReflections}
          onToggle={() =>
            updateGraphicsSetting('environmentReflections', !graphics.environmentReflections)
          }
        />
        <ToggleRow
          label="High-DPI / Retina Scaling"
          description="Tajamkan garis 3D di layar HiDPI (matikan untuk FPS ekstra)"
          checked={graphics.highDpi}
          onToggle={() => updateGraphicsSetting('highDpi', !graphics.highDpi)}
        />
        <ToggleRow
          label="Tampilkan FPS & Draw Calls"
          description="Overlay monitor performa WebGL real-time (tombol P)"
          checked={perfHudOpen}
          onToggle={togglePerfHud}
        />
      </div>

      {/* Footer reset */}
      <div className="mt-3 flex justify-end border-t border-[#243040] pt-3">
        <button
          type="button"
          onClick={resetGraphicsSettings}
          className="inline-flex h-9 items-center gap-1.5 rounded border border-[#243040] bg-[#18212C] px-3 text-xs font-medium text-[#94A3B8] hover:border-[#E5A00D] hover:text-[#EDF2F7]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset Default (High)</span>
        </button>
      </div>
    </aside>
  );
}
