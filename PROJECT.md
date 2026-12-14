# Project context (isi per project; AI wajib baca)
Tujuan: MILL-FLOW 3D — Real-Time 3D Spatial Digital Twin & Aerial Anomaly Engine berbasis web untuk memantau operasional Pabrik Kelapa Sawit (PKS) hulu-ke-hilir (4 zona: Weighbridge & Loading Ramp, Sterilizer/Thresher/Digester/Press, Clarification & Oil Room, CPO Storage Tank Farm & Aerial Perimeter).
Stack dan versi:
- Frontend (terpasang di `apps/web`): React 19.3.1, TypeScript 6.0.3, Vite 8.4.2, Three.js 0.187.0, `@react-three/fiber` 9.8.2, `@react-three/drei` 10.7.9, Zustand 5.1.0, Tailwind CSS 4.3.5 (`@tailwindcss/vite`), Lucide React 1.91.0, Vitest 5.1.2, ESLint 10.17.0.
- Backend (rencana Fase 2): Go 1.27 + WebSocket (`gorilla/websocket` / `nhooyr.io/websocket`) + Chi/Fiber.
- AI/Vision (rencana Fase 3): Python 3.11+ + FastAPI + PyTorch + ONNX Runtime + OpenCV.
- Database & Infra (rencana Fase 2): PostgreSQL 16 + PostGIS + `h3-pg` + Redis (catatan: Docker belum terinstall di mesin lokal).
Command: install=pnpm install | dev=pnpm run dev | lint=pnpm run lint | typecheck=pnpm run typecheck | test=pnpm run test | build=pnpm run build
Struktur folder penting:
- `apps/web/` — Aplikasi frontend 3D Spatial Command Center (`src/domain/`, `src/shaders/`, `src/components/scene/`, `src/components/hud/`, `src/store/`)
- `docs/spec.md` — Spesifikasi eksekusi Fase 1
- `product_requirements_document_prd.md` — PRD MILL-FLOW 3D v1.0.0
- `technical_specification_spec.md` — Arsitektur, shader X-Ray, 2D-to-3D backprojection, skema PostGIS+H3, protokol WebSocket, simulator fisika
- `engineering_roadmap_tasks.md` — Roadmap eksekusi 4 fase (Minggu 1–8)
- `scripts/check.py`, `.githooks/pre-commit`, `.github/workflows/ci.yml` — Secret scan & CI multi-stack
Keputusan penting (dan alasannya):
- Nama resmi produk dan workspace: `MILL-FLOW 3D`.
- Struktur monorepo `pnpm` workspace (`apps/web`) dengan proxy scripts di root `package.json` agar `scripts/check.py` dan CI langsung berjalan sambil siap menyambut Go & Python di Fase 2–3.
- TypeScript dipin ke `6.0.x` karena `typescript-eslint@8.75.0` belum mendukung TypeScript 7.0.
- Aset 3D Fase 1 memakai geometri prosedural modular ber-`asset_id` unik yang siap diganti model `.glb` Draco.
Jangan disentuh:
- File `.env` / secrets (diblokir `scripts/check.py` dan `opencode.json`).
- `.githooks/pre-commit` dan `.github/workflows/ci.yml` kecuali ada perubahan pipeline yang disetujui.
