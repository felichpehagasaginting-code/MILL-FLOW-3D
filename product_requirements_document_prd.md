# Product Requirements Document (PRD): MILL-FLOW 3D
**Real-Time 3D Spatial Digital Twin & Aerial Anomaly Engine untuk Pabrik Kelapa Sawit (Hulu ke Hilir)**

| Metadata | Detail |
| :--- | :--- |
| **Nama Produk** | MILL-FLOW 3D |
| **Versi Dokumen** | 1.0.0 |
| **Status** | Draft Final — Siap Eksekusi |
| **Domain** | Spatial Computing, Industrial Digital Twin, Computer Vision, Geospatial AI |

---

## 1. Ringkasan Eksekutif & Visi Produk
**MILL-FLOW 3D** adalah platform *Command Center* berbasis web yang menggabungkan pemetaan spasial 3D fotorealistik (*Hybrid 3D Gaussian Splatting + Interactive WebGPU/Three.js*), *Computer Vision* (*2D-to-3D Anomaly Backprojection*), dan telemetri proses industri *real-time* untuk memantau operasional Pabrik Kelapa Sawit (PKS) secara menyeluruh—mulai dari Tandan Buah Segar (TBS) masuk di jembatan timbang hingga menjadi *Crude Palm Oil* (CPO) di tangki timbun.

**Visi:** Menghadirkan kembaran digital (*digital twin*) yang tidak hanya memukau secara visual dalam 3 detik pertama, tetapi juga mampu mendeteksi anomali fisik maupun operasional secara presisi di ruang 3D menggunakan *geospatial indexing* (PostGIS + H3).

---

## 2. Target Pengguna & Persona
1. **Mill Manager / Process Engineer:** Membutuhkan visibilitas instan terhadap *bottleneck* proses, tekanan *sterilizer*, *oil losses*, dan kapasitas tangki CPO tanpa harus berkeliling pabrik secara manual.
2. **Aerial & Asset Inspector:** Membutuhkan pemetaan visual kerusakan eksterior (korosi atap tangki, retakan *bundwall*, kebocoran pipa) yang langsung terikat pada koordinat spasial 3D.
3. **Executive / Technical Evaluator (Mode Demo):** Membutuhkan bukti nyata kapabilitas sistem melalui visualisasi interaktif, mode X-Ray tangki, dan simulasi skenario krisis (*Chaos / Fault Injection*) secara *live*.

---

## 3. Ruang Lingkup Operasional (4 Zona Hulu ke Hilir)

### Zona 1: Hulu — Weighbridge & Loading Ramp (TBS Masuk)
* **Fokus:** Penerimaan TBS, antrean truk, dan pemilahan mutu buah.
* **Fitur Utama:**
  * Visualisasi 3D jembatan timbang, antrean truk, dan kompartemen *loading ramp*.
  * **Visual TBS Ripeness Grading:** Deteksi otomatis fraksi kematangan (Mentah, Matang, Lewat Matang, Brondolan) dari *feed* kamera.
  * Penandaan anomali 3D otomatis jika persentase buah mentah/busuk melewati ambang batas.

### Zona 2: Jantung Proses — Sterilizer, Thresher, Digester & Screw Press
* **Fokus:** Perebusan buah, perontokan brondolan, pelumatan, dan ekstraksi minyak.
* **Fitur Utama:**
  * Monitoring *real-time* kurva tekanan *sterilizer* (siklus *triple peak* $2.8\text{--}3.0\text{ bar}$) dan suhu *digester* ($90\text{--}95^\circ\text{C}$).
  * **Thermal & Steam Leak Alert:** Peringatan visual (*pulsing shader*) pada mesin 3D jika terdeteksi *overheating* atau penurunan tekanan mendadak.
  * Animasi aliran konveyor dan pipa uap yang berubah warna sesuai status operasional.

### Zona 3: Pemurnian — Clarification Station & Oil Room
* **Fokus:** Pemisahan minyak murni dari lumpur (*sludge*) dan air.
* **Fitur Utama:**
  * Visualisasi *Sand Trap Tank*, *Continuous Settling Tank* (CST), dan *Vacuum Dryer*.
  * **Oil Losses Watchdog:** Pelacakan anomali *Oil Extraction Rate* (OER) dan deteksi kebocoran jalur pipa pemurnian.

