# MILL-FLOW 3D

Platform **Spatial Command Center 3D** berbasis web untuk memantau operasional Pabrik Kelapa Sawit (PKS) dari hulu ke hilir.

## Fitur Tersedia (Fase 1, Fase 2, Fase 3 & Fase 4)
- **Interactive 3D Viewport 4 Zona PKS:** Zona 1 (Weighbridge & Loading Ramp), Zona 2 (Sterilizer, Thresher, Digester & Screw Press), Zona 3 (Sand Trap, CST, Vacuum Dryer), dan Zona 4 (CPO Storage Tank Farm + Bundwall).
- **Mode Siang & Malam + Pencahayaan Pabrik Real-Life:** Toggle Siang/Malam (`N`) dengan 6 menara lampu sorot (*high-mast floodlights*), lampu jalan perimeter, lampu halangan cerobong, serta lampu truk yang menyala otomatis di malam hari.
- **Tekstur PBR Prosedural Menyeluruh:** Beton bersambungan, jalan aspal bermarka, pelat baja las tangki/sterilizer, atap bergelombang, garis hazard, tekstur buah TBS sawit, lahan perkebunan sawit, dan kolam IPAL.
- **Simulasi Truk TBS Real-Life (Timbang & Bongkar):** Truk TBS masuk ke Jembatan Timbang (papan LED bobot live + palang otomatis), mundur ke Loading Ramp, mengangkat bak hidrolik dan menjatuhkan muatan TBS ke hopper, lalu TBS mengalir lewat konveyor menuju Zona 2.
- **X-Ray Volumetric Tank Shader:** Dinding tangki CPO berubah menjadi Fresnel semi-transparan yang menyingkap cairan CPO beriak, koil pemanas internal, dan gradien suhu real-time (optimal 45–55 °C hingga peringatan overheat >65 °C).
- **Real-Time Go Telemetry Backbone & Spatial Query API (`services/telemetry`):**
  - Streaming WebSocket `TELEMETRY_TICK` (5 Hz) & `ANOMALY_ALERT` pada `ws://localhost:8080/ws/telemetry` dengan fallback otomatis ke simulasi lokal.
  - REST Spatial API (`GET /api/assets`, `GET /api/anomalies/spatial`, `GET /api/anomalies/h3-summary`, `POST /api/anomalies`, `POST/DELETE /api/tanks/{assetId}/override`, `GET /healthz`).
  - Dual storage: PostgreSQL 16 + PostGIS + `h3-pg` (`docker-compose.yml` + migrasi SQL) dan `MemoryStore` lokal.
- **Computer Vision Worker & 2D-to-3D Anomaly Bridge (`services/vision`):**
  - FastAPI + OpenCV + NumPy + ONNX Runtime (`OnnxYoloDetector` siap bobot `.onnx` + `OpenCvDefectDetector` default lokal) pada port `8090`.
  - Modul **2D-to-3D Backprojection** ($\mathbf{d}_{\text{world}} = R^T K^{-1} \mathbf{p}$ + ray-mesh intersection) untuk 3 kamera terkalibrasi (`CCTV Loading Ramp`, `Thermal Sterilizer`, `Aerial Drone Tank Farm`).
  - **Picture-in-Picture (PiP) Vision Feed (`V`)** di HUD yang terhubung real-time Python $\to$ Go $\to$ WebSocket $\to$ **Exact 3D Spatial Pin** pada permukaan mesin/tangki 3D.
- **Chaos / Fault Injection Demo Mode (`Ctrl+Shift+C` atau 3× tap badge `MF`):**
  - Endpoint Go Chaos Controller (`POST /api/chaos/trigger`, `POST /api/chaos/reset`, `GET /api/chaos/status`) + sinkronisasi simulasi lokal saat offline.
  - 3 skenario krisis mass-balance (*Low-Grade TBS Batch*, *Sterilizer Pressure Drop*, *Tank #2 Overheat*), tombol *Picu 3 Krisis* sekaligus, dan tombol *Pulihkan Semua*.
- **H3 Hexagonal 3D Heatmap Overlay (`H`):** Grid heksagonal 3D di atas tanah pabrik yang dirender dalam **1 draw call** (`THREE.InstancedMesh`), berubah warna & elevasi otomatis berdasarkan kepadatan anomali per sektor.
- **Hybrid 3DGS Aerial Terrain Layer (`G`):** Custom WebGL2 **3D Gaussian Splatting** shader (1 draw call) berisi ~10.000 splat udara kebun sawit eksterior bawaan, lengkap dengan *loader* file `.splat` lokal (format 32-byte standar, maks 100 MB).
- **Performance Profiling HUD (`P`) & Optimasi Scene:** Audit *real-time* FPS, frame time (ms), draw calls, dan triangles; 15 pohon sawit perimeter diinstancing ke 3 draw call; Vite manual chunk splitting (`three-core`, `r3f-drei`, `r3f-fiber`, `react-vendor`).
- **Camera Fly-To & Pintasan Keyboard:** Overview (`0`), Zona 1–4 (`1`–`4`), Siang/Malam (`N`), Anomali Spasial (`A`), Vision PiP (`V`), H3 Heatmap (`H`), Aerial 3DGS (`G`), Performance HUD (`P`), X-Ray tangki CPO (`X`), Chaos Panel (`Ctrl+Shift+C`), dan tutup panel (`Esc`).

## Prasyarat
- Node.js 22+ & pnpm 9+
- Go 1.24+ (untuk backend telemetri)
- Python 3.11+ & `uv` / `pip` (untuk vision worker)
- Docker Desktop (opsional untuk PostgreSQL/PostGIS/`h3-pg` & Redis)

## Menjalankan Lokal
1. **(Opsional) Database PostGIS + `h3-pg` & Redis via Docker:**
   ```bash
   docker compose up -d
   ```
2. **Jalankan Go Telemetry Backbone (port 8080):**
   ```bash
   cd services/telemetry
   go run ./cmd/server
   ```
3. **Jalankan Python Vision Worker (port 8090):**
   ```bash
   cd services/vision
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8090
   ```
4. **Jalankan Frontend 3D Command Center (port 5173):**
   ```bash
   pnpm install
   pnpm run dev
   ```

## Perintah Verifikasi
```bash
python scripts/check.py --all
```

## Struktur Workspace
- `apps/web` — Frontend 3D Command Center (React 19, TypeScript, Vite, R3F, Tailwind CSS)
- `services/telemetry` — Backend Go (WebSocket Hub, Physics Simulator, Spatial REST API, Dual Store, SQL Migrations)
- `services/vision` — Python Vision Worker (FastAPI, ONNX Runtime, OpenCV, 2D-to-3D Backprojection, Eval Suite)
- `infra/postgres` & `docker-compose.yml` — PostgreSQL 16 + PostGIS + `h3-pg` & Redis 7
- `docs/spec.md`, `docs/spec-phase-2.md`, `docs/spec-phase-3.md`, `docs/spec-phase-4.md` — Spesifikasi eksekusi lintas fase
