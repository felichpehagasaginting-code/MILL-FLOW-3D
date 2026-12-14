# Technical Specification (SPEC): MILL-FLOW 3D

## 1. Arsitektur Sistem Tingkat Tinggi
Sistem menggunakan pendekatan **Decoupled Hybrid Spatial Architecture** yang memisahkan lapisan *rendering* 3D, pemrosesan *Computer Vision*, mesin telemetri *real-time*, dan penyimpanan geospasial.

```text
+-------------------------------------------------------------------+
|                     FRONTEND (Web Command Center)                 |
|  React + Three.js (R3F) / WebGPU + Custom Shaders + H3 Overlay    |
+---------------------------------+---------------------------------+
                                  ^
                   WebSocket (Telemetry & Beacons)
                       & REST API (Spatial Query)
                                  v
+-------------------------------------------------------------------+
|                   REAL-TIME BACKBONE (Go Service)                 |
|  - WebSocket Hub (Broadcast < 50ms)                               |
|  - Physics-Informed PKS Telemetry Simulator                       |
|  - Chaos / Fault Injection Controller                             |
+----------------+----------------------------------+---------------+
                 |                                  |
       Publish/Subscribe                      SQL / Spatial Query
                 v                                  v
+---------------------------------+  +------------------------------+
|  AI VISION PIPELINE (Python)    |  |  SPATIAL DB (PostgreSQL)     |
|  - YOLOv8 / ONNX Runtime        |  |  - PostGIS Extension         |
|  - TBS Grading & Defect Detect  |  |  - H3-PG Hexagonal Indexing  |
|  - 2D-to-3D Backprojection      |  |  - TimescaleDB (Optional)    |
+---------------------------------+  +------------------------------+
```

---

## 2. Stack Teknologi Utama

| Lapisan | Teknologi | Alasan Pemilihan |
| :--- | :--- | :--- |
| **3D Engine & UI** | React, TypeScript, Three.js / React Three Fiber (R3F), WebGPU / WebGL2, Tailwind CSS | Fleksibilitas tinggi untuk menggabungkan aset 3D interaktif, *custom shaders*, dan HUD modern. |
| **3DGS Viewer** | `@mkkellogg/gaussian-splats-3d` atau *custom WebGPU splat renderer* | Merender *outer world* fotorealistik dari hasil pemetaan udara dengan *overhead* rendah. |
| **Backend Core** | Go (Golang), `gorilla/websocket` atau `nhooyr.io/websocket`, Chi/Fiber | *Concurrency* ringan untuk mengalirkan ribuan titik telemetri tanpa *jitter*. |
| **AI / Vision** | Python 3.11+, PyTorch, ONNX Runtime, OpenCV | Ekosistem terbaik untuk inferensi model deteksi objek, segmentasi, dan *raycasting* kamera. |
| **Database** | PostgreSQL 16 + PostGIS + `h3-pg` | Standar emas untuk query geospasial 3D dan agregasi *heatmap* heksagonal H3. |
| **Message Broker** | Redis Streams / NATS (opsional untuk skala penuh) | Memisahkan *throughput* video AI dari *broadcast* WebSocket utama. |

---

## 3. Desain Hybrid Spatial Engine & Custom Shaders

### 3.1. Komposisi Scene 3D
1. **Outer Terrain Layer:** Model 3DGS (`.splat` / `.ply`) atau *procedural terrain* untuk area jalan, kolam IPAL, dan kontur lahan sekitar pabrik.
2. **Interactive Asset Layer:** Model 3D modular (`.glb` terkompresi Draco) untuk 4 zona PKS. Setiap objek utama memiliki `asset_id` unik yang terikat dengan database.
3. **Dynamic Flow Pipes:** Jalur pipa menggunakan *TubeGeometry* dengan *UV-scrolling shader* yang kecepatan dan warnanya dikontrol langsung oleh variabel `flow_rate` dan `temperature`.

### 3.2. X-Ray Volumetric Tank Shader (GLSL/WGSL)
Saat tangki CPO dipilih (`selected == true`):
* Dinding luar tangki menggunakan efek **Fresnel Transparency** agar tepi silinder tetap terlihat tegas sementara bagian tengah transparan.
* Di dalam tangki, *mesh* cairan CPO dirender dengan ketinggian $h = \text{clamp}(\text{level\_pct}, 0.0, 1.0) \times H_{\text{tank}}$, ditambah animasi riak permukaan (*sine wave*) dan gradien warna berdasarkan suhu *heating coil* (kuning emas untuk optimal $45\text{--}55^\circ\text{C}$, oranye/merah jika *overheat* $> 65^\circ\text{C}$).

---

## 4. Pipeline Computer Vision & 2D-to-3D Backprojection

Untuk mengubah deteksi objek 2D dari kamera CCTV atau drone menjadi *3D Spatial Beacon* di dalam Digital Twin:

1. **Deteksi 2D:** Model ONNX menghasilkan *bounding box* $(u, v, w, h)$, label kelas (misal `unripe_tbs`, `tank_corrosion`, `steam_leak`), dan skor kepercayaan $c$.
2. **Proyeksi Ray 2D-ke-3D:** Titik pusat *bounding box* $\mathbf{p} = [u, v, 1]^T$ diubah menjadi vektor sinar (*ray*) di ruang dunia 3D menggunakan matriks intrinsik kamera $K$ dan matriks ekstrinsik $[R \mid \mathbf{t}]$:
   $$\mathbf{d}_{\text{world}} = R^T K^{-1} \mathbf{p}$$
