# MILL-FLOW 3D

Platform **Spatial Command Center 3D** berbasis web untuk memantau operasional Pabrik Kelapa Sawit (PKS) dari hulu ke hilir.

## Fitur Tersedia (Fase 1, Fase 2 & Fase 3)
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
- **Camera Fly-To & Pintasan Keyboard:** Overview (`0`), Zona 1–4 (`1`–`4`), Siang/Malam (`N`), Anomali Spasial (`A`), Vision PiP (`V`), X-Ray tangki CPO (`X`), dan tutup panel (`Esc`).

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
- `docs/spec.md`, `docs/spec-phase-2.md`, `docs/spec-phase-3.md` — Spesifikasi eksekusi lintas fase
