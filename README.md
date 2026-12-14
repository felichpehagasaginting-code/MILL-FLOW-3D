# MILL-FLOW 3D

Platform **Spatial Command Center 3D** berbasis web untuk memantau operasional Pabrik Kelapa Sawit (PKS) dari hulu ke hilir.

## Fitur Tersedia (Fase 1 – Fase 7 Complete)
- **Interactive 3D Viewport 4 Zona PKS:** Zona 1 (Weighbridge & Loading Ramp), Zona 2 (Sterilizer, Thresher, Digester & Screw Press), Zona 3 (Sand Trap, CST, Vacuum Dryer), dan Zona 4 (CPO Storage Tank Farm + Bundwall).
- **Mode Siang & Malam + Pencahayaan Pabrik Real-Life:** Toggle Siang/Malam (`N`) dengan 6 menara lampu sorot (*high-mast floodlights*), lampu jalan perimeter, lampu halangan cerobong, glow/bloom malam aditif, serta lampu truk yang menyala otomatis di malam hari.
- **Tekstur PBR Prosedural & Realisme Industri:** Beton bersambungan, jalan aspal bermarka, pelat baja las tangki/sterilizer, atap bergelombang, garis hazard, buah TBS sawit, antrean multi-truk dinamis, kepulan 20-partikel uap blowdown sterilizer, dan asap cerobong boiler.
- **Simulasi Truk TBS Real-Life (Timbang & Bongkar):** Truk TBS masuk ke Jembatan Timbang (papan LED bobot live + palang otomatis), mundur ke Loading Ramp, mengangkat bak hidrolik dan menjatuhkan muatan TBS ke hopper, lalu TBS mengalir lewat konveyor menuju Zona 2.
- **X-Ray Volumetric Tank Shader:** Dinding tangki CPO berubah menjadi Fresnel semi-transparan yang menyingkap cairan CPO beriak, koil pemanas internal, dan gradien suhu real-time (optimal 45–55 °C hingga peringatan overheat >65 °C).
- **Real-Time Go Telemetry Backbone, Historian & Spatial API (`services/telemetry`):**
  - Streaming WebSocket `TELEMETRY_TICK` (5 Hz), `ANOMALY_ALERT`, `ANOMALY_RESOLVED`, `CHAOS_STATE`, & `TANK_OVERRIDES_STATE` untuk sinkronisasi multi-tab real-time.
  - REST API: `GET /api/assets`, `GET /api/telemetry/history`, `GET /api/anomalies/spatial`, `GET /api/anomalies/h3-summary`, `POST /api/anomalies`, `PATCH /api/anomalies/{id}/resolve`, `POST/DELETE /api/tanks/{assetId}/override`, `GET/POST /api/chaos/*`, `GET /healthz`.
  - Dual storage (PostgreSQL 16 + PostGIS + `h3-pg` dengan migrasi `0001`–`0003` termasuk `position_3d` presisi, plus `MemoryStore` lokal), Redis Event Bus opsional (`REDIS_URL`), adapter **MQTT/SCADA** (`MQTT_BROKER_URL`), georeferensi dinamis (`MILL_ORIGIN_LAT/LON/ALT`), serta proteksi opsional `MILLFLOW_API_KEY`.
- **Computer Vision Worker & 2D-to-3D Anomaly Bridge (`services/vision`):**
  - FastAPI + OpenCV + NumPy + ONNX Runtime (`OnnxYoloDetector` dengan *letterbox resize* + `cv2.dnn.NMSBoxes`, plus `OpenCvDefectDetector` default lokal) pada port `8090`.
  - **2D-to-3D Backprojection** ($\mathbf{d}_{\text{world}} = R^T K^{-1} \mathbf{p}$ + ray-mesh intersection) + **PiP Vision AI (`V`)** $\to$ **Exact 3D Spatial Pin**.
