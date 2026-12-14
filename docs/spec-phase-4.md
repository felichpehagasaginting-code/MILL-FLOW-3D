# Spec: MILL-FLOW 3D — Fase 4 (Aerial 3DGS, H3 Heatmap, Chaos Demo Mode & Performance Polish)

## Masalah, user, metrik sukses
- **Masalah:** Setelah 3D command center (Fase 1), Go WebSocket backbone + PostGIS/H3 (Fase 2), dan Python Vision 2D-to-3D (Fase 3) selesai, sistem masih membutuhkan 4 kapabilitas penentu untuk demo eksekutif & kesiapan rilis:
  1. Cara instan menyimulasikan skenario krisis pabrik secara live (*Chaos / Fault Injection*) tanpa menunggu anomali acak.
  2. Visualisasi spasial kepadatan anomali per sektor langsung di atas permukaan pabrik (*H3 Hexagonal 3D Heatmap*).
  3. Layer rekonstruksi udara eksterior pabrik berbasis *3D Gaussian Splatting* (3DGS) yang bisa di-toggle tanpa merusak performa.
  4. Audit draw call, monitor performa real-time, dan optimasi bundle agar performa tetap $\ge 60\text{ FPS}$ bahkan saat 3 anomali krisis aktif bersamaan.
- **Target user:**
  1. **Executive / Technical Evaluator (Mode Demo):** memicu skenario krisis lewat *Chaos Panel* (`Ctrl+Shift+C`), melihat propagasi *mass balance* + X-Ray overheat + H3 heatmap secara live tanpa lag.
  2. **Mill Manager & Aerial Inspector:** memetakan hotspot anomali melalui overlay heksagonal H3 dan membandingkan model 3D modular dengan layer udara 3DGS eksterior.
