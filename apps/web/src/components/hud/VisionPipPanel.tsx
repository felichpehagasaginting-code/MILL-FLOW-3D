import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Crosshair, Radio, RefreshCw, X } from 'lucide-react';
import {
  checkVisionHealth,
  getVisionFrameUrl,
  scanVisionCamera,
  VISION_CAMERAS,
  type VisionCameraId,
  type VisionScanResult,
  type VisionScenario,
} from '../../services/visionClient';
import { useMillStore } from '../../store/useMillStore';

export function VisionPipPanel() {
  const isOpen = useMillStore((state) => state.visionPipOpen);
  const setVisionPipOpen = useMillStore((state) => state.setVisionPipOpen);
  const pushAnomalyAlert = useMillStore((state) => state.pushAnomalyAlert);
  const selectAsset = useMillStore((state) => state.selectAsset);

  const [cameraId, setCameraId] = useState<VisionCameraId>('cam_drone_tankfarm');
  const [scenario, setScenario] = useState<VisionScenario>('anomaly');
  const [tick, setTick] = useState(1);
  const [workerOnline, setWorkerOnline] = useState<boolean | null>(null);
  const [detectorName, setDetectorName] = useState<string>('opencv-heuristic');
  const [scanning, setScanning] = useState(false);
  const [autoScan, setAutoScan] = useState(false);
  const [lastResult, setLastResult] = useState<VisionScanResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const offlineCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const probeHealth = useCallback(() => {
    void checkVisionHealth()
      .then((h) => {
        setWorkerOnline(true);
        setDetectorName(h.detector);
        setErrorMsg(null);
      })
      .catch(() => {
        setWorkerOnline(false);
      });
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    probeHealth();
  }, [isOpen, probeHealth]);

  const handleScan = useCallback(async () => {
    setScanning(true);
    setErrorMsg(null);
    const nextTick = tick + 1;
    setTick(nextTick);

    try {
      const result = await scanVisionCamera(cameraId, scenario, true, nextTick);
      setWorkerOnline(true);
      setDetectorName(result.detector);
      setLastResult(result);

      if (result.detections.length > 0) {
        const top = result.detections[0];
        if (top) {
          // Ensure immediate 3D spatial pin even if Go backend happens to be offline
          if (!result.forwarded_to_go) {
            const camMeta = VISION_CAMERAS.find((c) => c.camera_id === cameraId);
            pushAnomalyAlert({
              type: 'ANOMALY_ALERT',
              id: `vision-${Date.now()}`,
              numeric_id: Date.now(),
              asset_id: top.asset_id,
              asset_name: camMeta?.shortName ?? top.asset_id,
              zone: top.zone,
              source: top.source,
              anomaly_type: top.label,
              severity: top.severity,
              position_3d: top.position_3d,
              h3_index: top.h3_index,
              message: top.message,
              detected_at: new Date().toISOString(),
            });
          }
          selectAsset(top.asset_id);
        }
      }
    } catch {
      setWorkerOnline(false);
      setErrorMsg(
        'Python Vision Worker belum aktif di localhost:8090. Jalankan uvicorn di services/vision untuk inferensi AI live.',
      );
    } finally {
      setScanning(false);
    }
  }, [cameraId, scenario, tick, pushAnomalyAlert, selectAsset]);

  // Optional continuous auto-scan loop every 4 seconds
  useEffect(() => {
    if (!isOpen || !autoScan || !workerOnline) {
      return;
    }
    const timer = setInterval(() => {
      void handleScan();
    }, 4000);
    return () => clearInterval(timer);
  }, [isOpen, autoScan, workerOnline, handleScan]);

  // Draw crisp offline fallback preview canvas so PiP never renders a broken <img>
  useEffect(() => {
    if (!isOpen || workerOnline !== false) {
      return;
    }
    const canvas = offlineCanvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    ctx.fillStyle = '#0B0F14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#243040';
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VISION WORKER OFFLINE (PORT 8090)', canvas.width / 2, canvas.height / 2 - 8);
    ctx.fillStyle = '#64748B';
    ctx.font = '11px monospace';
    ctx.fillText('cd services/vision && uvicorn app.main:app --port 8090', canvas.width / 2, canvas.height / 2 + 14);
  }, [isOpen, workerOnline, cameraId, scenario]);

  if (!isOpen) {
    return null;
  }

  const activeCamera = VISION_CAMERAS.find((c) => c.camera_id === cameraId) ?? VISION_CAMERAS[0];
  const frameUrl = getVisionFrameUrl(cameraId, scenario, tick);
  const topDet = lastResult?.detections[0];

  return (
    <aside
      aria-label="Picture-in-Picture Vision AI Feed"
      className="pointer-events-auto fixed inset-x-3 bottom-[4.75rem] z-20 max-h-[60dvh] overflow-y-auto rounded-lg border border-[#243040] bg-[#121820]/96 p-3 shadow-2xl thin-scroll sm:inset-x-auto sm:left-4 sm:bottom-[5.25rem] sm:w-[356px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#243040] pb-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Camera className="h-4 w-4 shrink-0 text-[#E5A00D]" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="truncate text-xs font-semibold text-[#EDF2F7]">
              PiP Vision AI · 2D→3D Bridge
            </h2>
            <p className="font-mono-num truncate text-[10px] text-[#94A3B8]">
              {workerOnline
                ? `LIVE · ${detectorName}`
                : workerOnline === false
                  ? 'OFFLINE · port 8090'
                  : 'Memeriksa worker…'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={probeHealth}
            aria-label="Periksa ulang Vision Worker"
            className="inline-flex h-10 w-10 items-center justify-center rounded border border-[#243040] bg-[#18212C] text-[#94A3B8] hover:border-[#3A4D66] hover:text-[#EDF2F7] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setVisionPipOpen(false)}
            aria-label="Tutup PiP Vision Feed"
            className="inline-flex h-10 w-10 items-center justify-center rounded border border-[#243040] bg-[#18212C] text-[#94A3B8] hover:border-[#3A4D66] hover:text-[#EDF2F7] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 3-Camera Selector */}
      <div className="mt-2.5 grid grid-cols-3 gap-1">
        {VISION_CAMERAS.map((cam) => {
          const active = cam.camera_id === cameraId;
          return (
            <button
              key={cam.camera_id}
              type="button"
              onClick={() => {
                setCameraId(cam.camera_id);
                setLastResult(null);
              }}
              aria-pressed={active}
              className={`h-9 truncate rounded border px-2 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#E5A00D] ${
                active
                  ? 'border-[#E5A00D] bg-[#E5A00D]/15 text-[#E5A00D]'
                  : 'border-[#243040] bg-[#18212C] text-[#94A3B8] hover:text-[#EDF2F7]'
              }`}
            >
              {cam.shortName}
            </button>
          );
        })}
      </div>

      {/* Live 16:9 Annotated Video Feed */}
      <div className="relative mt-2.5 aspect-video w-full overflow-hidden rounded border border-[#243040] bg-[#0B0F14]">
        {workerOnline ? (
          <img
            src={frameUrl}
            alt={`Feed kamera AI ${activeCamera?.name ?? cameraId}`}
            onError={() => setWorkerOnline(false)}
            className="h-full w-full object-cover"
          />
        ) : (
          <canvas
            ref={offlineCanvasRef}
            width={360}
            height={202}
            className="h-full w-full"
          />
        )}

        {lastResult && (
          <div className="font-mono-num absolute right-2 bottom-2 rounded border border-[#243040] bg-[#0B0F14]/90 px-2 py-0.5 text-[10px] text-[#EDF2F7]">
            {lastResult.inference_ms.toFixed(1)} ms
          </div>
        )}
      </div>

      {/* Scenario & Scan Controls */}
      <div className="mt-2.5 flex items-center gap-1.5">
        <label htmlFor="vision-scenario-select" className="sr-only">
          Skenario uji kamera
        </label>
        <select
          id="vision-scenario-select"
          value={scenario}
          onChange={(e) => {
            setScenario(e.target.value as VisionScenario);
            setTick((t) => t + 1);
          }}
          className="h-10 rounded border border-[#243040] bg-[#0B0F14] px-2 text-xs text-[#EDF2F7] focus-visible:outline-2 focus-visible:outline-[#E5A00D]"
        >
          <option value="anomaly">Skenario: Anomali</option>
          <option value="normal">Skenario: Normal</option>
          <option value="low_light_noise">Skenario: Noise Redup</option>
        </select>

        <button
          type="button"
          onClick={() => void handleScan()}
          disabled={scanning}
          className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded bg-[#E5A00D] px-3 text-xs font-semibold text-[#0B0F14] transition-colors hover:bg-[#F0AF22] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A00D]"
        >
          <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{scanning ? 'Memindai…' : 'Pindai → 3D'}</span>
        </button>

        <button
          type="button"
          onClick={() => setAutoScan((v) => !v)}
          aria-pressed={autoScan}
          title="Auto-scan setiap 4 detik"
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border transition-colors focus-visible:outline-2 focus-visible:outline-[#E5A00D] ${
            autoScan
              ? 'border-[#2BB673] bg-[#2BB673]/15 text-[#2BB673]'
              : 'border-[#243040] bg-[#18212C] text-[#94A3B8]'
          }`}
        >
          <Radio className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Detection Backprojection Readout */}
      {errorMsg && (
        <p role="alert" className="mt-2 rounded border border-[#E5484D]/40 bg-[#E5484D]/10 px-2.5 py-2 text-[11px] leading-snug text-[#EDF2F7]">
          {errorMsg}
        </p>
      )}

      {lastResult && !errorMsg && (
        <div className="mt-2 rounded border border-[#243040] bg-[#0B0F14] px-2.5 py-2 text-[11px]">
          {topDet ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#E5484D]">{topDet.label}</span>
                <span className="font-mono-num text-[#E5A00D]">
                  {(topDet.confidence * 100).toFixed(0)}% ·{' '}
                  {lastResult.forwarded_to_go ? 'Go WS OK' : 'Lokal'}
                </span>
              </div>
              <div className="font-mono-num text-[10px] text-[#94A3B8]">
                3D: ({topDet.position_3d[0].toFixed(1)}, {topDet.position_3d[1].toFixed(1)},{' '}
                {topDet.position_3d[2].toFixed(1)}) · H3: {topDet.h3_index.slice(0, 10)}…
              </div>
            </div>
          ) : (
            <div className="font-medium text-[#2BB673]">
              Aman — 0 anomali terdeteksi pada frame ini ({lastResult.inference_ms.toFixed(1)} ms)
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