- **Chaos Demo Mode (`Ctrl+Shift+C` / 3× tap badge `MF`), H3 Heatmap (`H`) & Hybrid 3DGS (`G`):**
  - 3 skenario krisis mass-balance (*Low-Grade TBS Batch*, *Sterilizer Pressure Drop*, *Tank #2 Overheat*), `Picu 3 Krisis`, dan `Pulihkan Semua` (otomatis me-resolve alert `CHAOS:`).
  - H3 Hexagonal 3D Heatmap (1 draw call `InstancedMesh`) & Hybrid 3DGS Aerial Terrain shader (1 draw call, ~10k splat bawaan + loader `.splat` 32-byte lokal).
- **Pengaturan Grafis 3D (`Q`), Analitik Shift (`L`), Tur Demo (`T`) & Audio Industri:**
  - Preset grafis **`Smooth` / `Medium` / `High` / `Ultra`** + toggle granular (**HDR Tone Mapping**, **Bloom / Night Glow**, **Shadows & Resolusi Shadow Map**, **Partikel Uap & Asap**, **Refleksi PBR**, **High-DPI**) yang tersimpan di `localStorage`.
  - **Analitik Shift & Time-Travel Replay 3D (`L`):** 4 grafik tren SVG real-time, slider replay 3D, **Export CSV** (UTF-8 BOM) & **Cetak / Simpan PDF**.
  - **Tur Demo Otomatis (`T`):** Storyboard 8 babak untuk presentasi live + Toast Alarm Kritis 1-klik *"Inspeksi 3D"* + audio industri Web Audio API (senyap secara default).
- **Realisme 3D Lanjutan (Fase 6 — 10 Upgrade Visual & Imersi):**
  - **Sky Dome Atmosferik GLSL & Hujan Tropis (`R`):** 4 profil waktu (`Pagi` / `Siang` / `Senja` / `Malam`) lengkap dengan awan dinamis, bintang malam, 850-streak hujan tropis instanced, dan jalan aspal/beton basah memantul saat hujan.
  - **Air Kolam IPAL GLSL & Surface Aerators:** Shader riak air dua kolam effluent + 2 surface aerator berputar aktif.
  - **Arsitektur Industri, Lori & Perimeter:** Rangka baja portal & truss Zona 2–3, tangga spiral + pagar kuning melingkari Tangki CPO #1–#3, catwalk operator, lori buah (*fruit cages*) rel sterilizer, truk tangki CPO ekspor + lengan pengisian, pagar keliling instanced, pos satpam + palang otomatis, dan monumen gerbang `"MILL-FLOW 3D"`.
  - **Kinematika Mesin, Drone 3D & Efek Fisik Krisis:** Drum Thresher berputar sesuai RPM, motor Digester, kipas pendingin CST, lampu status 3-warna (*stack lights*), Drone Inspeksi 3D otonom dengan frustum pemindai laser, thermal shimmer + rotary red bundwall beacons saat Tank #2 Overheat, semburan uap samping saat Sterilizer Pressure Drop, serta perubahan tekstur TBS mentah saat Low-Grade TBS.
  - **Ground Contact Shadows & Mode Jalan Kaki Manusia (`F`):** Bayangan kontak AO lembut + fisika berjalan manusiawi (`WASD`, `Shift` lari, `Space` lompat + gravitasi, `C` jongkok, *head-bobbing*, collider solid + tangga spiral tangki CPO bisa dinaiki), Hybrid Pointer Lock (`Esc` lepas) + *click-drag*, toggle **1st-Person / 3rd-Person Avatar Operator K3** (`Tab`), **Senter Helm (`B`)**, audio langkah kaki berbasis permukaan (Beton/Rumput/Tangga Baja), inspeksi `[E]`, serta Touch D-Pad di mobile.
- **Grafis & Tekstur PBR Lanjutan (Fase 7 — 10 Upgrade Visual):**
  - **Sobel Tangent-Space Normal Maps & Steel Metalness Map** (`proceduralTextures.ts`), **GLSL Soft-Particle Volumetric Smoke & Steam Plumes** (`VolumetricPlume.tsx`), dan **Selective `UnrealBloomPass` Post-Processing** bawaan Three.js (aktif di `High`/`Ultra`, nonaktif di `Smooth`/`Bloom: Off`).
  - **Curved Oil-Palm Trees + Wind Sway** & semak tropis (`TropicalVegetation.tsx`), **Industrial Weathering, Tire Tracks & K3 Floor Decals** (`IndustrialDecalsLayer.tsx`), serta **Rain Puddles GLSL Raindrop Ripple Shader** (`RainPuddlesLayer.tsx`) saat hujan (`R`).
  - **Sky-Synced Dynamic IBL + Sun God-Rays**, **Instanced Micro-Props** (katup roda merah, panel SCADA LED, tabung APAR merah, drum oli), **3D Curved Tank Stencils (`CPO-01/02/03`) + Zone Wayfinding + Live LED K3 Safety Marquee**, dan **Ergonomic PBR K3 Operator Avatar** (HT radio + tablet inspeksi).
- **Pintasan Keyboard:** Overview (`0`), Zona 1–4 (`1`–`4`), Siang/Malam (`N`), Hujan Tropis (`R`), Mode Jalan Kaki (`F`), 1st/3rd Person (`Tab`), Senter Helm (`B`), Inspeksi Dekat (`E`), Anomali (`A`), Vision PiP (`V`), Laporan & Replay (`L`), Tur Demo (`T`), Pengaturan Grafis (`Q`), H3 Heatmap (`H`), Aerial 3DGS (`G`), Performance HUD (`P`), X-Ray tangki CPO (`X`), Chaos Panel (`Ctrl+Shift+C`), dan tutup panel / keluar (`Esc`).

## Prasyarat
- Node.js 22+ & pnpm 10+
- Go 1.24+ (untuk backend telemetri)
- Python 3.11+ & `uv` / `pip` (untuk vision worker)
- Docker Desktop (opsional untuk PostgreSQL/PostGIS/`h3-pg` & Redis)

## Menjalankan Lokal (1 Perintah — Direkomendasikan)
```bash
pnpm install
pnpm run dev:all
```
Orkestrator `scripts/dev.py` otomatis mendeteksi bentrok port (termasuk port `8080` di Windows), menyalakan Go Telemetry + Python Vision + Vite secara paralel, dan menyinkronkan URL antar-service. Salin `.env.example` ke `.env` untuk kustomisasi env.

### Menjalankan Service Secara Terpisah
1. **(Opsional) Database PostGIS + `h3-pg` via Docker (`--profile full` untuk menyalakan Redis):**
   ```bash
   docker compose up -d
   # atau termasuk Redis event bus:
   docker compose --profile full up -d
   ```
2. **Go Telemetry Backbone:** `cd services/telemetry && go run ./cmd/server`
3. **Python Vision Worker:** `cd services/vision && .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8090`
4. **Frontend 3D HUD:** `pnpm run dev`

## Perintah Verifikasi
```bash
python scripts/check.py --all
```

## Struktur Workspace
- `apps/web` — Frontend 3D Command Center + production Nginx `Dockerfile`
- `services/telemetry` — Backend Go (WebSocket Hub, Simulator & MQTT Provider, Historian, Redis Bus, Spatial API, Dual Store, SQL Migrations `0001`–`0003`, distroless `Dockerfile`)
- `services/vision` — Python Vision Worker (FastAPI, ONNX Runtime + Letterbox/NMS, OpenCV, 2D-to-3D Backprojection, Eval Suite, slim `Dockerfile`)
- `scripts/dev.py` & `scripts/check.py` — Orkestrator lokal 1-perintah & verifikasi multi-stack + secret scan
- `infra/postgres` & `docker-compose.yml` — PostgreSQL 16 + PostGIS + `h3-pg` & optional Redis 7
- `docs/spec.md` – `docs/spec-phase-7.md` — Spesifikasi eksekusi lintas fase
