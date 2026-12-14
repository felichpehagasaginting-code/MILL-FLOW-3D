# MILL-FLOW 3D

Platform **Spatial Command Center 3D** berbasis web untuk memantau operasional Pabrik Kelapa Sawit (PKS) dari hulu ke hilir.

## Fitur Fase 1 (Tersedia Sekarang)
- **Interactive 3D Viewport 4 Zona PKS:** Zona 1 (Weighbridge & Loading Ramp), Zona 2 (Sterilizer, Thresher, Digester & Screw Press), Zona 3 (Sand Trap, CST, Vacuum Dryer), dan Zona 4 (CPO Storage Tank Farm + Bundwall).
- **Camera Fly-To & Pintasan Keyboard:** Navigasi mulus ke Overview (`0`), Zona 1–4 (`1`–`4`), X-Ray tangki CPO (`X`), dan tutup inspektor (`Esc`).
- **X-Ray Volumetric Tank Shader:** Dinding tangki CPO berubah menjadi Fresnel semi-transparan yang menyingkap cairan CPO beriak, koil pemanas internal, dan gradien suhu real-time (optimal 45–55 °C hingga peringatan overheat >65 °C).
- **Animated Process Flow Pipes:** Pipa penghubung antar zona dengan *UV-scrolling GLSL shader* yang kecepatan dan warnanya mengikuti laju aliran serta suhu proses.
- **Physics-Informed Local Telemetry Simulator:** Simulasi kurva tekanan *triple-peak sterilizer* dan *mass balance* TBS $\to$ CPO mengikuti kontrak payload `TELEMETRY_TICK` untuk persiapan integrasi backend Go di Fase 2.

## Prasyarat
- Node.js 22+
- pnpm 9+

## Menjalankan Lokal
```bash
pnpm install
pnpm run dev
```

## Perintah Verifikasi
```bash
pnpm run lint
pnpm run typecheck
pnpm run test
pnpm run build
```

## Struktur Workspace
- `apps/web` — Frontend 3D Command Center (React 19, TypeScript, Vite, Three.js / React Three Fiber, Tailwind CSS)
- `docs/spec.md` — Spesifikasi eksekusi Fase 1
- `product_requirements_document_prd.md` — PRD MILL-FLOW 3D
- `technical_specification_spec.md` — Spesifikasi teknis lintas fase
- `engineering_roadmap_tasks.md` — Roadmap 4 fase
