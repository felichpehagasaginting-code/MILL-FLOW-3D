# MILL-FLOW 3D

Platform **Spatial Command Center 3D** berbasis web untuk memantau operasional Pabrik Kelapa Sawit (PKS) dari hulu ke hilir.

## Fitur Tersedia (Fase 1 & Fase 2)
- **Interactive 3D Viewport 4 Zona PKS:** Zona 1 (Weighbridge & Loading Ramp), Zona 2 (Sterilizer, Thresher, Digester & Screw Press), Zona 3 (Sand Trap, CST, Vacuum Dryer), dan Zona 4 (CPO Storage Tank Farm + Bundwall).
- **Mode Siang & Malam + Pencahayaan Pabrik Real-Life:** Toggle Siang/Malam (`N`) dengan 6 menara lampu sorot (*high-mast floodlights*), lampu jalan perimeter, lampu halangan cerobong, serta lampu truk yang menyala otomatis di malam hari.
- **Tekstur PBR Prosedural Menyeluruh:** Beton bersambungan, jalan aspal bermarka, pelat baja las tangki/sterilizer, atap bergelombang, garis hazard, tekstur buah TBS sawit, lahan perkebunan sawit, dan kolam IPAL.
- **Simulasi Truk TBS Real-Life (Timbang & Bongkar):** Truk TBS masuk ke Jembatan Timbang (papan LED bobot live + palang otomatis), mundur ke Loading Ramp, mengangkat bak hidrolik dan menjatuhkan muatan TBS ke hopper, lalu TBS mengalir lewat konveyor menuju Zona 2.
- **X-Ray Volumetric Tank Shader:** Dinding tangki CPO berubah menjadi Fresnel semi-transparan yang menyingkap cairan CPO beriak, koil pemanas internal, dan gradien suhu real-time (optimal 45–55 °C hingga peringatan overheat >65 °C).
- **Animated Process Flow Pipes:** Pipa penghubung antar zona dengan *UV-scrolling GLSL shader* yang kecepatan dan warnanya mengikuti laju aliran serta suhu proses.
- **Real-Time Go Telemetry Backbone & Spatial Query API (`services/telemetry`):**
  - Streaming WebSocket `TELEMETRY_TICK` (5 Hz) & `ANOMALY_ALERT` pada `ws://localhost:8080/ws/telemetry` dengan fallback otomatis ke simulasi lokal bila server belum dijalankan.
  - REST Spatial API (`GET /api/assets`, `GET /api/anomalies/spatial`, `GET /api/anomalies/h3-summary`, `POST /api/anomalies`, `POST/DELETE /api/tanks/{assetId}/override`, `GET /healthz`).
  - Dual storage: **PostgreSQL 16 + PostGIS + `h3-pg`** (via `docker-compose.yml` + migrasi SQL berversi) dan **MemoryStore** lokal agar bisa jalan dan dites langsung tanpa Docker.
  - Drawer **Anomali Spasial & H3** (`A`) di HUD + *3D Spatial Anomaly Beacon* pada aset berkeparahan tinggi.
- **Camera Fly-To & Pintasan Keyboard:** Overview (`0`), Zona 1–4 (`1`–`4`), Siang/Malam (`N`), Anomali Spasial (`A`), X-Ray tangki CPO (`X`), dan tutup panel (`Esc`).

## Prasyarat
- Node.js 22+ & pnpm 9+
- Go 1.24+ (untuk backend telemetri)
- Docker Desktop (opsional untuk PostgreSQL/PostGIS/`h3-pg` & Redis; tanpa Docker backend Go otomatis berjalan di mode `MemoryStore`)

## Menjalankan Lokal
1. **(Opsional) Jalankan PostgreSQL PostGIS + `h3-pg` & Redis via Docker:**
   ```bash
   docker compose up -d
   ```
2. **Jalankan Go Telemetry Backbone (port 8080):**
   ```bash
   cd services/telemetry
   go run ./cmd/server
   ```
3. **Jalankan Frontend 3D Command Center (port 5173):**
   ```bash
   pnpm install
   pnpm run dev
   ```

## Perintah Verifikasi
```bash
pnpm run lint
pnpm run typecheck
pnpm run test
pnpm run build
python scripts/check.py --all
```

## Struktur Workspace
- `apps/web` — Frontend 3D Command Center (React 19, TypeScript, Vite, Three.js / React Three Fiber, Tailwind CSS)
- `services/telemetry` — Backend Go (WebSocket Hub, Physics Simulator, Spatial REST API, Dual Store, SQL Migrations)
- `infra/postgres` — Dockerfile PostgreSQL 16 + PostGIS + `h3-pg` & init runner migrasi
- `docker-compose.yml` — Orkestrasi lokal PostgreSQL PostGIS/H3 + Redis 7
- `docs/spec.md` & `docs/spec-phase-2.md` — Spesifikasi eksekusi Fase 1 & Fase 2
