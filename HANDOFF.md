# Handoff
Task: Fase 2 — Real-Time Telemetry Backbone & Spatial DB (MILL-FLOW 3D)
Branch: feat/phase-2-telemetry-backbone
Selesai dan sudah diverifikasi:
- Infrastruktur lokal `docker-compose.yml` + `infra/postgres/Dockerfile` (PostgreSQL 16 + PostGIS 3.4 + `postgresql-16-h3`) + Redis 7 + `infra/postgres/init-db.sh`.
- Migrasi SQL berversi `0001_init_spatial.up/down.sql` & `0002_seed_mill_assets.up/down.sql` untuk 12 aset PKS (4 zona) dan `spatial_anomalies`.
- Backend Go (`services/telemetry`): Physics-Informed Telemetry Simulator, WebSocket Hub (`coder/websocket`, 5 Hz `TELEMETRY_TICK` & `ANOMALY_ALERT`), REST Spatial API (`chi/v5`), Dual Store (`PostgresStore` PostGIS/H3 + `MemoryStore` fallback), rate limiter & CORS allowlist.
- Integrasi Frontend (`apps/web`): WebSocket live client + auto-reconnect (`Go Live WS` vs `Simulasi Lokal`), drawer **Anomali Spasial & H3** (`A`) dengan filter zona/severity + fly-to, sinkronisasi tank override ke Go, dan *3D Spatial Anomaly Beacon*.
- Pembaruan `scripts/check.py` dan `.github/workflows/ci.yml` untuk otomatis menjalankan `go vet`, `go test`, dan `go build` di `services/telemetry`.
- Verifikasi: `pnpm run lint`, `pnpm run typecheck`, `pnpm run test` (14/14), `pnpm run build`, `go vet`, `go test` (8/8), `go build`, `python scripts/check.py --all`, dan E2E live Go server + Frontend di headless Chrome (`1440px` & `375px`).
Gagal / sudah dicoba:
- Eksekusi `docker compose up` & pengujian langsung terhadap daemon PostgreSQL/PostGIS belum bisa dijalankan di mesin ini karena Docker belum terinstall.
Langkah berikutnya:
- Merge `feat/phase-2-telemetry-backbone` ke `main` dan push ke GitHub jika disetujui.
- (Opsional) Install Docker Desktop dan jalankan `docker compose up -d` untuk memverifikasi `PostgresStore` secara live terhadap PostGIS + `h3-pg`.
- Lanjut ke Fase 3: Python Vision Worker (FastAPI + ONNX Runtime), 2D-to-3D Backprojection & PiP Vision Feed.