3. **Ray-Mesh Intersection:** Sinar $\mathbf{r}(s) = \mathbf{C}_{\text{cam}} + s \cdot \mathbf{d}_{\text{world}}$ ditembakkan ke permukaan *mesh* 3D pabrik untuk mendapatkan koordinat benturan presisi $(X, Y, Z)$, lalu dikonversi ke koordinat geografis $(\text{lat}, \text{lon}, \text{alt})$ dan indeks **H3 Resolution 11/12**.

---

## 5. Skema Database (PostgreSQL + PostGIS + H3)

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS h3;

-- 1. Master Aset Pabrik (4 Zona)
CREATE TABLE mill_assets (
    asset_id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    zone VARCHAR(32) NOT NULL, -- 'ZONA_1_HULU', 'ZONA_2_PROSES', 'ZONA_3_PEMURNIAN', 'ZONA_4_HILIR'
    asset_type VARCHAR(64) NOT NULL, -- 'LOADING_RAMP', 'STERILIZER', 'CPO_TANK', dll.
    geom GEOMETRY(PointZ, 4326) NOT NULL,
    h3_index H3INDEX NOT NULL,
    metadata JSONB DEFAULT '{}'
);

-- 2. Log Anomali Spasial (Dari Vision AI & Telemetri)
CREATE TABLE spatial_anomalies (
    id BIGSERIAL PRIMARY KEY,
    asset_id VARCHAR(64) REFERENCES mill_assets(asset_id),
    source VARCHAR(32) NOT NULL, -- 'VISION_DRONE', 'VISION_CCTV', 'TELEMETRY_SENSOR'
    anomaly_type VARCHAR(64) NOT NULL, -- 'UNRIPE_TBS', 'PRESSURE_DROP', 'TANK_CORROSION'
    severity FLOAT CHECK (severity >= 0.0 AND severity <= 1.0),
    geom GEOMETRY(PointZ, 4326) NOT NULL,
    h3_index H3INDEX NOT NULL,
    snapshot_url TEXT,
    detected_at TIMESTAMPTZ DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_anomalies_geom ON spatial_anomalies USING GIST (geom);
CREATE INDEX idx_anomalies_h3 ON spatial_anomalies (h3_index);
```

---

## 6. Protokol Streaming Real-Time (WebSocket)

### 6.1. Telemetry Tick Payload (Server $\to$ Client, 5–10 Hz)
```json
{
  "type": "TELEMETRY_TICK",
  "timestamp": 1765688820123,
  "global_metrics": {
    "tbs_intake_tph": 45.2,
    "estimated_oer_pct": 21.8,
    "total_cpo_stock_tons": 3420.5
  },
  "assets": {
    "sterilizer_01": { "pressure_bar": 2.85, "temp_c": 138.4, "status": "OPTIMAL" },
    "digester_01": { "temp_c": 93.1, "rpm": 26.0, "status": "OPTIMAL" },
    "cpo_tank_02": { "level_pct": 0.74, "temp_c": 52.3, "ffa_pct": 3.1, "tons": 1480.0, "status": "OPTIMAL" }
  }
}
```

### 6.2. Spatial Anomaly Beacon Payload (Server $\to$ Client, Event-Driven)
```json
{
  "type": "ANOMALY_ALERT",
  "id": "anom-9921",
  "asset_id": "cpo_tank_02",
  "anomaly_type": "TANK_OVERHEAT",
  "severity": 0.92,
  "position_3d": [42.5, 14.2, -18.0],
  "h3_index": "8c8c104a1b2c3d4",
  "message": "Suhu heating coil Tangki CPO #2 mencapai 68.5 C (Ambang batas: 60 C)"
}
```

---

## 7. Physics-Informed Telemetry Simulator (Go)
Agar simulasi terasa autentik tanpa sensor fisik:
* **Sterilizer Cycle:** Menggunakan fungsi *piecewise* berkala untuk menyimulasikan pola *triple-peak* tekanan uap (naik ke $1.5\text{ bar} \to$ buang $\to 2.5\text{ bar} \to$ buang $\to 3.0\text{ bar}$ tahan 45 menit).
* **Mass Balance Hulu-ke-Hilir:** Laju kenaikan volume di tangki CPO ($\Delta V_{\text{CPO}}$) dihitung proporsional terhadap tonase TBS masuk ($M_{\text{TBS}}$) dikalikan *Oil Extraction Rate* ($\text{OER}$):
  $$\Delta M_{\text{CPO}} = M_{\text{TBS}} \times \text{OER} \times (1 - \text{OilLosses})$$
* **Chaos Injector Endpoint (`POST /api/chaos/trigger`):** Menerima parameter `scenario` (`LOW_GRADE_TBS`, `STERILIZER_DROP`, `TANK_OVERHEAT`) yang langsung mengintervensi variabel fisika simulator dan memicu `ANOMALY_ALERT` ke seluruh klien WebSocket.