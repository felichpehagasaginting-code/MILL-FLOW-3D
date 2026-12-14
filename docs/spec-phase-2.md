# Spec: MILL-FLOW 3D — Fase 2 (Real-Time Telemetry Backbone & Spatial DB)

## Masalah, user, metrik sukses
- **Masalah:** Pada Fase 1, simulator fisika PKS masih berjalan lokal di browser sehingga data tidak tersinkronisasi lintas klien, belum ada penyimpanan historis anomali spasial (PostGIS + H3), dan belum ada kontrak backend siap pakai untuk Vision AI (Fase 3) maupun Chaos Mode (Fase 4).
- **Target user:**
  1. **Mill Manager / Process Engineer:** menerima telemetri proses real-time lintas 4 zona secara konsisten serta memfilter log anomali berdasarkan zona, radius, dan tingkat keparahan.
  2. **Asset Inspector & Technical Evaluator:** melihat level cairan tangki CPO 3D naik secara live dari backend Go, menginspeksi anomali spasial dari REST API, dan menguji sinkronisasi X-Ray lintas klien.
- **Metrik sukses Fase 2:**
  - **Latensi Real-Time:** Go WebSocket Hub mengalirkan `TELEMETRY_TICK` pada **5 Hz** (dapat diatur 5–10 Hz) dengan broadcast overhead `< 50 ms` dan end-to-end pembaruan visual `< 100 ms`.
  - **Mass Balance & Sinkronisasi:** Kenaikan stok CPO di tangki 3D mengikuti kalkulasi fisika Go (`TBS -> CPO`) dan kurva tekanan *triple-peak sterilizer* bergerak live di HUD tanpa lag.
  - **Spatial DB & Query API:** Skema PostGIS + `h3-pg` termigrasi dengan indeks GIST + H3; endpoint `GET /api/anomalies/spatial` dan `GET /api/anomalies/h3-summary` tervalidasi ketat, terpaginasi, dan lolos unit + integration tests (`go test -race`).
  - **Resiliensi Koneksi:** Frontend otomatis terhubung ke Go WebSocket dengan auto-reconnect; bila backend Go tidak aktif, UI memberi status eksplisit (`Simulasi Lokal`) tanpa crash.

## Scope (masuk / tidak masuk)
### Masuk (Fase 2)
- **Infrastruktur Docker Lokal:**
  - `docker-compose.yml` di root untuk PostgreSQL 16 + PostGIS + `h3-pg` (via `infra/postgres/Dockerfile` di atas `postgis/postgis:16-3.4`) dan Redis 7 (`redis:7-alpine`, siap untuk Fase 3).
  - Migrasi SQL berversi (up & down) di `services/telemetry/migrations/`:
    - `0001_init_spatial.up.sql` / `.down.sql` (`mill_assets`, `spatial_anomalies`, constraints, FK, indeks GIST & H3).
    - `0002_seed_mill_assets.up.sql` / `.down.sql` (seeding idempoten 12 aset PKS 4 zona + koordinat geografis & H3 index + contoh anomali awal opsional).
- **Backend Core Go (`services/telemetry/`):**
  - Physics-Informed Telemetry Simulator (siklus *triple-peak sterilizer* 2.8–3.0 bar + *mass balance* TBS $\to$ CPO + tank overrides).
  - WebSocket Hub (`GET /ws/telemetry`) dengan fan-out non-blocking (`TELEMETRY_TICK` & `ANOMALY_ALERT`) dan *graceful shutdown*.
  - Dual Storage Repository (`internal/store`):
    - **`PostgresStore`** (`pgx/v5`): query parameterized PostGIS (`ST_DWithin`, `ST_MakePoint`) & agregasi `h3_index` saat `DATABASE_URL` tersedia.
    - **`MemoryStore`** (fallback dev lokal saat `DATABASE_URL` kosong / `STORAGE_MODE=memory`): menyimpan 12 aset seed + log anomali dengan filter zona/radius (Haversine)/severity/H3 yang sama persis, sehingga seluruh backend + frontend bisa dijalankan dan diuji penuh meski Docker belum terinstall di mesin lokal.
  - REST Spatial API (`internal/api`) dengan validasi input ketat, paginasi (`limit`, `offset`), rate limit ringan pada write endpoint, dan format error JSON konsisten (`{ "error": { "code", "message" } }`):
    - `GET /healthz`
    - `GET /api/assets`
    - `GET /api/anomalies/spatial?zone=&asset_id=&min_severity=&lat=&lon=&radius_m=&limit=&offset=`
    - `GET /api/anomalies/h3-summary?zone=&min_severity=`
    - `POST /api/anomalies` (menyimpan anomali baru + broadcast `ANOMALY_ALERT` ke WebSocket Hub)
    - `POST /api/tanks/{assetId}/override` & `DELETE /api/tanks/{assetId}/override`
