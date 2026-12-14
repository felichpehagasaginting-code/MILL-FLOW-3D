# Engineering Roadmap & Task Breakdown: MILL-FLOW 3D

Dokumen ini memecah pembangunan **MILL-FLOW 3D** menjadi 4 fase terstruktur. Setiap fase dirancang agar menghasilkan *deliverable* yang langsung bisa didemokan.

---

## Fase 1: Spatial Command Center & Interactive 3D PKS (Minggu 1–2)
**Target:** Antarmuka *dark-mode* dengan model 3D 4 zona PKS (Hulu ke Hilir), navigasi kamera mulus, dan efek X-Ray tangki CPO.

- [x] **[P0] Setup Monorepo & Frontend Stack:** Inisialisasi proyek React + TypeScript + Vite + React Three Fiber (R3F) + Tailwind CSS.
- [x] **[P0] Layout 3D 4 Zona PKS:** Buat *scene* 3D modular untuk Zona 1 (Weighbridge & Loading Ramp), Zona 2 (Sterilizer, Thresher, Press), Zona 3 (Clarification), dan Zona 4 (CPO Tank Farm).
- [x] **[P0] Camera Fly-To Controller:** Implementasi transisi kamera sinematik (`gsap` / `camera-controls`) saat user memilih zona atau mengklik aset tertentu.
- [x] **[P0] X-Ray Volumetric Tank Shader:** Tulis *custom shader* Fresnel + cairan dinamis di dalam tangki CPO yang bereaksi terhadap prop `level_pct` dan `temp_c`.
- [x] **[P1] Animated Flow Pipes:** Implementasi *UV-scrolling shader* pada pipa penghubung antar zona untuk memvisualisasikan aliran proses.
- [x] **[P1] Industrial Dark HUD:** Bangun panel *overlay* kiri/kanan untuk metrik global (TBS Intake, OER, Total CPO) dan *inspector panel* saat mesin diklik.

**Definition of Done (DoD):** User dapat membuka browser, memutar pabrik 3D pada 60 FPS, berpindah antar 4 zona, dan mengklik tangki CPO untuk melihat isi cairan dalam mode X-Ray.

---

## Fase 2: Real-Time Telemetry Backbone & Spatial DB (Minggu 3–4)
**Target:** Data proses PKS mengalir *real-time* dari backend Go ke 3D viewport, dengan penyimpanan anomali berbasis PostGIS + H3.

- [ ] **[P0] Setup Infrastruktur Lokal:** Buat `docker-compose.yml` untuk PostgreSQL 16 (dengan ekstensi PostGIS & `h3-pg`) dan Redis.
- [ ] **[P0] Migrasi Database & Seeding:** Jalankan skema tabel `mill_assets` dan `spatial_anomalies`, lalu isi data koordinat 3D awal untuk seluruh mesin PKS.
- [ ] **[P0] Go Telemetry Simulator:** Bangun *service* Go yang menghitung *mass balance* (TBS $\to$ CPO) dan kurva tekanan *sterilizer* secara *real-time*.
- [ ] **[P0] WebSocket Hub:** Implementasi *broadcast* `TELEMETRY_TICK` (5–10 Hz) dari Go ke Frontend dan hubungkan ke animasi 3D serta grafik *live* di HUD.
- [ ] **[P1] Spatial Query API:** Buat endpoint REST (`GET /api/anomalies/spatial?zone=...&min_severity=...`) untuk mengambil data anomali dan agregasi H3 dari PostGIS.

**Definition of Done (DoD):** Level cairan di tangki CPO 3D naik secara otomatis mengikuti simulasi tonase TBS masuk di hulu, dan grafik tekanan *sterilizer* bergerak *live* tanpa *lag*.

---

## Fase 3: Computer Vision & 2D-to-3D Anomaly Bridge (Minggu 5–6)
**Target:** Integrasi deteksi AI dari video kamera/drone yang langsung memunculkan *3D spatial beacon* di lokasi objek pada Digital Twin.

- [ ] **[P0] Python Vision Worker:** Bangun *service* Python (FastAPI + ONNX Runtime) untuk menjalankan inferensi pada *video feed* (TBS di *loading ramp* & inspeksi eksterior tangki).
- [ ] **[P0] 2D-to-3D Backprojection Module:** Implementasi pemetaan koordinat *bounding box* 2D ke koordinat 3D $(X, Y, Z)$ dan indeks H3.
- [ ] **[P0] Anomaly Event Pipeline:** Hubungkan hasil deteksi Python $\to$ Go Backend $\to$ simpan ke PostGIS $\to$ *broadcast* `ANOMALY_ALERT` ke Frontend.
- [ ] **[P1] Picture-in-Picture (PiP) Vision Feed:** Tambahkan jendela video *live* di pojok HUD yang menampilkan *bounding box* deteksi AI secara sinkron dengan *3D beacon* di peta pabrik.

**Definition of Done (DoD):** Saat anomali (misal TBS mentah atau korosi tangki) muncul di video PiP, pin merah 3D langsung berkedip di lokasi yang tepat pada model pabrik dan tersimpan di PostGIS.

---

## Fase 4: Aerial 3DGS, H3 Heatmap & Chaos Demo Mode (Minggu 7–8)
**Target:** Penyempurnaan visual tingkat lanjut dan fitur *flexing* utama untuk presentasi.

- [ ] **[P0] Chaos / Fault Injection Panel:** Buat panel kontrol rahasia (`Ctrl+Shift+C`) dengan tombol pemicu: *Low-Grade TBS Batch*, *Sterilizer Pressure Drop*, dan *Tank #2 Overheat*.
- [ ] **[P1] H3 Hexagonal Heatmap Overlay:** Render *layer* grid heksagonal H3 di atas permukaan tanah 3D untuk memvisualisasikan kepadatan anomali per sektor.
- [ ] **[P1] Hybrid 3DGS Layer Integration:** Integrasikan *viewer* 3D Gaussian Splatting sebagai opsi *layer* lingkungan udara eksterior pabrik.
- [ ] **[P2] Performance Profiling & Polish:** Audit *draw calls*, kompresi aset `.glb` (Draco), dan pastikan performa stabil di $\ge 60\text{ FPS}$ bahkan saat mode *Chaos* aktif.

**Definition of Done (DoD):** Sistem siap didemokan secara *live* dari awal sampai akhir—mulai dari tur 4 zona, mode X-Ray tangki, deteksi AI video-ke-3D, hingga simulasi krisis *Chaos Mode*.