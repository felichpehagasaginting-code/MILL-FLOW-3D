import { useRef, useState } from 'react';
import { Flame, RotateCcw, ShieldAlert, Upload, X, Zap } from 'lucide-react';
import { useMillStore } from '../../store/useMillStore';
import type { ChaosScenario, ChaosTriggerType } from '../../types/mill';
import { MAX_SPLAT_FILE_BYTES, parseStandardSplatBuffer } from '../../utils/splatParser';

interface ScenarioButtonSpec {
  id: ChaosScenario;
  title: string;
  detail: string;
  assetId: string;
}

const CHAOS_SCENARIOS: readonly ScenarioButtonSpec[] = [
  {
    id: 'LOW_GRADE_TBS',
    title: 'Low-Grade TBS Batch',
    detail: 'Zona 1 · Buah mentah 18.5%, OER turun -3.4%',
    assetId: 'loading_ramp_01',
  },
  {
    id: 'STERILIZER_DROP',
    title: 'Sterilizer Pressure Drop',
    detail: 'Zona 2 · Tekanan Sterilizer #1 anjlok 1.05 bar',
    assetId: 'sterilizer_01',
  },
  {
    id: 'TANK_OVERHEAT',
    title: 'Tank #2 Overheat',
    detail: 'Zona 4 · Heating coil CPO #2 69.2 °C (Kritis)',
    assetId: 'cpo_tank_02',
  },
] as const;

export function ChaosPanel() {
  const isOpen = useMillStore((state) => state.chaosPanelOpen);
  const activeChaos = useMillStore((state) => state.activeChaos);
  const connectionMode = useMillStore((state) => state.connectionMode);
  const customSplatCloud = useMillStore((state) => state.customSplatCloud);
  const splatLayerEnabled = useMillStore((state) => state.splatLayerEnabled);

  const setChaosPanelOpen = useMillStore((state) => state.setChaosPanelOpen);
  const triggerChaos = useMillStore((state) => state.triggerChaos);
  const resetChaos = useMillStore((state) => state.resetChaos);
  const selectAsset = useMillStore((state) => state.selectAsset);
  const setCustomSplatCloud = useMillStore((state) => state.setCustomSplatCloud);

  const [busy, setBusy] = useState(false);
  const [splatError, setSplatError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) {
    return null;
  }

  const handleTrigger = async (scenario: ChaosTriggerType, focusAssetId?: string) => {
    setBusy(true);
    try {
      await triggerChaos(scenario);
      if (focusAssetId) {
        selectAsset(focusAssetId);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      await resetChaos();
    } finally {
      setBusy(false);
    }
  };

  const handleSplatUpload = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    setSplatError(null);
    if (file.size > MAX_SPLAT_FILE_BYTES) {
      setSplatError('Ukuran file .splat melebihi batas maksimum 100 MB.');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseStandardSplatBuffer(buffer, file.name);
      setCustomSplatCloud(parsed);
    } catch (err) {
      setSplatError(err instanceof Error ? err.message : 'Gagal membaca file .splat.');
    }
  };

  return (
    <aside
      aria-label="Panel Chaos dan Fault Injection"
      className="pointer-events-auto fixed inset-x-3 bottom-[4.75rem] z-30 max-h-[62dvh] overflow-y-auto rounded-lg border border-[#E5484D]/60 bg-[#121820]/98 p-4 shadow-2xl thin-scroll sm:inset-x-auto sm:left-4 sm:top-20 sm:bottom-auto sm:max-h-[calc(100dvh-10.5rem)] sm:w-[360px]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#243040] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#E5484D]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#EDF2F7]">Chaos / Fault Injection</h2>
            <kbd className="rounded border border-[#243040] bg-[#0B0F14] px-1.5 py-0.5 font-mono-num text-[10px] text-[#94A3B8]">
              Ctrl+Shift+C
            </kbd>
          </div>
          <p className="mt-1 text-xs text-[#94A3B8]">
            {connectionMode === 'live'
              ? 'Terhubung ke Go POST /api/chaos/trigger (simpan & broadcast WS)'
              : 'Mode standalone lokal (intervensi simulator browser)'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setChaosPanelOpen(false)}
          aria-label="Tutup panel Chaos"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border border-[#243040] bg-[#18212C] text-[#94A3B8] hover:border-[#3A4D66] hover:text-[#EDF2F7] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Individual Fault Triggers */}
      <div className="mt-3 space-y-2">
        {CHAOS_SCENARIOS.map((item) => {
          const isActive = activeChaos.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              disabled={busy}
              onClick={() => void handleTrigger(item.id, item.assetId)}
              className={`flex w-full items-center justify-between gap-2 rounded border p-3 text-left transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#E5A00D] ${
                isActive
                  ? 'border-[#E5484D] bg-[#E5484D]/15 text-[#EDF2F7]'
                  : 'border-[#243040] bg-[#0B0F14] text-[#EDF2F7] hover:border-[#E5484D]/60'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Flame
                    className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-[#E5484D]' : 'text-[#E5A00D]'}`}
                    aria-hidden="true"
                  />
                  <span>{item.title}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#94A3B8]">{item.detail}</p>
              </div>
              <span
                className={`shrink-0 rounded px-2 py-0.5 font-mono-num text-[10px] font-semibold ${
                  isActive
                    ? 'bg-[#E5484D] text-white'
                    : 'border border-[#243040] bg-[#18212C] text-[#94A3B8]'
                }`}
              >
                {isActive ? 'AKTIF' : 'PICU'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Stress Test All 3 & Full Recovery */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleTrigger('ALL_THREE')}
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded bg-[#E5484D] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#EF5A5F] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D]"
        >
          <Zap className="h-4 w-4" aria-hidden="true" />
          <span>Picu 3 Krisis</span>
        </button>

        <button
          type="button"
          disabled={busy || activeChaos.length === 0}
          onClick={() => void handleReset()}
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded border border-[#243040] bg-[#18212C] px-3 text-xs font-semibold text-[#EDF2F7] transition-colors hover:border-[#2BB673] hover:text-[#2BB673] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Pulihkan Semua</span>
        </button>
      </div>

      {/* Optional Local .splat Loader for Hybrid 3DGS Layer */}
      <div className="mt-4 border-t border-[#243040] pt-3">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#EDF2F7]">
          <span>Custom 3DGS File (.splat)</span>
          <span className="font-mono-num text-[10px] text-[#94A3B8]">
            {customSplatCloud
              ? `${customSplatCloud.count.toLocaleString('id-ID')} splats`
              : splatLayerEnabled
                ? 'Built-in 10k'
                : 'Nonaktif'}
          </span>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".splat"
            aria-label="Muat file 3DGS .splat lokal"
            className="hidden"
            onChange={(e) => void handleSplatUpload(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded border border-[#243040] bg-[#0B0F14] px-3 text-xs font-medium text-[#EDF2F7] hover:border-[#E5A00D] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
          >
            <Upload className="h-3.5 w-3.5 text-[#E5A00D]" aria-hidden="true" />
            <span>Muat File .splat Lokal</span>
          </button>
          {customSplatCloud && (
            <button
              type="button"
              onClick={() => setCustomSplatCloud(null)}
              className="h-10 rounded border border-[#243040] bg-[#18212C] px-2.5 text-xs text-[#94A3B8] hover:text-[#EDF2F7]"
            >
              Reset
            </button>
          )}
        </div>
        {splatError && (
          <p role="alert" className="mt-1.5 text-[11px] text-[#E5484D]">
            {splatError}
          </p>
        )}
      </div>
    </aside>
  );
}