### Zona 4: Hilir — CPO Storage Tank Farm & Aerial Perimeter
* **Fokus:** Penyimpanan CPO, inspeksi aset eksterior, dan pemantauan area sekitar.
* **Fitur Utama:**
  * **X-Ray Volumetric Tank Mode:** Klik tangki CPO untuk membuat dinding semi-transparan, menampilkan level cairan CPO *real-time*, profil suhu *heating coil*, estimasi tonase, dan indikator mutu (FFA & kadar air).
  * **Aerial Drone Inspection:** Integrasi *layer* 3D udara untuk menandai korosi atap tangki, retakan *bundwall*, atau rembesan di sekitar kolam limbah (IPAL).

---

## 4. Persyaratan Fungsional (Functional Requirements)

| ID | Fitur | Deskripsi Fungsional | Prioritas |
| :--- | :--- | :--- | :--- |
| **FR-01** | **Interactive 3D Viewport** | Navigasi bebas (orbit, pan, zoom) dan *camera fly-to* otomatis ke 4 zona PKS dengan transisi mulus. | P0 |
| **FR-02** | **X-Ray Volumetric Shader** | Efek transparan dinamis pada tangki CPO yang menampilkan level cairan, gradien suhu, dan metadata tonase. | P0 |
| **FR-03** | **Real-Time Telemetry HUD** | Panel HUD bergaya *dark-mode command center* yang menampilkan metrik *live* (OER, Tekanan, Suhu, Tonase) via WebSocket. | P0 |
| **FR-04** | **2D-to-3D Anomaly Bridge** | Panel *Picture-in-Picture* (PiP) video kamera/drone yang memproyeksikan hasil deteksi AI 2D langsung menjadi *3D spatial beacon* di lokasi objek. | P1 |
| **FR-05** | **Geospatial H3 & PostGIS Query** | Overlay *heatmap* heksagonal H3 untuk kepadatan anomali dan filter pencarian spasial berdasarkan radius, zona, atau tingkat keparahan. | P1 |
| **FR-06** | **Chaos / Fault Injection Panel** | Panel kontrol tersembunyi untuk menyuntikkan skenario krisis (*Low-Grade TBS*, *Sterilizer Pressure Drop*, *Tank Overheat*) saat demo. | P1 |
| **FR-07** | **Hybrid 3DGS Terrain Layer** | Opsi *toggle* untuk menampilkan rekonstruksi lingkungan eksterior pabrik berbasis *3D Gaussian Splatting*. | P2 |

---

## 5. Persyaratan Non-Fungsional (Non-Functional Requirements)
* **Performa Rendering:** Minimal **60 FPS** pada resolusi 1080p di browser modern (Chrome/Edge dengan dukungan WebGPU/WebGL2).
* **Latensi Telemetri:** End-to-end *latency* dari *backend simulator* hingga pembaruan visual di layar 3D harus di bawah **100 ms**.
* **Skalabilitas Spasial:** Query *spatial indexing* di PostGIS + H3 harus dieksekusi di bawah **50 ms** untuk hingga 100.000 baris log anomali.
* **Estetika UI/UX:** Mengusung tema *Industrial Dark Command Center* dengan kontras tinggi, tipografi *monospace* untuk angka telemetri, dan minim elemen yang mengganggu viewport 3D.

---

## 6. Kriteria Keberhasilan (Success Metrics)
1. **The 3-Second Hook:** Audiens langsung memahami alur hulu-ke-hilir PKS dan kapabilitas 3D dalam 3 detik pertama saat demo dibuka.
2. **End-to-End Traceability:** Perubahan tonase TBS di Zona 1 secara matematis memengaruhi proyeksi aliran di Zona 2–3 dan kenaikan level cairan CPO di Zona 4.
3. **Zero-Lag Chaos Demo:** Memicu 3 anomali bersamaan via *Fault Injection* tidak menurunkan *frame rate* di bawah 50 FPS dan seluruh anomali tercatat rapi di PostGIS.