- **Integrasi Frontend (`apps/web/`):**
  - WebSocket Telemetry Client (`src/services/telemetryClient.ts`) yang langsung mengisi `useMillStore` dari stream Go (dengan auto-reconnect + indikator status koneksi `Go Live WS` / `Menghubungkan…` / `Simulasi Lokal` di `TopBar`).
  - Integrasi panel **Spatial Anomalies** (filter zona & severity minimum, loading/empty/error/success states, klik baris anomali untuk *fly-to* ke aset 3D terkait + penandaan beacon/status kritis di scene 3D saat `ANOMALY_ALERT` masuk).
  - Sinkronisasi slider uji tangki CPO ke endpoint `POST/DELETE /api/tanks/{assetId}/override` saat terhubung ke backend Go.
- **Monorepo Checks (butuh persetujuan ubah script cek):**
  - Penambahan deteksi `services/telemetry/go.mod` di [scripts/check.py](file:///F:/Projects/MILL-FLOW%203D/scripts/check.py) dan [.github/workflows/ci.yml](file:///F:/Projects/MILL-FLOW%203D/.github/workflows/ci.yml) agar `go vet` & `go test` otomatis jalan di pre-commit & CI.

### Tidak masuk (ditunda ke Fase 3–4)
- Python Vision AI Worker, ONNX Runtime, 2D-to-3D Backprojection, PiP camera feed (Fase 3).
- Chaos Panel `Ctrl+Shift+C` (`POST /api/chaos/trigger`), H3 3D Hexagonal Heatmap mesh overlay, 3DGS `.splat` terrain (Fase 4).
- Autentikasi multi-user / RBAC (belum masuk PRD v1.0).

## Alur utama dan edge case
1. **Live Telemetry Flow:** Go service aktif (`:8080`) $\to$ Frontend membuka WS `/ws/telemetry` $\to$ `TopBar` menampilkan badge `Go Live WS` $\to$ angka TBS, OER, stok CPO, kurva sterilizer, dan level cairan tangki CPO 3D bergerak sinkron dari backend Go.
2. **Spatial Anomaly Query & Fly-To:** User membuka drawer **Anomali Spasial** di HUD $\to$ memilih filter Zona atau Min. Severity $\to$ Frontend memanggil `GET /api/anomalies/spatial` $\to$ user klik satu anomali $\to$ kamera 3D *fly-to* ke aset terkait dan membuka Inspector.
3. **Real-Time Anomaly Event:** Saat `POST /api/anomalies` dipanggil (misal via curl atau nanti Python Vision Fase 3) $\to$ tersimpan ke DB/store $\to$ Go Hub broadcast `ANOMALY_ALERT` $\to$ Frontend menampilkan badge peringatan + memperbarui daftar anomali secara live.
4. **Offline Fallback:** Bila backend Go dimatikan atau belum dijalankan $\to$ WebSocket melakukan retry berkala dengan backoff, `TopBar` menampilkan status `Simulasi Lokal`, simulator lokal tetap menjaga 3D viewport interaktif, dan panel Anomali menampilkan error state informatif + tombol "Coba hubungkan ulang".

### Edge case & validasi API
- Query parameter tidak valid (`min_severity=2.5`, `radius_m=-10`, `zone=UNKNOWN`, `limit=9999`) $\to$ `400 Bad Request` dengan pesan terstruktur (tidak pernah stack trace).
- `asset_id` tidak dikenal pada `POST /api/anomalies` atau `POST /api/tanks/{assetId}/override` $\to$ `404 Not Found` / `400 Bad Request`.
- Klien WebSocket lambat (channel penuh) $\to$ koneksi lambat diputus dengan aman agar tidak memblokir broadcast ke klien lain.
- Shutdown server (`SIGINT`/`SIGTERM`) $\to$ menutup WS client, HTTP server, dan pool DB secara bersih.

## Data, arsitektur, stack
### Keputusan arsitektur & trade-off
1. **Dependensi Go:**
   - *Opsi A (Direkomendasikan):* `chi/v5` (router idiomatik standar `net/http`), `coder/websocket` (context-aware, penerus resmi `nhooyr.io/websocket`), `pgx/v5` (driver PostgreSQL/PostGIS performa tinggi dengan parameterized query). Ringan, zero bloat, terawat aktif.
   - *Opsi B:* Fiber + GORM (abstraksi lebih berat, kurang cocok untuk query spasial PostGIS/H3 mentah).
2. **Strategi Database Lokal (mengingat Docker belum terinstall di mesin ini):**
   - *Opsi A (Direkomendasikan):* `Store` interface dengan implementasi **`PostgresStore`** (PostGIS + H3 + `docker-compose.yml` + SQL migrations siap pakai begitu Docker/Postgres tersedia) **PLUS `MemoryStore`** untuk dev lokal & CI unit/integration test tanpa ketergantungan daemon Docker.
   - *Opsi B:* Wajib Docker/Postgres sejak awal (memblokir verifikasi lokal sebelum user menginstall Docker Desktop).

### Skema Database (`0001_init_spatial.up.sql`)
Selaras dengan [technical_specification_spec.md](file:///F:/Projects/MILL-FLOW%203D/technical_specification_spec.md):
- `mill_assets`: `asset_id VARCHAR(64) PRIMARY KEY`, `name`, `zone` (CHECK 4 zona), `asset_type`, `position_3d DOUBLE PRECISION[3]`, `geom GEOMETRY(PointZ, 4326)`, `h3_index H3INDEX`, `metadata JSONB`, `created_at TIMESTAMPTZ`.
- `spatial_anomalies`: `id BIGSERIAL PRIMARY KEY`, `asset_id REFERENCES mill_assets(asset_id) ON DELETE RESTRICT`, `source` (CHECK `VISION_DRONE | VISION_CCTV | TELEMETRY_SENSOR | MANUAL_TEST`), `anomaly_type`, `severity DOUBLE PRECISION CHECK (severity >= 0.0 AND severity <= 1.0)`, `message TEXT`, `geom GEOMETRY(PointZ, 4326)`, `h3_index H3INDEX`, `snapshot_url TEXT`, `detected_at TIMESTAMPTZ DEFAULT NOW()`, `resolved_at TIMESTAMPTZ`.
- Indeks: `GIST (geom)` pada kedua tabel, B-tree pada `(h3_index)`, `(zone)`, `(asset_id, detected_at DESC)`, `(severity)`.

## Arah desain (desktop dan mobile)
Tetap menggunakan 6 token warna Industrial Dark Command Center dari Fase 1 (`#0B0F14`, `#121820`, `#243040`, `#EDF2F7`, `#94A3B8`, `#E5A00D`, `#2BB673`, `#E5484D`) tanpa menambah clutter di viewport 3D:
- **TopBar:** Indikator status koneksi diperkaya menjadi `Go Live WS` (hijau), `Menghubungkan…` (amber), atau `Simulasi Lokal` (slate), plus tombol toggle ringkas **Anomali** dengan badge jumlah anomali aktif.
- **Panel Anomali Spasial:**
  - *Desktop (`1440px`):* Drawer kiri collapsible (`w-[340px]`), tidak tumpang tindih dengan Asset Inspector di kanan. Filter zona + slider/pilihan min. severity + list anomali berpaginasi + ringkasan H3 per zona.
  - *Mobile (`375px`):* Bottom sheet eksklusif (membuka panel Anomali menutup Inspector agar tidak bertumpuk), touch target $\ge 44\text{px}$, nol horizontal scroll.
- **3D Visual Beacon:** Aset yang memiliki anomali aktif (severity $\ge 0.7$) menampilkan marker/ring berdenyut merah di scene 3D.

## Security dan biaya
- **Biaya:** $0 (100% open-source: Go, PostgreSQL/PostGIS, `h3-pg`, Redis).
- **Security (`kit-security`):**
  - Parameterized SQL queries 100% via `pgx/v5` (nol string concatenation SQL).
  - Validasi schema ketat untuk semua query param & JSON body (batas panjang string, rentang koordinat lat/lon, rentang severity `0..1`, batas body `64 KB`).
  - CORS origin berbasis env `ALLOWED_ORIGINS` (default `http://localhost:5173,http://127.0.0.1:5173`), bukan wildcard untuk endpoint write.
  - Rate limiting per-IP sederhana pada `POST /api/anomalies` & `POST /api/tanks/*/override`.
  - Seluruh konfigurasi sensitif (`DATABASE_URL`, `REDIS_URL`) hanya via environment variable dan didokumentasikan di `.env.example` (tidak pernah di-commit ke git).
  - Catatan: autentikasi API belum masuk scope PRD v1.0 (hanya dijalankan di jaringan lokal/demo); token API dapat dipasang sebagai middleware di Fase berikutnya sebelum ekspos publik.

## Langkah kerja (slice kecil + cara verifikasi)
1. **Slice 1 — Infrastruktur Docker & Migrasi SQL:** Buat `docker-compose.yml`, `infra/postgres/Dockerfile`, dan migrasi berversi `0001` & `0002` (up/down + rollback notes).
   - *Verifikasi:* validasi sintaks SQL & konsistensi 12 `asset_id` dengan frontend.
2. **Slice 2 — Go Service Core, Simulator & Dual Store:** Inisialisasi `services/telemetry/go.mod`, simulator fisika Go (mass balance + triple-peak), `Store` interface (`PostgresStore` + `MemoryStore`), dan unit tests.
   - *Verifikasi:* `go vet ./...` dan `go test -race ./...`.
3. **Slice 3 — WebSocket Hub & REST Spatial Query API:** Implementasi `GET /ws/telemetry`, `GET /api/assets`, `GET /api/anomalies/spatial`, `GET /api/anomalies/h3-summary`, `POST /api/anomalies`, `POST/DELETE /api/tanks/{assetId}/override`, rate limiter, CORS, dan integration tests `httptest`.
   - *Verifikasi:* `go test -race ./...` + smoke test live server (`curl` + WebSocket).
4. **Slice 4 — Integrasi Frontend (`apps/web`) & Panel Anomali Spasial:** Hubungkan WebSocket client + fallback lokal, tambah Spatial Anomalies drawer (desktop & mobile) + 3D anomaly beacon + UI tests.
   - *Verifikasi:* `pnpm run lint`, `pnpm run typecheck`, `pnpm run test`, `pnpm run build`.
5. **Slice 5 — End-to-End Live Verification (Go + Web) & Checks:** Jalankan Go server live + `apps/web` di headless Chrome (`1440px` & `375px`) untuk memastikan badge `Go Live WS`, telemetri live, query anomali, dan update `scripts/check.py` / CI (bila disetujui).
   - *Verifikasi:* screenshot `1440px` & `375px` terhubung ke Go server live + `python scripts/check.py --all`.

## Pertanyaan terbuka (butuh persetujuan sebelum coding)
1. Karena **Docker & PostgreSQL belum terinstall** di mesin lokal ini, setuju kita gunakan **dual repository (`PostgresStore` PostGIS/H3 + `MemoryStore` dev fallback)** plus `docker-compose.yml` & SQL migrations, agar Go backend + WebSocket + Spatial API bisa langsung jalan dan teruji penuh lokal sekarang juga?
2. Setuju kita perbarui [scripts/check.py](file:///F:/Projects/MILL-FLOW%203D/scripts/check.py) dan [.github/workflows/ci.yml](file:///F:/Projects/MILL-FLOW%203D/.github/workflows/ci.yml) agar otomatis menjalankan `go vet` & `go test` pada `services/telemetry/`?
3. Apakah [docs/spec-phase-2.md](file:///F:/Projects/MILL-FLOW%203D/docs/spec-phase-2.md) ini sudah oke untuk langsung mulai eksekusi di branch `feat/phase-2-telemetry-backbone`?
