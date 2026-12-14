# Project context (isi per project; AI wajib baca)
Tujuan: MILL-FLOW 3D — Real-Time 3D Spatial Digital Twin & Aerial Anomaly Engine berbasis web untuk memantau operasional Pabrik Kelapa Sawit (PKS) hulu-ke-hilir (4 zona: Weighbridge & Loading Ramp, Sterilizer/Thresher/Digester/Press, Clarification & Oil Room, CPO Storage Tank Farm & Aerial Perimeter).
Stack dan versi:
- Frontend (`apps/web`): React 19.3.1, TypeScript 6.0.3, Vite 8.4.2, Three.js 0.187.0, `@react-three/fiber` 9.8.2, `@react-three/drei` 10.7.9, Zustand 5.1.0, Tailwind CSS 4.3.5 (`@tailwindcss/vite`), Lucide React 1.91.0, Vitest 5.1.2, ESLint 10.17.0.
- Backend (`services/telemetry`): Go 1.27.4, `go-chi/chi/v5` v5.5.0, `coder/websocket` v1.8.16, `jackc/pgx/v5` v5.13.0, `redis/go-redis/v9` v9.24.1, `eclipse/paho.mqtt.golang` v1.5.2.
- AI / Vision (`services/vision`): Python 3.14.6 (`.venv` terisolasi), FastAPI 0.168.0, Uvicorn, HTTPX 0.29.0, OpenCV (`cv2`), NumPy, ONNX Runtime, Ruff 0.17.7, Pytest 9.1.1.
- Database & Infra (`docker-compose.yml`, `infra/postgres`): PostgreSQL 16 + PostGIS 3.4 + `postgresql-16-h3` (`h3-pg`), Redis 7 (dev lokal memakai `MemoryStore` fallback tanpa Docker).
Command: install=pnpm install | dev=pnpm run dev:all | check_all=python scripts/check.py --all
Struktur folder penting:
- `apps/web/` — Aplikasi frontend 3D Spatial Command Center (4 zona, 4 profil waktu Pagi/Siang/Senja/Malam + Sky Dome GLSL + Hujan Tropis, kolam IPAL shader, rangka baja & tangga spiral, lori sterilizer, truk tangki CPO, perimeter & pos satpam, kinematika mesin, Drone 3D otonom, efek fisik krisis, contact shadows, mode Jalan Kaki FPV `F`, Pengaturan Grafis `Q`, Analitik Shift & Replay `L`, Tur Demo `T`, X-Ray shader, H3 Heatmap, Hybrid 3DGS)
- `services/telemetry/` — Backend Go (`cmd/server`, `internal/*`, `migrations/`, termasuk Chaos Controller API)
- `services/vision/` — Python Vision Worker (`app/cameras.py`, `app/backprojection.py`, `app/detector.py`, `app/synth_frames.py`, `app/bridge.py`, `app/main.py`, `tests/`)
- `infra/postgres/` — Dockerfile PostgreSQL 16 + PostGIS + `h3-pg`
- `docs/` — Spesifikasi Fase 1 (`spec.md`), Fase 2 (`spec-phase-2.md`), Fase 3 (`spec-phase-3.md`), Fase 4 (`spec-phase-4.md`), Fase 5 (`spec-phase-5.md`), Fase 6 (`spec-phase-6.md`), Fase 7 (`spec-phase-7.md`)
- `scripts/check.py`, `.githooks/pre-commit`, `.github/workflows/ci.yml` — Secret scan & CI multi-stack (Node + Go + Python)
Keputusan penting (dan alasannya):
- Nama resmi produk dan workspace: `MILL-FLOW 3D`.
- Dual storage di Go (`PostgresStore` + `MemoryStore`) agar dev & E2E lokal hemat RAM tanpa wajib Docker.
- Swappable `VisionDetector` di Python (`OnnxYoloDetector` + `OpenCvDefectDetector` default) untuk uji nyata 2D-to-3D tanpa mengunduh file bobot besar.
- Hybrid 3DGS Layer menggunakan custom WebGL2 Gaussian Splatting shader 1 draw call (tanpa library berat tambahan) dengan ~10k splat udara bawaan + loader `.splat` lokal 32-byte.
- Pohon sawit perimeter dioptimalkan dengan `THREE.InstancedMesh` (3 draw call dari sebelumnya ~225 mesh individual) untuk menghemat draw call pada scene 3D.
- TypeScript dipin ke `6.0.x` karena `typescript-eslint@8.75.0` belum mendukung TypeScript 7.0.
Jangan disentuh:
- File `.env` / secrets (diblokir `scripts/check.py` dan `opencode.json`).
