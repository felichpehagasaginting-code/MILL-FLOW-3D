# Handoff
Task: Fase 5 — 14 Comprehensive Upgrades + Granular Graphics Settings Engine (MILL-FLOW 3D)
Branch: feat/phase-5-full-upgrade (5 verified checkpoint commits: Wave 1 - Wave 5)
Selesai:
- Wave 1 (#1, #2, #3, #9): Migrasi `0003_anomaly_position_3d` + `PostgresStore` exact `position_3d`, `PATCH /api/anomalies/{id}/resolve` + auto-clear `CHAOS:` + UI tombol Selesai, multi-tab WS handshake (`CHAOS_STATE`, `TANK_OVERRIDES_STATE`), optional `MILLFLOW_API_KEY`, HTTP security headers, dan eviction `ipRateLimiter`.
- Wave 2 (#4, #7): YOLOv8 ONNX `letterbox_resize` + `cv2.dnn.NMSBoxes` (`test_onnx_postprocess.py`), orkestrator lokal 1 perintah `pnpm run dev:all` (`scripts/dev.py` dengan auto-fallback port 8080) + `.env.example`.
- Wave 3 (#5, #8, #10, #12): Instancing penuh lampu sorot/lampu jalan/TBS jatuh/konveyor/ban truk antrean/asap boiler/20-partikel uap sterilizer, panel Pengaturan Grafis (`Q`: Preset Smooth/Medium/High/Ultra + HDR/Bloom/Shadows/Particles/IBL/HiDPI), Critical Alert Toast + Web Audio API opsional, dan Tur Demo Otomatis 8 babak (`T`).
- Wave 4 (#11): Go Ring-Buffer Historian (`GET /api/telemetry/history`), `ShiftAnalyticsDrawer` (`L`) dengan 4 grafik SVG tren, Time-Travel 3D Replay Scrubber, Export CSV (UTF-8 BOM) & Cetak/PDF.
- Wave 5 (#13, #14, #15): Redis Pub/Sub & latest tick cache (`internal/bus`), `docker-compose.yml` Redis profiles, adapter MQTT/SCADA (`internal/provider`) + georeferensi dinamis `MILL_ORIGIN_LAT/LON/ALT`, multi-stage production Dockerfiles, dan CI upgrade (`go test -race`, PostGIS integration, Playwright E2E).
Langkah berikutnya:
- Merge `feat/phase-5-full-upgrade` ke `main` dan push ke GitHub setelah user menyetujui.
