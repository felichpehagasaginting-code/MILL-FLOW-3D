# Handoff
Task: Fase 4 — Aerial 3DGS, H3 Heatmap, Chaos Demo Mode & Performance Profiling (MILL-FLOW 3D)
Branch: feat/phase-4-chaos-h3-3dgs
Selesai dan sedang diverifikasi:
- Go Chaos Controller (`services/telemetry`): `GET /api/chaos/status`, `POST /api/chaos/trigger`, `POST /api/chaos/reset` (rate-limited, validasi enum, propagasi mass-balance OER drop `-3.4%`, Sterilizer #1 pressure drop `1.05 bar`, Tank #2 overheat `69.2 °C`, persist & broadcast `ANOMALY_ALERT` + `TELEMETRY_TICK`).
- Hidden Chaos / Fault Injection Panel (`ChaosPanel.tsx`): dibuka dengan `Ctrl+Shift+C` (atau 3× tap badge `MF` di touch device), tombol 3 skenario, `Picu 3 Krisis`, `Pulihkan Semua`, serta `.splat` local loader (maks 100 MB, validasi 32-byte stride).
- H3 Hexagonal 3D Heatmap Overlay (`H3HeatmapLayer.tsx`, toggle `H`): grid heksagonal 3D 1 draw call (`THREE.InstancedMesh`) dengan warna & ketinggian dinamis berdasarkan kepadatan anomali per sektor.
- Hybrid 3DGS Aerial Terrain Layer (`AerialSplatLayer.tsx` + `splatParser.ts`, toggle `G`): custom WebGL2 Gaussian Splatting shader 1 draw call dengan ~10.000 splat udara kebun sawit bawaan + dukungan upload `.splat` lokal.
- Performance Profiling & Polish: `InstancedPalmTrees` di `MillEnvironment.tsx` (225 mesh -> 3 draw calls), `PerformanceHud.tsx` (`P` atau otomatis saat Chaos Panel terbuka), Vite `manualChunks`, meta SEO/OG di `index.html`, dan `public/robots.txt`.
Gagal / catatan:
- Kompresi `.glb` Draco belum relevan karena seluruh aset pabrik saat ini masih prosedural Three.js + instanced meshes; struktur `vite.config.ts` & pipeline sudah siap untuk `.glb` Draco di masa depan.
Langkah berikutnya:
- Merge `feat/phase-4-chaos-h3-3dgs` ke `main` dan push ke GitHub setelah user menyetujui.
