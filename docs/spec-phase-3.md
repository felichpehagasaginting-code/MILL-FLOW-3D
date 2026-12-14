# Spec: MILL-FLOW 3D — Fase 3 (Computer Vision & 2D-to-3D Anomaly Bridge)

## Masalah, user, metrik sukses
- **Masalah:** Feed CCTV (Loading Ramp / Sterilizer) dan kamera drone (Tank Farm) masih berupa video 2D yang terpisah dari Digital Twin 3D. Operator dan inspektor aset tidak bisa langsung melihat koordinat 3D presisi dari batch TBS mentah, kebocoran uap, atau korosi atap tangki di dalam scene pabrik.
- **Target user:**
  1. **Aerial & Asset Inspector:** memetakan temuan inspeksi visual (korosi atap tangki, rembesan) dari gambar/video 2D langsung menjadi pin koordinat 3D + indeks H3.
  2. **Mill Manager / Process Engineer:** memantau mutu TBS masuk (*Visual Ripeness Grading*) dan anomali termal/uap langsung melalui jendela *Picture-in-Picture* (PiP) yang sinkron dengan 3D viewport.
  3. **Technical Evaluator (Demo):** menguji alur penuh **Python Vision $\to$ 2D-to-3D Backprojection $\to$ Go Backend $\to$ WebSocket `ANOMALY_ALERT` $\to$ 3D Spatial Pin**.
- **Metrik sukses Fase 3:**
  - **Akurasi Proyeksi 2D-to-3D:** Ray-mesh intersection ($\mathbf{d}_{\text{world}} = R^T K^{-1} \mathbf{p}$) memetakan piksel bounding box 2D ke permukaan aset 3D dengan galat $< 0.5\text{ m}$ dan `asset_id` 100% akurat pada 3 kamera terkalibrasi.
  - **Latensi Pipeline:** Inferensi + proyeksi + POST ke Go + broadcast WS $< 250\text{ ms}$ per frame (dilacak via field `inference_ms` & `total_ms`).
  - **Sinkronisasi PiP $\leftrightarrow$ 3D:** Saat anomali terdeteksi di PiP Vision Feed, bounding box 2D tampil di jendela PiP dan pin merah 3D langsung muncul berkedip tepat di titik benturan `position_3d` pada model pabrik serta tercatat di Go Store/PostGIS.
  - **Evaluasi Kualitas AI (`kit-ai`):** Evaluation test set mencakup kasus positif realistis **dan** kasus negatif/ambigu (TBS matang normal, atap bersih, noise confidence rendah) tanpa memicu false alarm.