- **Metrik sukses Fase 4:**
  - **Zero-Lag Chaos Demo (PRD Success Metric #3):** Memicu 3 skenario krisis bersamaan (`LOW_GRADE_TBS`, `STERILIZER_DROP`, `TANK_OVERHEAT`) tidak menurunkan performa, seluruh 3 anomali tercatat di Go Store/PostGIS & ter-broadcast lewat WebSocket `ANOMALY_ALERT`.
  - **End-to-End Traceability:** Mengaktifkan `LOW_GRADE_TBS` di Zona 1 secara matematis menurunkan OER dan memperlambat kenaikan stok CPO di Zona 4.
  - **Draw Call & Render Budget:** Optimasi `InstancedMesh` pada pohon sawit perimeter + H3 heatmap (1 draw call) + 3DGS Gaussian splat layer (1 draw call) menekan total WebGL draw calls secara signifikan (terukur langsung di Performance HUD `gl.info.render.calls`).
  - **Responsif & Zero Errors:** Semua layer baru + Chaos Panel + Performance HUD bersih di `1440px` & `375px` (`CONSOLE_ERRORS=0`, `PAGE_ERRORS=0`, nol horizontal overflow).

## Scope (masuk / tidak masuk)
### Masuk (Fase 4)
- **Chaos / Fault Injection Backend (`services/telemetry/`):**
  - `POST /api/chaos/trigger` menerima `{ "scenario": "LOW_GRADE_TBS" | "STERILIZER_DROP" | "TANK_OVERHEAT" | "ALL_THREE" }` (allowlist ketat + rate limited):
    - `LOW_GRADE_TBS`: `unripe_pct` Loading Ramp naik ke `18.5%` (`CRITICAL`), OER turun `-3.4%` sehingga laju produksi CPO ikut turun, simpan & broadcast anomali `LOW_GRADE_TBS` (sev `0.86`).
    - `STERILIZER_DROP`: tekanan `sterilizer_01` anjlok ke `1.05 bar` (`CRITICAL`, fase `"ALERT — Sudden Pressure Drop"`), simpan & broadcast anomali `PRESSURE_DROP` (sev `0.90`).
    - `TANK_OVERHEAT`: suhu *heating coil* `cpo_tank_02` melonjak ke `69.2 °C` (`CRITICAL`), FFA naik `4.15%`, otomatis mengaktifkan efek overheat pada X-Ray shader & pipa CPO, simpan & broadcast anomali `TANK_OVERHEAT` (sev `0.94`).
    - `ALL_THREE`: memicu ketiganya serentak untuk stress-test demo.
  - `POST /api/chaos/reset`: membersihkan seluruh fault aktif kembali ke kondisi `OPTIMAL` dan mem-broadcast `TELEMETRY_TICK` pulih.
  - `GET /api/chaos/status`: mengembalikan daftar skenario chaos yang sedang aktif.
  - Unit + integration tests di `services/telemetry` untuk setiap skenario & input invalid (`400`).
- **Hidden Chaos Control Panel (`apps/web/src/components/hud/ChaosPanel.tsx`):**
  - Tersembunyi default; dibuka lewat shortcut **`Ctrl+Shift+C`** (dan fallback tap 3× pada badge logo `MF` di perangkat mobile tanpa keyboard fisik).
  - Bekerja dalam 2 mode: memanggil `POST /api/chaos/trigger` & `/reset` saat `Go Live WS` aktif, atau langsung mengintervensi *local physics simulator* + store anomali saat mode offline/standalone.
  - Menampilkan tombol 3 skenario individual, tombol **"Picu 3 Krisis Sekaligus"**, tombol **"Pulihkan Semua"**, status fault aktif, dan tautan cepat ke aset terdampak.
- **H3 Hexagonal 3D Heatmap Overlay (`apps/web/src/components/scene/H3HeatmapLayer.tsx`, hotkey `H`):**
  - Grid heksagonal 3D berbasis **`THREE.InstancedMesh` (1 draw call)** yang terikat ke kepadatan & `max_severity` sel H3 dari `anomalies` / `h3Summary` di atas permukaan pabrik.
  - Tinggi prisma & skala warna reaktif (`#1E2E40` aman $\to$ `#E5A00D` sedang $\to$ `#E5484D` kritis berdenyut).
  - Toggle di HUD + legenda skala warna ringkas saat layer aktif.
- **Hybrid 3DGS Aerial Terrain Layer (`apps/web/src/components/scene/AerialSplatLayer.tsx`, hotkey `G`):**
  - Custom WebGL2 **Gaussian Splatting Shader** (`THREE.ShaderMaterial` dengan kernel Gaussian $\exp(-r^2 / 2\sigma^2)$ dalam **1 draw call**) tanpa dependensi eksternal berat.
  - Secara default merender ~18.000 splat rekonstruksi udara perimeter perkebunan sawit, topografi kontur, kanopi sawit padat, dan tanggul IPAL saat layer **3DGS Aerial (`G`)** diaktifkan.
  - Mendukung pemuatan file `.splat` standar (format 32-byte per splat Antimatter15/3DGS) secara lokal di browser via file picker (validasi ukuran maks `100 MB`, diproses 100% client-side di memori, tidak pernah diunggah ke server) atau lewat env `VITE_SPLAT_ASSET_URL`.
- **Performance Profiling, Draw-Call Optimization & Metadata Polish:**
  - Refaktor 15 pohon kelapa sawit di `MillEnvironment.tsx` dari ~225 individual meshes menjadi **`THREE.InstancedMesh` (3 draw calls)** untuk penghematan masif GPU.
  - **Performance Monitor HUD (`PerformanceHud.tsx`, hotkey `P` atau tampil otomatis saat Chaos Panel dibuka):** menampilkan live FPS, frame time (`ms`), draw calls (`gl.info.render.calls`), dan triangles (`gl.info.render.triangles`).
  - Optimasi pemisahan chunk Vite di `apps/web/vite.config.ts` serta penambahan metadata SEO/Open Graph di `apps/web/index.html` dan `apps/web/public/robots.txt` (`kit-deploy`).

### Tidak masuk (di luar v1.0)
- Autentikasi / RBAC pengguna & deployment cloud produksi (hanya dijalankan atas instruksi terpisah).
- Konversi/training file photogrammetry drone `.ply` berukuran ratusan MB menjadi `.splat` di server.

## Alur utama dan edge case
1. **Chaos Crisis Demo (`Ctrl+Shift+C`):** Evaluator menekan `Ctrl+Shift+C` $\to$ panel Chaos muncul $\to$ klik **"Picu 3 Krisis Sekaligus"** $\to$ dalam $< 100\text{ ms}$:
   - OER turun & TBS Loading Ramp berstatus `Kritis`,
   - Tekanan Sterilizer #1 anjlok & ring status merah,
   - Tangki CPO #2 memerah overheat `69.2 °C` dalam mode X-Ray,
   - 3 pin anomali 3D + 3 sel heksagonal H3 memerah serentak,
   - Performance HUD tetap menunjukkan draw calls rendah & rendering mulus!
2. **Pemulihan Cepat:** Klik **"Pulihkan Semua"** $\to$ simulator kembali ke kurva normal `OPTIMAL`.
3. **Toggle Layer Spasial (`H` & `G`):** Tekan `H` untuk menyalakan/mematikan **H3 Hexagonal Heatmap**; tekan `G` untuk menyalakan/mematikan **Hybrid 3DGS Aerial Layer** (atau muat file `.splat` lokal bila tersedia).
4. **Edge case file `.splat`:** Jika user memilih file bukan kelipatan 32 byte atau $> 100\text{ MB}$ $\to$ tampil pesan error jelas dalam bahasa Indonesia dan tetap mempertahankan layer 3DGS bawaan tanpa crash.

## Data, arsitektur, stack
### Keputusan arsitektur & trade-off
1. **Implementasi 3DGS Viewer (FR-07):**
   - *Opsi A (Direkomendasikan):* **Custom WebGL2 Gaussian Splatting Shader** (`1 draw call`, 0 dependensi berat baru, tanpa syarat header COOP/COEP `SharedArrayBuffer`, langsung menampilkan ~18.000 splat rekonstruksi udara perimeter PKS + mendukung load file `.splat` standar 32-byte secara lokal).
   - *Opsi B:* Menambah paket `@mkkellogg/gaussian-splats-3d` (~400 KB + butuh COOP/COEP headers + kosong tanpa file `.splat` eksternal).
2. **H3 Hexagonal Heatmap:**
   - Menggunakan **`THREE.InstancedMesh`** (bukan puluhan mesh `<mesh>` terpisah) yang memperbarui warna & tinggi skala langsung lewat `instanceMatrix` + `instanceColor`, menjaga overhead hanya **1 draw call**.

## Arah desain (desktop dan mobile)
Tetap menjaga disiplin visual Industrial Dark Command Center (tanpa menambah clutter pada tampilan default — Chaos Panel, H3 Heatmap, 3DGS Layer, dan Performance HUD semua bersifat *opt-in toggle*):
- **TopBar / ZoneDock:** Tambah kontrol layer spasial kompak (**H3** `H`, **3DGS** `G`) di dalam grup kontrol layer yang rapi tanpa memadati `TopBar` mobile `375px` (di mobile masuk ke `ZoneDock` scrollable bersama `Vision PiP`).
- **Chaos Panel (`Ctrl+Shift+C`):** Panel mengambang beraksen merah/amber industrial (`border-[#E5484D]/50`, `bg-[#121820]/96`) di kanan atas/bawah dengan tombol `>= 44px`, mudah ditutup dengan `Esc` atau `Ctrl+Shift+C`.
- **Performance HUD (`P`):** Pill monospace super ringkas di pojok kanan bawah di atas `ZoneDock` (`60 FPS · 16.6 ms · 68 calls`).

## Security dan biaya
- **Biaya:** $0 (0 dependensi berbayar, 0 layanan cloud eksternal).
- **Security (`kit-security` & `kit-deploy`):**
  - `POST /api/chaos/trigger` memakai allowlist skenario ketat, batas body `64 KB`, CORS allowlist, dan rate limiter per-IP.
  - File `.splat` lokal yang dipilih user divalidasi ukuran ($\le 100\text{ MB}$) & kelipatan 32 byte, dibaca murni di memori browser tanpa eksekusi kode atau upload.
  - Tidak ada secret baru di repo; `scripts/check.py --all` terus memvalidasi seluruh 3 stack.

## Langkah kerja (slice kecil + cara verifikasi)
1. **Slice 1 — Go Chaos Controller (`services/telemetry`):** Tambah state fault injection di `simulator.go` (termasuk propagasi *mass balance* `LOW_GRADE_TBS` $\to$ OER $\to$ CPO) + endpoint `POST /api/chaos/trigger`, `POST /api/chaos/reset`, `GET /api/chaos/status` + unit & integration tests.
   - *Verifikasi:* `go vet ./...` & `go test ./...`.
2. **Slice 2 — Frontend Chaos State, Local Fault Propagation & `ChaosPanel.tsx` (`Ctrl+Shift+C`):** Tambah client API chaos + fallback lokal + `ChaosPanel.tsx` + UI tests.
   - *Verifikasi:* `pnpm run test` & `pnpm run typecheck`.
3. **Slice 3 — H3 Hexagonal 3D Heatmap (`H3HeatmapLayer.tsx`, `H`) & Hybrid 3DGS Aerial Layer (`AerialSplatLayer.tsx`, `G`):** Implementasi `InstancedMesh` H3 hex grid reaktif + custom Gaussian Splatting shader + parser `.splat` lokal + unit test parser `.splat`.
   - *Verifikasi:* `pnpm run test`, `pnpm run typecheck`, `pnpm run build`.
4. **Slice 4 — Draw-Call Optimization (`InstancedMesh` Palm Trees), Performance HUD (`P`) & SEO/Bundle Polish:** Refaktor pohon sawit ke `InstancedMesh`, tambah `PerformanceHud.tsx`, tambah `robots.txt` & OG metadata, cek chunking Vite.
   - *Verifikasi:* `python scripts/check.py --all`.
5. **Slice 5 — Live E2E Chaos + H3 + 3DGS Verification (`1440px` & `375px`):** Jalankan Go + Web live, buka `Ctrl+Shift+C`, picu 3 krisis sekaligus, aktifkan H3 Heatmap (`H`) + 3DGS Layer (`G`) + Performance HUD (`P`), inspeksi screenshot desktop & mobile + draw call count.

## Pertanyaan terbuka (butuh persetujuan sebelum coding)
1. Setuju untuk **Hybrid 3DGS Layer (FR-07)** kita pakai **Opsi A (Custom WebGL2 Gaussian Splatting Shader, 1 draw call, zero heavy dependency, built-in ~18k aerial perimeter splats + loader file `.splat` lokal)** agar langsung jalan 60 FPS tanpa butuh file `.splat` raksasa di Git?
2. Apakah [docs/spec-phase-4.md](file:///F:/Projects/MILL-FLOW%203D/docs/spec-phase-4.md) ini sudah sesuai untuk langsung dieksekusi di branch `feat/phase-4-chaos-h3-3dgs`?
