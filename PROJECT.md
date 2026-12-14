# Project context (isi per project; AI wajib baca)
Tujuan: MILL-FLOW 3D — Real-Time 3D Spatial Digital Twin & Aerial Anomaly Engine berbasis web untuk memantau operasional Pabrik Kelapa Sawit (PKS) hulu-ke-hilir (4 zona: Weighbridge & Loading Ramp, Sterilizer/Thresher/Digester/Press, Clarification & Oil Room, CPO Storage Tank Farm & Aerial Perimeter).
Stack dan versi:
- Frontend (`apps/web`): React 19.3.1, TypeScript 6.0.3, Vite 8.4.2, Three.js 0.187.0, `@react-three/fiber` 9.8.2, `@react-three/drei` 10.7.9, Zustand 5.1.0, Tailwind CSS 4.3.5 (`@tailwindcss/vite`), Lucide React 1.91.0, Vitest 5.1.2, ESLint 10.17.0.
- Backend (`services/telemetry`): Go 1.27.4, `go-chi/chi/v5` v5.5.0, `coder/websocket` v1.8.16, `jackc/pgx/v5` v5.13.0.
- Database & Infra (`docker-compose.yml`, `infra/postgres`): PostgreSQL 16 + PostGIS 3.4 + `postgresql-16-h3` (`h3-pg`), Redis 7 (catatan: Docker belum terinstall di mesin lokal, sehingga Go mendukung `MemoryStore` dev fallback otomatis).
- AI/Vision (rencana Fase 3): Python 3.11+ + FastAPI + PyTorch + ONNX Runtime + OpenCV.
Command: install=pnpm install | dev=pnpm run dev (web) & cd services/telemetry && go run ./cmd/server (Go) | lint=pnpm run lint | typecheck=pnpm run typecheck | test=pnpm run test & cd services/telemetry && go test ./... | build=pnpm run build & cd services/telemetry && go build ./...
Struktur folder penting:
- `apps/web/` — Aplikasi frontend 3D Spatial Command Center (4 zona, mode Siang/Malam, menara lampu, tekstur PBR prosedural, truk TBS animasi, X-Ray shader, WebSocket client, drawer Anomali Spasial & H3)
- `services/telemetry/` — Backend Go (`cmd/server`, `internal/model`, `internal/simulator`, `internal/store`, `internal/ws`, `internal/api`, `migrations/`)
- `infra/postgres/` — Dockerfile PostgreSQL 16 + PostGIS + `h3-pg` & script runner migrasi `*.up.sql`
- `docs/spec.md` & `docs/spec-phase-2.md` — Spesifikasi eksekusi Fase 1 & Fase 2
- `scripts/check.py`, `.githooks/pre-commit`, `.github/workflows/ci.yml` — Secret scan & CI multi-stack (Node + Go monorepo)
Keputusan penting (dan alasannya):
- Nama resmi produk dan workspace: `MILL-FLOW 3D`.
- Dual storage backend di Go (`PostgresStore` PostGIS/H3 + `MemoryStore` fallback lokal) agar seluruh API & WebSocket dapat diverifikasi penuh secara lokal meski Docker belum terinstall.
- TypeScript dipin ke `6.0.x` karena `typescript-eslint@8.75.0` belum mendukung TypeScript 7.0.
Jangan disentuh:
- File `.env` / secrets (diblokir `scripts/check.py` dan `opencode.json`).
