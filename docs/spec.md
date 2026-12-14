# Spec: MILL-FLOW 3D — Fase 1 (Spatial Command Center & Interactive 3D PKS)

## Masalah, user, metrik sukses
- **Masalah:** Pemantauan Pabrik Kelapa Sawit (PKS) secara konvensional terpecah antara inspeksi fisik lapangan dan dashboard SCADA 2D yang tidak memberi konteks spasial lintas zona (hulu ke hilir).
- **Target user:**
  1. **Mill Manager / Process Engineer:** memantau alur 4 zona PKS, status mesin, dan kapasitas tangki CPO secara cepat.
  2. **Aerial & Asset Inspector:** mengidentifikasi aset dan anomali pada koordinat 3D.
  3. **Executive / Technical Evaluator (Mode Demo):** menilai kapabilitas Digital Twin dalam 3 detik pertama melalui navigasi 4 zona dan mode X-Ray tangki CPO.
- **Metrik sukses Fase 1:**
  - **3-Second Hook:** alur 4 zona PKS hulu-ke-hilir langsung terbaca saat halaman terbuka.
  - **Performa:** rendering stabil $\ge 60\text{ FPS}$ pada 1080p di browser modern (WebGL2).
  - **Interaktivitas:** *camera fly-to* mulus ke 4 zona + overview + aset terpilih; mode **X-Ray Volumetric Tank** menampilkan level cairan CPO dan gradien suhu *heating coil* secara reaktif.
  - **Responsif & Andal:** UI layak pakai di desktop (`1440px`) dan mobile (`375px`), serta lolos `lint`, `typecheck`, `test`, dan `build`.