## Scope (masuk / tidak masuk)
### Masuk (Fase 3)
- **Python Vision Worker (`services/vision/`):**
  - FastAPI + Uvicorn + OpenCV (`cv2`) + NumPy + ONNX Runtime + HTTPX di dalam virtual environment terisolasi (`services/vision/.venv`) dengan `pyproject.toml`.
  - **Swappable Detector Interface (`detector.py`, sesuai `kit-ai`):**
    - Antarmuka tunggal `VisionDetector` sehingga model dapat ditukar tanpa mengubah API maupun pipeline 3D.
    - **`OnnxYoloDetector`:** siap menjalankan bobot `.onnx` (YOLOv8) lewat `onnxruntime.InferenceSession` saat `VISION_MODEL_PATH` disediakan.
    - **`OpenCvDefectDetector` (default lokal tanpa bobot besar):** pemrosesan citra HSV/kontur nyata via OpenCV + NumPy pada frame kamera untuk mendeteksi `UNRIPE_TBS` (TBS mentah gelap/kehijauan), `TANK_CORROSION` (bercak karat coklat-oranye pada atap tangki), dan `STEAM_LEAK` (gumpalan uap putih pekat pada jalur sterilizer) lengkap dengan confidence score terkalibrasi.
  - **2D-to-3D Backprojection Module (`backprojection.py`):**
    - 3 profil kamera terkalibrasi (`K`, `R`, `t`) yang sesuai dengan koordinat 3D pabrik di `apps/web/src/domain/millAssets.ts`:
      1. `cam_loading_ramp_cctv` (Zona 1 — mengarah ke Loading Ramp bays)
      2. `cam_sterilizer_cctv` (Zona 2 — mengarah ke Sterilizer #1 & #2)
      3. `cam_drone_tankfarm` (Zona 4 — drone udara di atas CPO Storage Tank Farm)
    - Ray-casting presisi terhadap bounding primitives 3D pabrik (silinder tangki/sterilizer & AABB ramp) $\to$ titik benturan `(X, Y, Z)`, `asset_id`, koordinat WGS84 `(lat, lon, alt)`, dan `h3_index`.
  - **Synthetic Camera Renderer & Vision REST API (`main.py`):**
    - `GET /healthz` — status service, backend detektor (`onnx` / `opencv`), statistik latensi.
    - `GET /api/vision/cameras` — daftar 3 kamera terkalibrasi.
    - `GET /api/vision/frame/{camera_id}?scenario=...` — menghasilkan frame JPEG live dengan bounding box 2D + label + skor kepercayaan + proyeksi koordinat 3D.
    - `POST /api/vision/scan/{camera_id}` — menjalankan deteksi + 2D-to-3D backprojection pada frame live (atau frame unggahan `POST /api/vision/detect` dengan validasi MIME & batas ukuran 5 MB), memvalidasi structured output, lalu meneruskan anomali di atas ambang `confidence >= 0.55` ke Go Backend (`POST /api/anomalies`) dengan timeout `3s` & max 1 retry.
- **Pembaruan Kecil Go Backend (`services/telemetry/`):**
  - `POST /api/anomalies` menerima field opsional `position_3d: [x, y, z]` (divalidasi rentang koordinat kompleks pabrik) agar titik benturan 2D-to-3D dari Python tersimpan dan di-broadcast persis pada permukaan mesin/tangki (fallback ke pusat aset bila tidak dikirim).
- **Frontend Picture-in-Picture (PiP) Vision Feed & Exact 3D Pin (`apps/web/`):**
  - **PiP Vision Feed (`VisionPipPanel.tsx`, shortcut `V`):** Jendela video/feed live kompak di pojok kiri bawah (desktop) / sheet ringkas (mobile) dengan pilihan 3 kamera (`CCTV Loading Ramp`, `CCTV Sterilizer`, `Drone Tank Farm`), overlay bounding box 2D, pilihan skenario uji visual (*Normal*, *TBS Mentah*, *Korosi Atap Tangki*, *Kebocoran Uap*), indikator latensi (`ms`), dan tombol **"Pindai & Proyeksikan ke 3D"** + toggle auto-scan. Dilengkapi mode *fallback canvas* lokal yang informatif bila Python Vision Worker tidak sedang jalan.
  - **Exact 3D Spatial Pin (`SpatialAnomalyBeacons.tsx`):** Pin merah 3D berdenyut yang muncul tepat pada `position_3d` hasil backprojection di permukaan objek 3D; klik pin langsung menyorot & membuka inspektor aset.
- **Monorepo Checks (`scripts/check.py` & `.github/workflows/ci.yml`):**
  - Menambahkan deteksi `services/vision/pyproject.toml` untuk menjalankan `ruff check` dan `pytest` secara otomatis.

### Tidak masuk (ditunda ke Fase 4)
- Chaos / Fault Injection Panel (`Ctrl+Shift+C`) & `POST /api/chaos/trigger` (Fase 4).
- H3 Hexagonal 3D Heatmap Overlay di permukaan tanah (Fase 4).
- Hybrid 3D Gaussian Splatting (`.splat`) terrain layer (Fase 4).
- Training model YOLOv8 eksternal dengan dataset produksi.

## Alur utama dan edge case
1. **Live Vision Scan $\to$ 3D Beacon:** User membuka PiP Vision Feed (`V`) $\to$ memilih kamera (misal `Drone Tank Farm`) $\to$ klik **"Pindai & Proyeksikan ke 3D"** (atau aktifkan auto-scan) $\to$ Python menjalankan deteksi 2D + ray-mesh backprojection $\to$ mengirim ke Go `POST /api/anomalies` dengan `position_3d` $\to$ Go menyimpan & broadcast `ANOMALY_ALERT` lewat WebSocket $\to$ bounding box tampil di PiP **dan** pin merah 3D langsung berkedip di tepi atap Tangki CPO #2!
2. **Negative / Normal Case (Zero False Alarm):** Kamera mengarah ke batch TBS matang normal atau atap tangki bersih $\to$ detektor tidak menghasilkan deteksi di atas ambang confidence $\to$ tidak ada anomali palsu dikirim ke Go maupun 3D viewport; PiP menampilkan status hijau `Aman — tidak ada anomali`.
3. **Python Worker Offline Fallback:** Bila `services/vision` belum dijalankan lokal $\to$ PiP menampilkan status jelas (`Vision Worker Offline — Mode Simulasi PiP`) + tombol coba hubungkan ulang, sambil tetap memungkinkan simulasi visual PiP secara aman tanpa error konsol.
4. **Human-in-the-Loop Boundary (`kit-ai`):** AI Vision **hanya** mendeteksi, memproyeksikan koordinat 3D, dan memunculkan alert. Tidak ada aksi kendali mesin otomatis (katup, konveyor, atau stop produksi tetap dikendalikan manusia).

## Data, arsitektur, stack
### Keputusan arsitektur & trade-off
1. **Model Deteksi Fase 3:**
   - *Opsi A (Direkomendasikan):* Antarmuka `VisionDetector` yang swappable — `OnnxYoloDetector` (ONNX Runtime, aktif saat `VISION_MODEL_PATH` ada) + `OpenCvDefectDetector` (OpenCV + NumPy aktif default tanpa butuh file bobot puluhan MB di repo).
   - *Opsi B:* Wajib unduh bobot YOLOv8 eksternal sebelum service bisa jalan (menghambat pengujian lokal & CI).
2. **Isolasi Lingkungan Python:**
   - Virtual environment lokal `services/vision/.venv` (masuk `.gitignore`), memasang hanya paket ringan (`fastapi`, `httpx`, `ruff`) melengkapi `onnxruntime`, `opencv-python`, `numpy`, `uvicorn`, `pytest` yang sudah ada.

### Kontrak Payload (`POST /api/vision/scan/{camera_id}` response)
```json
{
  "camera_id": "cam_drone_tankfarm",
  "detector": "opencv-heuristic",
  "inference_ms": 14.2,
  "total_ms": 21.8,
  "forwarded_to_go": true,
  "detections": [
    {
      "bbox_2d": [288, 170, 96, 74],
      "label": "TANK_CORROSION",
      "confidence": 0.89,
      "asset_id": "cpo_tank_02",
      "position_3d": [39.6, 10.6, -0.4],
      "h3_index": "8b652a48a01dfff"
    }
  ]
}
```

### AI Scale Gate (`kit-ai`, skor 0–2, syarat lulus $\ge 6$ tanpa nilai 0)
- **Problem:** `2/2` — pemetaan visual 2D ke koordinat 3D pabrik menyelesaikan masalah nyata inspeksi aset & grading TBS.
- **Architecture & Data:** `2/2` — interface `VisionDetector` terpisah, output tervalidasi Pydantic, timeout + retry terbatas + fallback, trace latensi per request.
- **Model Selection:** `1/2` — OpenCV/NumPy default + swappable `OnnxYoloDetector` (siap naik ke `2/2` setelah bobot YOLOv8 khusus PKS dilatih).
- **Spend / User / Month:** `2/2` — $0 (inferensi CPU lokal, nol API LLM/Vision berbayar).
- **Total:** **7/8 (LULUS)**. Pemilik kesalahan deteksi: Asset Inspector / Process Engineer; operasional dapat dijalankan siapa saja lewat `README.md`.

## Arah desain (desktop dan mobile)
Tetap memakai token Industrial Dark Command Center yang sama (`#0B0F14`, `#121820`, `#243040`, `#EDF2F7`, `#94A3B8`, `#E5A00D`, `#2BB673`, `#E5484D`):
- **TopBar:** Tambah tombol ringkas **Vision PiP** (ikon kamera, shortcut `V`, touch target $\ge 44\text{px}$).
- **Desktop (`1440px`):** Jendela PiP kompak (`w-[340px]`) di pojok kiri bawah di atas ZoneDock (atau tersembunyi rapi jika panel Anomali kiri dibuka, agar nol tabrakan!). Menampilkan preview 16:9 kamera + bounding box 2D + selector 3 kamera + tombol pindai + trace latensi.
- **Mobile (`375px`):** Tampil sebagai bottom sheet eksklusif (membuka PiP menutup Inspector & Anomali), nol horizontal overflow.

## Security dan biaya
- **Biaya:** $0 (100% open-source lokal).
- **Security (`kit-security` & `kit-ai`):**
  - Output detektor dianggap *untrusted* dan divalidasi dengan schema Pydantic (label dari allowlist, `confidence` 0..1, koordinat `position_3d` dalam batas pabrik) sebelum dikirim ke Go Backend.
  - Upload gambar di `POST /api/vision/detect` dibatasi maksimal `5 MB`, cek magic bytes JPEG/PNG, tidak pernah disimpan ke path executable.
  - CORS allowlist via `ALLOWED_ORIGINS`, timeout HTTP outbound `3s` ke `GO_API_BASE_URL`, tidak ada secret di repo.

## Langkah kerja (slice kecil + cara verifikasi)
1. **Slice 1 — Setup `services/vision` & Go `position_3d` Support:** Buat `pyproject.toml`, venv lokal (`fastapi`, `httpx`, `ruff`), dan tambah dukungan `position_3d` opsional + validasi di `services/telemetry` Go.
   - *Verifikasi:* `go test ./...` & `pytest`.
2. **Slice 2 — 2D-to-3D Backprojection & Swappable Vision Detectors:** Implementasi `cameras.py`, `backprojection.py` ($\mathbf{d}_{\text{world}} = R^T K^{-1} \mathbf{p}$ + ray-mesh intersection), `detector.py` (`OnnxYoloDetector` + `OpenCvDefectDetector`), dan `synth_frames.py`.
   - *Verifikasi:* unit test akurasi proyeksi $< 0.5\text{ m}$ + evaluation test set (positif & negatif/ambigu).
3. **Slice 3 — FastAPI Vision Worker & Go Event Bridge:** Implementasi endpoint `/healthz`, `/api/vision/cameras`, `/api/vision/frame/{camera_id}`, `/api/vision/scan/{camera_id}`, `/api/vision/detect`, dan forwarder ke Go Backend + integration tests.
   - *Verifikasi:* `ruff check .` & `pytest`.
4. **Slice 4 — Frontend PiP Vision Feed & Exact 3D Spatial Pin:** Bangun `visionClient.ts`, `VisionPipPanel.tsx`, dan `SpatialAnomalyBeacons.tsx` (pin 3D presisi di permukaan aset) + UI tests.
   - *Verifikasi:* `pnpm run lint`, `pnpm run typecheck`, `pnpm run test`, `pnpm run build`.
5. **Slice 5 — Live 3-Service E2E Verification (Python + Go + Web) & CI Check:** Jalankan Python Vision Worker + Go Telemetry Server + `apps/web` bersamaan di headless Chrome (`1440px` & `375px`), klik pindai di PiP, verifikasi bounding box + pin 3D muncul sinkron + `python scripts/check.py --all`.

## Pertanyaan terbuka (butuh persetujuan sebelum coding)
1. Setuju kita pakai **swappable `VisionDetector`** (`OnnxYoloDetector` siap bobot `.onnx` + `OpenCvDefectDetector` berbasis OpenCV/NumPy aktif default) agar Fase 3 langsung bisa jalan nyata dan teruji end-to-end tanpa unduh file model besar?
2. Setuju kita buat virtual env terisolasi `services/vision/.venv` (pasang `fastapi`, `httpx`, `ruff` melengkapi `onnxruntime`/`cv2`/`numpy` yang sudah ada)?
3. Setuju kita perbarui [scripts/check.py](file:///F:/Projects/MILL-FLOW%203D/scripts/check.py) dan [.github/workflows/ci.yml](file:///F:/Projects/MILL-FLOW%203D/.github/workflows/ci.yml) agar otomatis menjalankan `ruff` & `pytest` untuk `services/vision/`?
