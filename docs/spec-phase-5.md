# Technical Specification: Fase 5 — Production Polish, Graphics Engine, Historian & Industrial Readiness (MILL-FLOW 3D)

**Status:** Approved & In Execution  
**Branch:** `feat/phase-5-full-upgrade` (5 verified checkpoint commits, Wave 1–5)  
**Scope:** 14 upgrade items (`#1–#5`, `#7–#15`; `#6` intentionally excluded per user request) + Granular Graphics Settings Panel.

---

## Wave 1 — Data Integrity, Anomaly Lifecycle, WS State Sync & Security (`#1`, `#2`, `#3`, `#9`)
- **#1 Exact 3D Persistence in Postgres:** Migration `0003_anomaly_position_3d.{up,down}.sql` adds `position_3d DOUBLE PRECISION[3]` and partial active index on `spatial_anomalies`. `PostgresStore.CreateAnomaly` persists exact `position_3d`; `QueryAnomalies` uses `COALESCE(sa.position_3d[i], ma.position_3d[i])`.
- **#2 Anomaly Resolve Lifecycle:** `Repository.ResolveAnomaly(ctx, id)` & `ResolveAnomaliesByPrefix(ctx, prefix)`. REST `PATCH /api/anomalies/{id}/resolve`, WS event `ANOMALY_RESOLVED`, auto-resolve `CHAOS:` anomalies on `POST /api/chaos/reset`, and UI *"Selesaikan"* action on `AnomaliesDrawer.tsx`.
- **#3 Multi-Tab & Reconnect Sync:** `Hub.ServeWS` pushes initial `TELEMETRY_TICK`, `CHAOS_STATE`, and `TANK_OVERRIDES_STATE` snapshots; write endpoints broadcast `CHAOS_STATE` and `TANK_OVERRIDES_STATE`; frontend hydrates state on WS `onopen`.
- **#9 Security Hardening:** Optional `MILLFLOW_API_KEY` env check (constant-time comparison via `X-API-Key` or `Authorization: Bearer`) on Go write router & Python Vision write routes; standard security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`); periodic stale-IP eviction in `ipRateLimiter`.

## Wave 2 — Vision ONNX NMS + Letterbox & 1-Command DX (`#4`, `#7`)
- **#4 ONNX Post-Processing:** Aspect-ratio-preserving `_letterbox_resize` + exact inverse coordinate mapping + class-aware `cv2.dnn.NMSBoxes` in `OnnxYoloDetector` (`services/vision/app/detector.py`) with deterministic unit test suite `test_onnx_postprocess.py`.
- **#7 1-Command Local Orchestrator:** `scripts/dev.py` (`pnpm run dev:all`) auto-probes free ports (handles Windows port 8080 conflicts cleanly), injects consistent env URLs across Go, Python Vision, and Vite, streams prefixed logs, prints health banner, and handles graceful shutdown; includes `.env.example`.

## Wave 3 — 3D Optimization, Granular Graphics Settings, Realism, Toast/Audio & Auto-Demo (`#5`, `#10`, `#12`, `#8`)
- **#5 Draw-Call Instancing:** Shared geometries/materials (`sharedMaterials.ts`), `THREE.InstancedMesh` for TBS bunches (falling, conveyor, hopper) in `Zone1Upstream.tsx` and lamp poles/housings in `FactoryLighting.tsx` (targeting `< 220` Overview draw calls).
- **#12 Advanced 3D Realism + Graphics Quality Settings:**
  - Multi-truck arrival queue (`QueuedFfbTrucks`) reflecting `queue_trucks` metric.
  - 24-particle instanced `SterilizerSteamPlume` reacting to `Blowdown`/`Exhaust`/`STEAM_LEAK`/`PRESSURE_DROP`.
  - Custom lightweight additive night glow/bloom halos on floodlights, street lamps, aviation beacon, and overheating tanks.
  - **Graphics Settings Panel** (`GraphicsSettingsModal.tsx` / popover via `TopBar` gear icon, persisted in `localStorage`):
    - Presets: `Smooth`, `Medium`, `High`, `Ultra`
    - Granular toggles: `HDR Tone Mapping (On/Off)`, `Bloom / Glow (On/Off)`, `Shadows (On/Off)`, `Steam & Particles (On/Off)`, `High-DPI Scaling (On/Off)`.
- **#10 Critical Alert Toast & Industrial Audio:** Non-intrusive `CriticalAlertToast.tsx` with 1-click *"Inspeksi 3D"* fly-to + zero-dependency Web Audio synthesizer (`industrialAudio.ts`, muted by default, TopBar toggle).
- **#8 Guided Auto-Demo Storyboard (`T`):** 8-chapter choreographed ~75s showcase tour with subtitle pill and Pause/Next/Stop controls.

## Wave 4 — Shift Historian, Multi-Metric Trends, Time-Replay & Export (`#11`)
- Go thread-safe Ring Buffer Historian (`internal/historian`) storing 30 min at 1 Hz + full replay frames; REST `GET /api/telemetry/history`.
- Frontend `ShiftAnalyticsDrawer.tsx` (`L` hotkey): 4 live SVG area/line charts, interactive **Time-Travel Replay Scrubber** driving the 3D scene, **Export CSV** (UTF-8 BOM), and clean **Print/PDF Shift Report**.

## Wave 5 — Redis Event Bus, Production Dockerfiles, Hardened CI & MQTT SCADA (`#13`, `#14`, `#15`)
- **#13 Redis Bus:** Optional `REDIS_URL` Go Pub/Sub (`millflow:events`) & latest tick cache via `github.com/redis/go-redis/v9`; `docker-compose.yml` Redis `profiles: ["redis", "full"]`.
- **#14 Production Dockerfiles & CI:** Multi-stage Dockerfiles for Web (Nginx), Go (distroless), and Python (slim); GitHub Actions `go test -race`, PostGIS+H3 migration/integration job, and headless Playwright E2E job.
- **#15 MQTT/SCADA Provider & Mill Georeference:** `TelemetryProvider` interface (`SimulatorProvider` + optional `MqttScadaProvider` via `github.com/eclipse/paho.mqtt.golang`) and configurable `MILL_ORIGIN_LAT/LON/ALT` env across Go & Python.