## Scope (masuk / tidak masuk)
### Masuk (Fase 1)
- Fondasi monorepo (`pnpm` workspace) dengan `apps/web` (React + TypeScript + Vite + R3F + Tailwind CSS) serta script proxy di root `package.json` agar [scripts/check.py](file:///F:/Projects/MILL-FLOW%203D/scripts/check.py) dan CI langsung berjalan.
- Viewport 3D interaktif 4 zona PKS modular (masing-masing mesin punya `asset_id` unik):
  1. **Zona 1 (Hulu):** Weighbridge, truk TBS, Loading Ramp.
  2. **Zona 2 (Proses):** Sterilizer (triple-peak), Thresher, Digester, Screw Press.
  3. **Zona 3 (Pemurnian):** Sand Trap Tank, Continuous Settling Tank (CST), Vacuum Dryer.
  4. **Zona 4 (Hilir):** CPO Storage Tank Farm (3 tangki timbun + bundwall).
- **Camera Fly-To Controller:** transisi mulus antar Overview, Zona 1–4, dan fokus aset, plus pintasan keyboard (`0`, `1`–`4`, `X`, `Esc`).
- **X-Ray Volumetric Tank Shader (GLSL):** dinding tangki CPO Fresnel semi-transparan + kolom cairan CPO dinamis (tinggi mengikuti `level_pct`, riak permukaan, gradien warna mengikuti `temp_c`).
- **Animated Flow Pipes (GLSL):** pipa penghubung antar zona dengan *UV-scrolling shader* yang kecepatan & warnanya mengikuti `flow_rate` dan `temp_c`.
- **Industrial Dark HUD:** metrik global (TBS Intake, OER, Total CPO Stock), switcher 4 zona, dan Asset Inspector (termasuk kontrol simulasi level/suhu tangki untuk demo Fase 1).
- **Client-Side Telemetry Mock:** simulator lokal di browser yang mengikuti kontrak payload `TELEMETRY_TICK` dari [technical_specification_spec.md](file:///F:/Projects/MILL-FLOW%203D/technical_specification_spec.md) agar siap diganti WebSocket Go pada Fase 2.

### Tidak masuk (ditunda ke Fase 2–4)
- Backend Go, WebSocket server, PostgreSQL/PostGIS/`h3-pg`, Redis, Docker Compose (Fase 2; catatan: `docker` belum terinstall di mesin lokal).
- Python Vision AI / ONNX / PiP video feed & 2D-to-3D backprojection (Fase 3).
- Chaos Panel (`Ctrl+Shift+C`), H3 Hexagonal Heatmap, dan layer 3D Gaussian Splatting `.splat` (Fase 4).
- Autentikasi, multi-user persistence, dan integrasi sensor fisik.

## Alur utama dan edge case
1. **Load & Overview:** User membuka app $\to$ tampil loading state singkat $\to$ masuk ke kamera Overview memperlihatkan 4 zona PKS beserta aliran pipa aktif dan metrik global di HUD.
2. **Navigasi Zona:** User klik tombol Zona 1–4 (atau tekan `1`–`4`) $\to$ kamera *fly-to* mulus ke zona tersebut, zona aktif tersorot di HUD.
3. **Inspeksi Aset:** User klik mesin 3D mana saja $\to$ mesin tersorot, kamera fokus nyaman, Asset Inspector terbuka menampilkan telemetri spesifik mesin tersebut.
4. **X-Ray Tangki CPO:** User klik salah satu Tangki CPO (atau tekan `X` saat tangki terpilih) $\to$ dinding tangki berubah ke mode Fresnel X-Ray, menampilkan cairan CPO beriak, profil suhu *heating coil*, tonase, dan FFA; user bisa menggeser slider simulasi uji atau kembali ke mode live simulator.
5. **Reset / Kontrol Bebas:** Tekan `0` atau `Esc` untuk kembali ke Overview / menutup Inspector; user selalu bisa orbit, pan, dan zoom bebas tanpa terkunci.

### Edge case & state UI
- **Loading state:** indikator pemuatan scene 3D sebelum canvas siap.
- **Empty state:** saat belum ada aset dipilih, Inspector tidak menutupi layar (atau menampilkan petunjuk ringkas klik aset/zona).
- **Error state (WebGL tidak tersedia / context lost):** tampilan fallback informatif dengan tombol muat ulang, bukan layar hitam kosong.
- **Reduced motion (`prefers-reduced-motion`):** kurangi kecepatan animasi kamera & riak cairan secara otomatis.

## Data, arsitektur, stack
### Keputusan arsitektur & trade-off
1. **Struktur Repository:**
   - *Opsi A (Direkomendasikan):* Monorepo `pnpm` workspace (`apps/web` untuk frontend, siap tambah `services/telemetry` & `services/vision` di Fase 2–3) dengan root `package.json` yang meneruskan `lint`, `typecheck`, `test`, `build`.
   - *Opsi B:* Single app langsung di root (lebih cepat di awal, tapi berantakan saat Go & Python masuk di Fase 2–3).
2. **Aset 3D Fase 1:**
   - *Opsi A (Direkomendasikan):* Model 3D prosedural modular di Three.js/R3F dengan material PBR industrial dan registry `asset_id` yang konsisten. Ringan, 60 FPS, nol ketergantungan aset eksternal, dan bisa di-*swap* ke `.glb` Draco kapan saja.
   - *Opsi B:* Menunggu pembuatan/pengunduhan aset `.glb` eksternal (berisiko memblokir Fase 1).
3. **Renderer 3D:**
   - React 19 + TypeScript + Vite + Three.js + `@react-three/fiber` + `@react-three/drei` + `zustand` + `tailwindcss` + `lucide-react` + `vitest`. Menggunakan WebGL2 default (stabil lintas browser) dengan pemisahan shader GLSL yang bersih.

### Kontrak Data (selaras dengan Technical Spec)
- `ZoneId`: `'ZONA_1_HULU' | 'ZONA_2_PROSES' | 'ZONA_3_PEMURNIAN' | 'ZONA_4_HILIR'`
- `AssetDefinition`: `asset_id`, `name`, `zone`, `asset_type`, `position`, `cameraOffset`, `description`
- `TelemetryTick`: `timestamp`, `global_metrics` (`tbs_intake_tph`, `estimated_oer_pct`, `total_cpo_stock_tons`), `assets` (per `asset_id`: `pressure_bar`, `temp_c`, `rpm`, `level_pct`, `ffa_pct`, `tons`, `flow_rate`, `status`).

## Arah desain (desktop dan mobile)
- **Audience:** Process Engineer, Asset Inspector, Technical Evaluator.
- **One Job:** Memahami kondisi operasional 4 zona PKS secara spasial dan menginspeksi isi tangki CPO secara instan.
- **Color Tokens (Industrial Dark Command Center):**
  - `--bg-canvas`: `#0B0F14` (backdrop viewport 3D)
  - `--surface-panel`: `#121820` (panel HUD kontras tinggi, border `#243040`)
  - `--text-primary`: `#EDF2F7`
  - `--text-muted`: `#94A3B8`
  - `--accent-cpo`: `#E5A00D` (amber CPO — seleksi aktif & aliran optimal)
  - `--status-ok`: `#2BB673` | `--status-alert`: `#E5484D`
- **Typefaces:** `IBM Plex Sans` (UI/label) + `JetBrains Mono` (angka telemetri dengan `tabular-nums`).
- **Signature Element:** **X-Ray Volumetric CPO Tank** — efek Fresnel baja yang menyingkap kolom cairan CPO beriak dan gradien warna suhu *heating coil*.
- **Desktop (`1440px`):** Full-bleed `100dvh` 3D canvas; top bar tipis (brand `MILL-FLOW 3D` + 3 metrik global + indikator simulator); dock zona horizontal di bawah; Asset Inspector collapsible di kanan (`340px`).
- **Mobile (`375px`):** `100dvh` + safe-area insets; top bar ringkas; zone switcher scrollable horizontal dengan touch target $\ge 44\text{px}$; Asset Inspector sebagai bottom sheet yang bisa ditutup agar viewport 3D tetap dominan; nol horizontal page scroll.
- **Aksesibilitas & UX:** Kontras $\ge 4.5:1$, focus ring terlihat jelas, semantic HTML + ARIA label, pintasan keyboard (`0`, `1`–`4`, `X`, `Esc`), tanpa elemen dekoratif kosong/slop.

## Security dan biaya
- **Biaya:** $0 (100% open-source, berjalan lokal di browser tanpa API berbayar).
- **Security:** Tidak ada backend/auth/secret di Fase 1; tidak menggunakan `dangerouslySetInnerHTML`; proteksi `.gitignore` + pre-commit hook [scripts/check.py](file:///F:/Projects/MILL-FLOW%203D/scripts/check.py) aktif untuk mencegah kebocoran `.env` atau secret.

## Langkah kerja (slice kecil + cara verifikasi)
1. **Slice 1 — Setup Monorepo & Frontend Toolchain:** Inisialisasi `pnpm` workspace, `apps/web` (Vite + React + TS + Tailwind + R3F + ESLint + Vitest), dan root proxy scripts.
   - *Verifikasi:* `pnpm run lint`, `pnpm run typecheck`, `pnpm run test`, `pnpm run build`.
2. **Slice 2 — Domain Registry & Physics Telemetry Simulator:** Definisikan katalog aset 4 zona PKS + engine simulasi *mass balance* (TBS $\to$ CPO) & siklus *triple-peak* sterilizer + unit test.
   - *Verifikasi:* `pnpm run test` & `pnpm run typecheck`.
3. **Slice 3 — 3D Scene 4 Zona, Animated Flow Pipes & Camera Fly-To:** Bangun scene 3D modular 4 zona, pencahayaan industrial, shader pipa UV-scrolling, dan transisi kamera mulus antar zona/aset.
   - *Verifikasi:* `pnpm run typecheck` & `pnpm run build`.
4. **Slice 4 — X-Ray Volumetric CPO Tank Shader:** Implementasi custom Fresnel shader + cairan CPO beriak & gradien suhu *heating coil* yang bereaksi real-time terhadap state tangki.
   - *Verifikasi:* `pnpm run typecheck`, `pnpm run test`, `pnpm run build`.
5. **Slice 5 — Industrial Dark HUD, Inspector, Accessibility & Visual Check:** Bangun HUD desktop/mobile, Asset Inspector, kontrol demo X-Ray, keyboard shortcuts, serta loading/empty/error states.
   - *Verifikasi:* `pnpm run lint`, `pnpm run typecheck`, `pnpm run test`, `pnpm run build`, `python scripts/check.py --all`, serta inspeksi visual di `375px` dan `1440px`.

## Pertanyaan terbuka (butuh persetujuan sebelum coding)
1. Apakah struktur monorepo `apps/web` (`pnpm` workspace) oke untuk fondasi agar siap menyambut Go & Python di Fase 2–3?
2. Apakah oke Fase 1 menggunakan model 3D prosedural modular ber-`asset_id` dulu (siap *swap* ke `.glb` Draco nanti)?
3. Apakah `docs/spec.md` ini sudah sesuai untuk langsung kita eksekusi mulai Slice 1?
